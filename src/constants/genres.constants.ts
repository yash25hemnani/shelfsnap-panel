// The app's fixed genres: model-facing label -> app Genre enum name. The
// model picks from the readable labels; the response carries the enum names,
// which are what the app stores. Never rename an enum name.
export const GENRES: Record<string, string> = {
  'Fantasy': 'fantasy',
  'Science Fiction': 'scienceFiction',
  'Romance': 'romance',
  'Romantasy': 'romantasy',
  'Mystery': 'mystery',
  'Thriller': 'thriller',
  'Horror': 'horror',
  'Historical Fiction': 'historicalFiction',
  'Literary Fiction': 'literaryFiction',
  'Classics': 'classics',
  'Young Adult': 'youngAdult',
  'Children': 'children',
  'LGBTQ+': 'lgbtq',
  'Erotica': 'erotica',
  'Smut': 'smut',
  'BDSM': 'bdsm',
  'Dark Romance': 'darkRomance',
  'Graphic Novels': 'graphicNovels',
  'Manga': 'manga',
  'Poetry': 'poetry',
  'Biography & Memoir': 'biographyMemoir',
  'History': 'history',
  'Self-Help': 'selfHelp',
  'Psychology': 'psychology',
  'True Crime': 'trueCrime',
};

export const GENRE_LABELS = Object.keys(GENRES);

export const MAX_GENRES_PER_BOOK = 2;

// /tag-genres limits. A full shelf scan fits in one request; descriptions
// are cut short since the model mostly goes on what it knows of the book.
export const MAX_TAG_BOOKS = 40;
export const MAX_TAG_DESCRIPTION_LENGTH = 300;
export const MAX_TAG_LIST_ITEMS = 5;
export const MAX_TAG_FIELD_LENGTH = 300;

// Books are numbered in the prompt, so the reply only carries the index
export const TAG_GENRES_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          genres: {
            type: 'array',
            items: { type: 'string', enum: GENRE_LABELS },
            maxItems: MAX_GENRES_PER_BOOK,
          },
        },
        required: ['index', 'genres'],
      },
    },
  },
  required: ['books'],
};

export const TAG_GENRES_SYSTEM_PROMPT = `You tag books with genres from a fixed list.
Respond only with a JSON object matching this JSON Schema:
${JSON.stringify(TAG_GENRES_RESPONSE_SCHEMA)}`;
