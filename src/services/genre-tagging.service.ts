import { FieldValue, getFirestore } from "firebase-admin/firestore";
import firebaseApp from "../config/firebase";
import { TAG_GENRES_SYSTEM_PROMPT } from "../constants/genres.constants";
import { GenreTagBook } from "../types/books.types";
import { toGenreNames, validGenreNames } from "../utils/genres";
import { logger } from "../utils/logger";
import { buildTagGenresPrompt } from "../utils/prompts";
import { ModelCall } from "./usage.service";
import { completeText } from "./vision.service";

export interface TagGenresResult {
  genres: string[][]; // app Genre enum names, same order as the books sent
  cachedCount: number;
  model?: ModelCall; // left out when every book came from the cache
}

/**
 * The model answered, but not in a shape we can use. Carries the call, since
 * its tokens were still spent.
 */
export class GenreReplyError extends Error {
  constructor(
    readonly kind: "malformed_json" | "no_books_array",
    readonly model: ModelCall,
    readonly responseText: string,
  ) {
    super(
      kind === "malformed_json"
        ? "Model returned malformed JSON"
        : "Model response had no books array",
    );
    this.name = "GenreReplyError";
  }
}

const db = getFirestore(firebaseApp);

// bookGenres/{readingKey}: genres per book, any edition, shared by everyone.
// Only this server reads and writes it (the rules deny the app), so one
// user can't tag books wrongly for the rest.
const cache = db.collection("bookGenres");

// readingKey -> genres, for the keys that have a non-empty entry. A failed
// read counts as no hits, so tagging still works without the cache.
async function readCache(keys: string[]): Promise<Map<string, string[]>> {
  const hits = new Map<string, string[]>();
  const unique = [...new Set(keys)];
  if (unique.length === 0) return hits;

  try {
    const snaps = await db.getAll(...unique.map((k) => cache.doc(k)));
    for (const snap of snaps) {
      const genres = validGenreNames(snap.get("genres"));
      if (snap.exists && genres.length > 0) hits.set(snap.id, genres);
    }
  } catch (err) {
    logger.warn({ err }, "Genre cache read failed");
  }
  return hits;
}

// Empty results aren't stored, so a book the model didn't know gets another
// try next time someone adds it. Never throws.
async function writeCache(entries: Map<string, string[]>) {
  if (entries.size === 0) return;
  const batch = db.batch();
  for (const [key, genres] of entries) {
    batch.set(cache.doc(key), {
      genres,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    logger.error({ err }, "Genre cache write failed");
  }
}

// Model reply -> genres per book, by the index the prompt gave it. Books the
// reply leaves out get [].
function parseReply(
  responseText: string,
  count: number,
  model: ModelCall,
): string[][] {
  let parsed: { books?: unknown };
  try {
    parsed = JSON.parse(responseText);
  } catch {
    throw new GenreReplyError("malformed_json", model, responseText);
  }
  if (!Array.isArray(parsed?.books)) {
    throw new GenreReplyError("no_books_array", model, responseText);
  }

  const genres: string[][] = Array.from({ length: count }, () => []);
  for (const entry of parsed.books as { index?: unknown; genres?: unknown }[]) {
    const index = entry?.index;
    if (typeof index !== "number" || !Number.isInteger(index)) continue;
    if (index < 0 || index >= count) continue;
    genres[index] = toGenreNames(entry.genres);
  }
  return genres;
}

/**
 * Up to 2 genres per book from the app's fixed list. Books already in the
 * shared cache skip the model; the rest go in one text-only call, and what
 * it finds is cached for everyone. Throws ModelsUnavailableError,
 * GenreReplyError, or the model's own error.
 */
export async function tagGenres(books: GenreTagBook[]): Promise<TagGenresResult> {
  const hits = await readCache(
    books.map((b) => b.key).filter((k): k is string => k !== null),
  );
  const genres = books.map((b) => (b.key ? hits.get(b.key) : undefined) ?? null);

  const missing = books
    .map((book, i) => ({ book, i }))
    .filter(({ i }) => genres[i] === null);
  const cachedCount = books.length - missing.length;

  if (missing.length === 0) {
    return { genres: genres as string[][], cachedCount };
  }

  const modelStart = Date.now();
  const { provider, responseText, usage } = await completeText({
    prompt: buildTagGenresPrompt(missing.map(({ book }) => book)),
    systemPrompt: TAG_GENRES_SYSTEM_PROMPT,
  });
  logger.info(
    { provider, durationMs: Date.now() - modelStart, responseText },
    "Tag genres: model call completed",
  );
  const model: ModelCall = { provider, usage };
  const tagged = parseReply(responseText, missing.length, model);

  const toCache = new Map<string, string[]>();
  missing.forEach(({ book, i }, n) => {
    genres[i] = tagged[n];
    if (book.key && tagged[n].length > 0) toCache.set(book.key, tagged[n]);
  });
  await writeCache(toCache);

  return { genres: genres as string[][], cachedCount, model };
}
