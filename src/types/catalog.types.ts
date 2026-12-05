export interface CatalogLibrary {
  name: string;
  description: string | null;
  banner: string;
  // Unlisted: reachable by link, kept out of search engines
  unlisted: boolean;
}

export interface CatalogBook {
  id: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  coverUrl: string | null;
  publishedDate: string | null;
  // Shown in the panel that opens when a book is tapped
  description: string | null;
  categories: string[];
  publisher: string | null;
  pageCount: number | null;
  // Language name, like "English", from the stored code
  language: string | null;
  isbn: string | null;
  // The app's Genre enum names, at most 2
  genres: string[];
}

export interface Catalog {
  handle: string;
  library: CatalogLibrary;
  // The genre the page is narrowed to, as an enum name; null for all books
  genre: string | null;
  books: CatalogBook[];
  // ID of the last book shown when there are more; null on the last page
  nextCursor: string | null;
}

export interface CatalogSearch {
  books: CatalogBook[];
  // True when the search hit SEARCH_LIMIT, so older matches may be missing
  capped: boolean;
}

export interface CatalogGenre {
  // Enum name, used in ?genre= links
  name: string;
  label: string;
  count: number;
}

// Public book counts for the genre shelf
export interface CatalogGenres {
  total: number;
  // Genres with at least one public book, largest first
  genres: CatalogGenre[];
}
