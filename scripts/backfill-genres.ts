import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  FieldValue,
  getFirestore,
  type DocumentData,
  type DocumentReference,
} from "firebase-admin/firestore";
import firebaseApp from "../src/config/firebase";
import {
  MAX_TAG_DESCRIPTION_LENGTH,
  MAX_TAG_FIELD_LENGTH,
  MAX_TAG_LIST_ITEMS,
} from "../src/constants/genres.constants";
import { GenreReplyError, tagGenres } from "../src/services/genre-tagging.service";
import { recordUsage } from "../src/services/usage.service";
import { ModelsUnavailableError } from "../src/services/vision.service";
import { GenreTagBook } from "../src/types/books.types";
import { validGenreNames } from "../src/utils/genres";

// Usage: npm run backfill-genres -- [--dry-run] [--skip N] [--limit N] [--batch N] [--pause S]
//   --dry-run    counts and previews; no model calls, no writes
//   --skip N     start after the first N books, to split the work
//   --limit N    tag at most N books (one per reading key), for a small first run
//   --batch N    books per model call, max 40 (default 20)
//   --pause S    seconds between model calls (default 5)
//   --export DIR write the books (after --skip/--limit) to DIR/books.json and
//                DIR/books.txt for tagging by hand; no model calls, no writes
//   --import DIR write the tags in DIR/tags.txt ("<index> name,name" per line,
//                enum names) to the books in DIR/books.json and the shared cache
// Safe to run again: books that already have genres are skipped.

const db = getFirestore(firebaseApp);

// Usage for this script lands under this id, so the Tokens page counts the
// tokens without tying them to a real user
const USAGE_ID = "backfill";
const RATE_LIMIT_WAIT_MS = 60_000;
const MAX_ATTEMPTS = 3;

interface Options {
  dryRun: boolean;
  skip: number;
  limit: number;
  batch: number;
  pauseMs: number;
  exportDir: string | null;
  importDir: string | null;
}

// One line of books.json: a book and every untagged copy of it
interface ExportRow {
  i: number;
  key: string | null;
  refs: string[];
  book: GenreTagBook;
}

// Every untagged copy of one book; the copy with the longest description
// goes to the model for all of them
interface Group {
  book: GenreTagBook;
  refs: DocumentReference[];
}

function parseArgs(argv: string[]): Options {
  const value = (flag: string, fallback: number) => {
    const i = argv.indexOf(flag);
    if (i === -1) return fallback;
    const n = Number(argv[i + 1]);
    if (!Number.isInteger(n) || n <= 0) {
      console.error(`${flag} needs a positive whole number`);
      process.exit(1);
    }
    return n;
  };
  const path = (flag: string) => {
    const i = argv.indexOf(flag);
    if (i === -1) return null;
    const p = argv[i + 1];
    if (!p || p.startsWith("--")) {
      console.error(`${flag} needs a folder`);
      process.exit(1);
    }
    return p;
  };
  return {
    dryRun: argv.includes("--dry-run"),
    skip: value("--skip", 0),
    limit: value("--limit", Infinity),
    batch: Math.min(value("--batch", 20), 40),
    pauseMs: value("--pause", 5) * 1000,
    exportDir: path("--export"),
    importDir: path("--import"),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Same rules as the /tag-genres route: the key becomes a cache doc id
function cacheKey(value: unknown): string | null {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_TAG_FIELD_LENGTH &&
    !value.includes("/") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value)
    ? value
    : null;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .slice(0, MAX_TAG_LIST_ITEMS)
    .map((v) => v.trim().slice(0, MAX_TAG_FIELD_LENGTH));
}

function toTagBook(data: DocumentData): GenreTagBook | null {
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) return null;
  const description =
    typeof data.description === "string" ? data.description.trim() : "";
  return {
    key: cacheKey(data.readingKey),
    title: title.slice(0, MAX_TAG_FIELD_LENGTH),
    authors: stringList(data.authors),
    description: description
      ? description.slice(0, MAX_TAG_DESCRIPTION_LENGTH)
      : null,
    categories: stringList(data.categories),
  };
}

// Untagged books across every library, grouped by reading key. Books with no
// usable key get a group of their own and skip the cache.
async function findUntagged() {
  const groups = new Map<string, Group>();
  let total = 0;
  let tagged = 0;
  let noTitle = 0;

  const libraries = await db.collection("libraries").select().get();
  for (const library of libraries.docs) {
    const books = await library.ref
      .collection("books")
      .select("title", "authors", "description", "categories", "readingKey", "genres")
      .get();

    for (const doc of books.docs) {
      total++;
      const data = doc.data();
      if (validGenreNames(data.genres).length > 0) {
        tagged++;
        continue;
      }
      const book = toTagBook(data);
      if (!book) {
        noTitle++;
        continue;
      }

      const id = book.key ?? `doc:${doc.ref.path}`;
      const group = groups.get(id);
      if (!group) {
        groups.set(id, { book, refs: [doc.ref] });
        continue;
      }
      group.refs.push(doc.ref);
      if ((book.description?.length ?? 0) > (group.book.description?.length ?? 0)) {
        group.book = book;
      }
    }
  }

  return { libraries: libraries.size, total, tagged, noTitle, groups: [...groups.values()] };
}

// How many of these keys already have genres in the shared cache
async function countCached(groups: Group[]) {
  const keys = groups.map((g) => g.book.key).filter((k): k is string => k !== null);
  let hits = 0;
  for (let i = 0; i < keys.length; i += 300) {
    const snaps = await db.getAll(
      ...keys.slice(i, i + 300).map((k) => db.collection("bookGenres").doc(k)),
    );
    hits += snaps.filter((s) => validGenreNames(s.get("genres")).length > 0).length;
  }
  return hits;
}

// One model call (or none, if all cached), retried when both models are
// rate limited or the reply can't be read. Null when it still fails.
async function tagBatch(groups: Group[]) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const result = await tagGenres(groups.map((g) => g.book));
      if (result.model) await recordUsage(USAGE_ID, "genres", result.model);
      return result;
    } catch (err) {
      if (err instanceof GenreReplyError) {
        await recordUsage(USAGE_ID, "genres", err.model);
        console.warn(`  ${err.message} (attempt ${attempt}/${MAX_ATTEMPTS})`);
        await sleep(5_000);
      } else if (err instanceof ModelsUnavailableError) {
        console.warn(
          `  Both models unavailable, waiting ${RATE_LIMIT_WAIT_MS / 1000}s (attempt ${attempt}/${MAX_ATTEMPTS})`,
        );
        await sleep(RATE_LIMIT_WAIT_MS);
      } else {
        console.warn(`  Tagging failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, err);
        await sleep(5_000);
      }
    }
  }
  return null;
}

// Writes only the genres field, so nothing else on the book changes
async function writeGenres(updates: { ref: DocumentReference; genres: string[] }[]) {
  const writer = db.bulkWriter();
  let failed = 0;
  writer.onWriteError((err) => {
    if (err.failedAttempts < 3) return true;
    failed++;
    console.warn(`  Write failed for ${err.documentRef.path}: ${err.message}`);
    return false;
  });
  for (const { ref, genres } of updates) {
    void writer.update(ref, { genres }).catch(() => {});
  }
  await writer.close();
  return updates.length - failed;
}

function describe(book: GenreTagBook) {
  const author = book.authors[0] ? ` by ${book.authors[0]}` : "";
  return `${book.title}${author}`;
}

// books.json keeps everything the import needs; books.txt is the short form
// to read while tagging: "index | title | first author | categories"
async function exportBooks(dir: string, groups: Group[]) {
  await mkdir(dir, { recursive: true });
  const rows: ExportRow[] = groups.map((g, i) => ({
    i,
    key: g.book.key,
    refs: g.refs.map((r) => r.path),
    book: g.book,
  }));
  const lines = groups.map((g, i) =>
    [i, g.book.title, g.book.authors[0] ?? "", g.book.categories.slice(0, 2).join("; ")].join(
      " | ",
    ),
  );
  await writeFile(join(dir, "books.json"), JSON.stringify(rows));
  await writeFile(join(dir, "books.txt"), lines.join("\n") + "\n");
  console.log(`Wrote ${rows.length} books to ${dir}`);
}

// Same cache doc the service writes, marked so hand tags can be told apart
async function writeCacheEntries(entries: Map<string, string[]>) {
  const writer = db.bulkWriter();
  for (const [key, genres] of entries) {
    void writer
      .set(db.collection("bookGenres").doc(key), {
        genres,
        source: "backfill-manual",
        updatedAt: FieldValue.serverTimestamp(),
      })
      .catch((err) => console.warn(`  Cache write failed for ${key}: ${err.message}`));
  }
  await writer.close();
}

async function importTags(dir: string) {
  const rows: ExportRow[] = JSON.parse(await readFile(join(dir, "books.json"), "utf8"));
  const tags = new Map<number, string[]>();
  let badLines = 0;
  for (const line of (await readFile(join(dir, "tags.txt"), "utf8")).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.trim().match(/^(\d+)\s*(.*)$/);
    if (!match) {
      badLines++;
      continue;
    }
    const names = match[2].split(",").map((s) => s.trim()).filter(Boolean);
    const genres = validGenreNames(names);
    if (genres.length < names.length) console.warn(`  Unknown genre on line: ${line}`);
    tags.set(Number(match[1]), genres);
  }

  const updates: { ref: DocumentReference; genres: string[] }[] = [];
  const cacheEntries = new Map<string, string[]>();
  let empty = 0;
  for (const row of rows) {
    const genres = tags.get(row.i) ?? [];
    if (genres.length === 0) {
      empty++;
      continue;
    }
    for (const path of row.refs) updates.push({ ref: db.doc(path), genres });
    if (row.key) cacheEntries.set(row.key, genres);
  }

  const written = await writeGenres(updates);
  await writeCacheEntries(cacheEntries);

  console.log(`Books in export:         ${rows.length}`);
  console.log(`  tagged:                ${rows.length - empty}`);
  console.log(`  left empty:            ${empty}`);
  console.log(`  copies written:        ${written}`);
  console.log(`  cache entries:         ${cacheEntries.size}`);
  if (badLines) console.log(`  unreadable lines:      ${badLines}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.importDir) return importTags(options.importDir);
  console.log(options.dryRun ? "DRY RUN: nothing will be written\n" : "");

  const found = await findUntagged();
  const copies = found.groups.reduce((n, g) => n + g.refs.length, 0);
  const todo = found.groups.slice(options.skip, options.skip + options.limit);
  const cached = await countCached(todo);
  const calls = Math.ceil(Math.max(todo.length - cached, 0) / options.batch);

  console.log(`Libraries:               ${found.libraries}`);
  console.log(`Books:                   ${found.total}`);
  console.log(`  already have genres:   ${found.tagged}`);
  console.log(`  no title (skipped):    ${found.noTitle}`);
  console.log(`  untagged copies:       ${copies}`);
  console.log(`  unique books to tag:   ${found.groups.length}`);
  if (todo.length < found.groups.length) {
    console.log(`  this run:              ${todo.length} (from #${options.skip})`);
  }
  console.log(`  in shared cache:       ${cached}`);
  console.log(`Model calls (about):     ${calls} of up to ${options.batch} books\n`);

  if (options.exportDir) return exportBooks(options.exportDir, todo);

  if (options.dryRun) {
    console.log("First books that would be tagged:");
    for (const g of todo.slice(0, 15)) {
      const extra = g.refs.length > 1 ? ` (${g.refs.length} copies)` : "";
      console.log(`  - ${describe(g.book)}${extra}`);
    }
    return;
  }

  let written = 0;
  let empty = 0;
  let failedBooks = 0;
  let tokens = 0;

  for (let i = 0; i < todo.length; i += options.batch) {
    const batch = todo.slice(i, i + options.batch);
    const label = `Batch ${i / options.batch + 1}/${Math.ceil(todo.length / options.batch)}`;
    const result = await tagBatch(batch);

    if (!result) {
      failedBooks += batch.length;
      console.warn(`${label}: gave up, ${batch.length} books left untagged`);
      continue;
    }

    const updates = batch.flatMap((g, n) =>
      result.genres[n].length > 0
        ? g.refs.map((ref) => ({ ref, genres: result.genres[n] }))
        : [],
    );
    empty += result.genres.filter((g) => g.length === 0).length;
    written += await writeGenres(updates);
    tokens += result.model?.usage.totalTokens ?? 0;

    console.log(
      `${label}: ${result.cachedCount} cached, ${result.model?.provider ?? "no model call"}, ${updates.length} copies written`,
    );
    batch.forEach((g, n) =>
      console.log(`  ${describe(g.book)} [${result.genres[n].join(", ") || "none"}]`),
    );

    if (result.model && i + options.batch < todo.length) await sleep(options.pauseMs);
  }

  console.log("\nDone.");
  console.log(`  copies written:        ${written}`);
  console.log(`  books with no genres:  ${empty} (left empty, retried next run)`);
  console.log(`  books that failed:     ${failedBooks}`);
  console.log(`  tokens used:           ${tokens}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
