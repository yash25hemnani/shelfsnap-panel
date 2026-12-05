import { Request, Response } from "express";
import {
  MAX_TAG_BOOKS,
  MAX_TAG_DESCRIPTION_LENGTH,
  MAX_TAG_FIELD_LENGTH,
  MAX_TAG_LIST_ITEMS,
} from "../constants/genres.constants";
import { logError } from "../services/error-log.service";
import {
  GenreReplyError,
  tagGenres,
} from "../services/genre-tagging.service";
import { recordUsage } from "../services/usage.service";
import { ModelsUnavailableError } from "../services/vision.service";
import { GenreTagBook } from "../types/books.types";
import { logger } from "../utils/logger";

// The key becomes a Firestore doc id in the shared cache, so it can't hold
// a slash or be one of Firestore's reserved ids
function isValidKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_TAG_FIELD_LENGTH &&
    !value.includes("/") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value)
  );
}

// Strings only, trimmed, capped in count and length
function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .slice(0, MAX_TAG_LIST_ITEMS)
    .map((v) => v.trim().slice(0, MAX_TAG_FIELD_LENGTH));
}

/** A cleaned-up book, or null when it has no usable title. */
function parseBook(value: unknown): GenreTagBook | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.title !== "string" || raw.title.trim().length === 0) {
    return null;
  }

  return {
    key: isValidKey(raw.key) ? raw.key : null,
    title: raw.title.trim().slice(0, MAX_TAG_FIELD_LENGTH),
    authors: stringList(raw.authors),
    description:
      typeof raw.description === "string" && raw.description.trim()
        ? raw.description.trim().slice(0, MAX_TAG_DESCRIPTION_LENGTH)
        : null,
    categories: stringList(raw.categories),
  };
}

// Genres for books already known (saved, or about to be). Answers
// { genres: string[][] }, one list of 0–2 Genre enum names per book sent,
// in the same order. Used by the app after it adds books to a library.
export async function tagBookGenres(req: Request, res: Response) {
  const rawBooks = req.body?.books;
  if (!Array.isArray(rawBooks) || rawBooks.length === 0) {
    return res.status(400).json({ error: "books must be a non-empty array" });
  }
  if (rawBooks.length > MAX_TAG_BOOKS) {
    return res.status(400).json({ error: "Too many books in one request" });
  }

  const books = rawBooks.map(parseBook);
  if (books.some((b) => b === null)) {
    return res.status(400).json({ error: "Every book needs a title" });
  }

  const uid = req.user?.uid;
  logger.info({ bookCount: books.length }, "tag-genres request received");

  try {
    const result = await tagGenres(books as GenreTagBook[]);
    await recordUsage(uid, "genres", result.model);

    logger.info(
      {
        bookCount: books.length,
        cachedCount: result.cachedCount,
        provider: result.model?.provider ?? "cache",
        books: (books as GenreTagBook[]).map(
          (b, i) => `${b.title} [${result.genres[i].join(",")}]`,
        ),
      },
      "tagBookGenres succeeded",
    );
    res.json({ genres: result.genres });
  } catch (err) {
    if (err instanceof GenreReplyError) {
      await recordUsage(uid, "genres", err.model);
      logger.error(
        { provider: err.model.provider, responseText: err.responseText },
        `Tag genres: ${err.message}`,
      );
      await logError({
        route: "genres",
        kind: err.kind,
        status: 502,
        message: err.message,
        uid,
        provider: err.model.provider,
        details: { responseText: err.responseText.slice(0, 300) },
      });
      return res.status(502).json({ error: err.message });
    }
    if (err instanceof ModelsUnavailableError) {
      logger.error("Tag genres: Groq text models both unavailable");
      await logError({
        route: "genres",
        kind: "models_unavailable",
        status: 503,
        message: "Groq text models both unavailable",
        uid,
      });
      return res.status(503).json({ error: "Models not available" });
    }
    logger.error({ err }, "Tag genres failed");
    await logError(
      {
        route: "genres",
        kind: "model_failed",
        status: 502,
        message: "Tag genres failed",
        uid,
      },
      err,
    );
    res.status(502).json({ error: "Failed to tag genres" });
  }
}
