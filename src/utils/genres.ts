import { GENRES, MAX_GENRES_PER_BOOK } from "../constants/genres.constants";

// Case-insensitive label -> app Genre enum name
const GENRE_BY_LABEL = new Map(
  Object.entries(GENRES).map(([label, name]) => [label.toLowerCase(), name]),
);

const GENRE_NAMES = new Set(Object.values(GENRES));

/**
 * Keeps only labels from the fixed list, as enum names, deduped and capped.
 * The schema asks for this, but JSON mode doesn't enforce it.
 */
export function toGenreNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names = raw
    .filter((g): g is string => typeof g === "string")
    .map((g) => GENRE_BY_LABEL.get(g.trim().toLowerCase()))
    .filter((name): name is string => name !== undefined);
  return [...new Set(names)].slice(0, MAX_GENRES_PER_BOOK);
}

/**
 * Keeps only enum names that still exist, capped. For stored values, which
 * are already enum names, not labels.
 */
export function validGenreNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names = raw.filter(
    (g): g is string => typeof g === "string" && GENRE_NAMES.has(g),
  );
  return [...new Set(names)].slice(0, MAX_GENRES_PER_BOOK);
}
