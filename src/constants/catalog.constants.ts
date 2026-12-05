// Same rule the app and firestore.rules use for library handles
export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

// Firestore auto IDs; the "Load more" cursor is a book ID
export const BOOK_ID_PATTERN = /^[A-Za-z0-9]{1,40}$/;

// Books per catalog page. Each page view costs 2 reads + this many.
export const CATALOG_PAGE_SIZE = 48;

// Vercel's CDN keeps a page this long, so repeat visits cost no reads
export const CATALOG_CACHE_SECONDS = 300;
export const CATALOG_STALE_SECONDS = 3600;

// The genre shelf's counts change slowly, so they're kept longer. A refresh
// costs about one read per genre, from count queries.
export const GENRE_COUNTS_CACHE_SECONDS = 21600;
export const GENRE_COUNTS_STALE_SECONDS = 86400;

// The Android app's id and link scheme, for the Join button. The app opens
// shelfsnap://lib/{handle} on the library's page.
export const ANDROID_PACKAGE = "com.yashhemnani.shelfsnap";
export const APP_SCHEME = "shelfsnap";

// The app's code on GitHub, set in the environment (SOURCE_URL is the APK
// download). The page leaves the code links out when it's missing or isn't
// an https link.
const repoUrl = process.env.REPO_URL?.trim() ?? "";
export const APP_REPO_URL = repoUrl.startsWith("https://") ? repoUrl : null;

// The newest Android build; most phones need the arm64-v8a APK
export const APK_URL =
  "https://github.com/yash25hemnani/shelf-snap-app/releases/latest/download/app-arm64-v8a-release.apk";

// Search matches word beginnings the app stores in each book's
// searchTokens, so the limits match the app's searchTokenMin/Max
export const SEARCH_TOKEN_MIN = 2;
export const SEARCH_TOKEN_MAX = 15;
// Same cap as the app's search; each search costs 2 reads + up to this many
export const SEARCH_LIMIT = 50;
// Longer queries are cut here before they're split into words
export const SEARCH_QUERY_MAX = 80;

// Credit in the page's bottom corner
export const AUTHOR_NAME = "Yash Hemnani";
export const AUTHOR_GITHUB = "https://github.com/yash25hemnani";
export const AUTHOR_LINKEDIN = "https://www.linkedin.com/in/yash-hemnani-yh25/";

// Banner keys the app stores, mapped to photos in public/catalog/
export const BANNERS: Record<string, string> = {
  "banner-1": "/catalog/banner-1.jpg",
  "banner-2": "/catalog/banner-2.jpg",
};
export const DEFAULT_BANNER = "banner-1";
