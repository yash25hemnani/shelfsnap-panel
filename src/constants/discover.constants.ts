import { GENRE_LABELS, MAX_GENRES_PER_BOOK } from './genres.constants';

// Same as RESPONSE_SCHEMA plus a genres array per book.
export const DISCOVER_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          author: { type: 'string' },
          genres: {
            type: 'array',
            items: { type: 'string', enum: GENRE_LABELS },
            maxItems: MAX_GENRES_PER_BOOK,
          },
        },
        required: ['title', 'author', 'genres'],
      },
    },
  },
  required: ['books'],
};

export const DISCOVER_SYSTEM_PROMPT = `You identify books from photos of bookshelves and tag each with its genres.
Respond only with a JSON object matching this JSON Schema:
${JSON.stringify(DISCOVER_RESPONSE_SCHEMA)}`;
