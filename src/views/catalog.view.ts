import {
  ANDROID_PACKAGE,
  APK_URL,
  APP_SCHEME,
  AUTHOR_GITHUB,
  AUTHOR_LINKEDIN,
  AUTHOR_NAME,
  BANNERS,
  SEARCH_QUERY_MAX,
  SEARCH_TOKEN_MAX,
  SEARCH_TOKEN_MIN,
} from "../constants/catalog.constants";
import { GENRES } from "../constants/genres.constants";
import type { Catalog, CatalogBook } from "../types/catalog.types";
import { genreLabel } from "../utils/genres";

// Everything from Firestore goes through this before it reaches the page
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Inline SVG icons; brand marks are filled, the rest are 2px strokes
const ICON_PATHS: Record<string, string> = {
  github: `<path fill="currentColor" stroke="none" d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/>`,
  linkedin: `<path fill="currentColor" stroke="none" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/>`,
  book: `<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>`,
  download: `<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>`,
  join: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>`,
  search: `<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`,
  more: `<path d="m6 9 6 6 6-6"/>`,
  close: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
  check: `<path d="M20 6 9 17l-5-5"/>`,
  globe: `<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>`,
  sliders: `<path d="M4 7h9"/><path d="M19 7h1"/><circle cx="16" cy="7" r="2.5"/><path d="M4 17h1"/><path d="M11 17h9"/><circle cx="8" cy="17" r="2.5"/>`,
};

function icon(name: string): string {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

// Colours from the app's AppColors, so the page feels like ShelfSnap
const STYLES = `
:root {
  --primary: #2F6B4F; --primary-dark: #1F4A36;
  --bg: #FFFFFF; --muted: #F4F4F3; --text: #1B2B22; --text-2: #5F6F66;
  --hint: #9AA8A0; --border: #E4E6E5; --ledge: #CDD3D0;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font: 16px/1.5 "DM Sans", system-ui, sans-serif;
  min-height: 100vh; display: flex; flex-direction: column;
}
body > main { flex: 1; width: 100%; }
a { color: var(--primary); }
a:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
/* The page runs the full width of the window; text blocks keep their own
   line lengths */
.wrap { margin: 0 auto; padding: 0 clamp(16px, 3vw, 48px); }
.hero {
  position: relative; min-height: 240px; display: flex; align-items: flex-end;
  background: var(--primary-dark) center / cover no-repeat;
}
.hero::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(27,43,34,.85), rgba(27,43,34,.15));
}
.hero .wrap {
  position: relative; z-index: 1; width: 100%; padding-bottom: 28px; color: #fff;
  display: flex; align-items: flex-end; justify-content: space-between; gap: 32px;
}
.hero-text { min-width: 0; }
.hero h1 { margin: 0; font-size: clamp(28px, 6vw, 44px); line-height: 1.1; letter-spacing: -0.01em; }
.hero-text p { margin: 8px 0 0; max-width: 60ch; color: rgba(255,255,255,.88); }
.hero-text .button { margin-top: 16px; background: #fff; color: var(--primary-dark); }
.bar {
  display: flex; flex-wrap: wrap; gap: 12px; align-items: center;
  justify-content: space-between; padding: 24px 0 8px;
}
.icon { width: 18px; height: 18px; flex: none; }
.search { position: relative; flex: 1 1 260px; max-width: 420px; display: flex; }
.search .icon { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--hint); pointer-events: none; }
.search input {
  width: 100%; padding: 12px 16px 12px 42px; font: inherit; color: var(--text);
  border: 1px solid var(--border); border-radius: 16px; background: var(--bg);
}
.bar .count { color: var(--text-2); font-size: 14px; }
/* With no books there's no search or count, only the phone's genre row */
.bar:not(:has(.count)) { padding: 0; }
/* Genres in a left panel, beside the books */
.layout { display: grid; grid-template-columns: 360px minmax(0, 1fr); gap: clamp(24px, 3vw, 48px); align-items: start; }
.layout.solo { display: block; }
.layout .bar { padding-top: 24px; }
.filters {
  position: sticky; top: 0; max-height: 100vh; overflow-y: auto;
  padding: 26px 6px 24px 2px; scrollbar-width: thin;
}
.filters-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.filters h2 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.01em; }
.filters-clear { font-size: 14px; font-weight: 600; }
.filters-note { margin: 12px 0 0; font-size: 13px; color: var(--text-2); }
/* The search row: on wide screens its parts sit straight in the bar */
.tools { display: contents; }
.genre-button, .picked { display: none; }
.badge {
  min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; font-size: 12px;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--primary-dark); color: #fff;
}
/* Genres in two columns, largest first, reading across */
.stack { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.volume {
  position: relative; display: flex; align-items: center; gap: 8px; min-height: 40px;
  padding: 7px 12px 7px 10px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--bg); color: var(--text); cursor: pointer; font-size: 14px; line-height: 1.2;
  user-select: none;
}
.volume input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none; }
.tick {
  width: 16px; height: 16px; flex: none; border: 1.5px solid var(--ledge); border-radius: 4px;
  display: flex; align-items: center; justify-content: center;
}
.tick svg { width: 12px; height: 12px; stroke-width: 3; opacity: 0; }
/* Long names ("Biography & Memoir") wrap to a second line rather than being cut */
.volume-name { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.volume-count { font-size: 13px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.volume:hover { border-color: var(--primary); }
.volume:hover .tick { border-color: var(--primary); }
.volume:has(input:checked) { background: var(--primary-dark); border-color: var(--primary-dark); color: #fff; }
.volume:has(input:checked) .tick { background: #fff; border-color: #fff; color: var(--primary-dark); }
.volume:has(input:checked) .tick svg { opacity: 1; }
.volume:has(input:checked) .volume-count { color: rgba(255,255,255,.78); }
.volume:has(input:focus-visible) { outline: 2px solid var(--primary); outline-offset: 2px; }
.results.busy { opacity: .45; transition: opacity .15s; }
/* Phones: a shorter banner, then search and a Genres button in one row that
   stays at the top while the books scroll. The genres open in a sheet from
   the bottom; without the script they stay in the page, as on wide screens. */
@media (max-width: 759px) {
  .hero { min-height: 168px; }
  .hero .wrap { padding-bottom: 20px; }
  .hero-text p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  /* The info card's Download already covers phones */
  #join { display: none; }
  .layout { display: block; }
  .filters { position: static; max-height: none; overflow: visible; padding: 20px 0 0; }
  .filters.js { display: none; }
  .bar { display: contents; }
  .tools { display: none; }
  .tools:has(> :not([hidden])) {
    position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 10px;
    margin: 0 calc(-1 * clamp(16px, 3vw, 48px)); padding: 12px clamp(16px, 3vw, 48px);
    background: var(--bg); border-bottom: 1px solid var(--border);
  }
  .tools .search { flex: 1 1 0; max-width: none; }
  .genre-button {
    display: inline-flex; align-items: center; gap: 8px; padding: 0 14px; min-height: 46px;
    font: inherit; font-weight: 600; color: var(--text); cursor: pointer;
    border: 1px solid var(--border); border-radius: 16px; background: var(--bg);
  }
  .genre-button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
  /* The ticked genres, each a tap from being taken off */
  .picked {
    display: flex; align-items: center; gap: 8px; flex-basis: 100%; margin: 0; padding: 0;
    list-style: none; overflow-x: auto; scrollbar-width: none;
  }
  .picked a {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px 6px 12px; white-space: nowrap;
    border-radius: 10px; background: var(--primary-dark); color: #fff;
    font-size: 14px; font-weight: 600; text-decoration: none;
  }
  .picked a .icon { width: 14px; height: 14px; }
  .picked .picked-clear { padding: 6px 4px; background: none; color: var(--primary); }
  .bar .count { display: block; padding: 14px 0 0; }
}
/* The genres sheet, opened from the Genres button */
.sheet-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.sheet-head h2 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
.sheet-clear {
  padding: 6px 2px; border: 0; background: none; cursor: pointer;
  font: inherit; font-size: 14px; font-weight: 600; color: var(--primary);
}
.sheet .volume { min-height: 44px; }
.sheet-foot { padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); }
.sheet-foot .button { width: 100%; justify-content: center; border: 0; font: inherit; font-weight: 600; cursor: pointer; }
.sheet-clear:focus-visible, .sheet-foot .button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .results.busy { transition: none; }
}
.grid {
  list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 24px 20px;
  /* Seven books a row at most, so covers grow on wide screens; fewer when a
     cover would drop under 120px */
  grid-template-columns: repeat(auto-fill, minmax(max(120px, calc((100% - 120px) / 7)), 1fr));
}
.book { min-width: 0; }
.book-open {
  display: block; width: 100%; padding: 0; border: 0; background: none;
  font: inherit; color: inherit; text-align: left; cursor: pointer;
}
.book-open:focus-visible { outline: 2px solid var(--primary); outline-offset: 4px; border-radius: 12px; }
.book-open:hover .cover { border-color: var(--primary); }
.book-open:hover .title { color: var(--primary-dark); text-decoration: underline; text-underline-offset: 2px; }
.cover {
  aspect-ratio: 2 / 3; border-radius: 12px; overflow: hidden; background: var(--muted);
  border: 1px solid var(--border); display: flex; align-items: center; justify-content: center;
}
.cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover span { padding: 12px; text-align: center; font-weight: 600; color: var(--primary-dark); font-size: 14px; }
.book .title { margin-top: 8px; font-size: 15px; line-height: 1.3; font-weight: 600; }
.book .meta { margin-top: 2px; font-size: 13px; color: var(--text-2); }
/* Blank covers while the whole-library search runs, so the page's own books
   don't read as the answer */
.loading .cover { border-color: transparent; animation: pulse 1s ease-in-out infinite alternate; }
.loading .line { height: 12px; width: 80%; margin-top: 10px; border-radius: 6px; background: var(--muted); }
.loading .line + .line { width: 50%; margin-top: 6px; }
@keyframes pulse { to { opacity: .4; } }
@media (prefers-reduced-motion: reduce) { .loading .cover { animation: none; } }
@media (max-width: 599px) {
  .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 10px; }
  .book .cover { border-radius: 10px; }
  .book .cover span { padding: 6px; font-size: 12px; }
  .book .title { margin-top: 6px; font-size: 13px; }
  .book .meta { font-size: 12px; }
}
.panel {
  padding: 0; border: 0; border-radius: 20px; color: var(--text); background: var(--bg);
  width: min(680px, calc(100% - 32px)); max-width: none; max-height: min(86vh, 780px);
  box-shadow: 0 24px 64px rgba(27,43,34,.28);
}
.panel[open] { display: flex; flex-direction: column; }
.panel::backdrop { background: rgba(27,43,34,.55); }
.panel-inner { overflow-y: auto; padding: 28px; overscroll-behavior: contain; }
.panel-close {
  position: absolute; top: 12px; right: 12px; width: 40px; height: 40px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; cursor: pointer;
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
}
.panel-close:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.detail { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 20px 24px; align-items: start; }
.detail .cover { border-radius: 12px; }
.detail .cover span { font-size: 15px; }
.detail-head { padding-right: 40px; }
.detail-head h2 { margin: 0; font-size: 24px; line-height: 1.2; letter-spacing: -0.01em; }
.detail-head .subtitle { margin: 6px 0 0; font-size: 16px; color: var(--text-2); }
.detail-head .authors { margin: 10px 0 0; font-weight: 600; }
.genre-links { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; padding: 0; list-style: none; }
.genre-links a {
  display: inline-block; padding: 5px 12px; border: 1px solid var(--border); border-radius: 8px;
  font-size: 14px; font-weight: 600; color: var(--text); text-decoration: none;
}
.genre-links a:hover { border-color: var(--primary); color: var(--primary-dark); }
.detail-more { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 20px; }
.facts {
  margin: 0; padding: 16px 18px; border: 1px solid var(--border); border-radius: 16px;
  display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 20px; font-size: 15px;
}
.facts dt { color: var(--text-2); }
.facts dd { margin: 0; overflow-wrap: anywhere; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.chips li { padding: 4px 12px; border: 1px solid var(--border); border-radius: 999px; font-size: 13px; color: var(--text-2); }
.blurb h3 { margin: 0 0 6px; font-size: 16px; }
.blurb p { margin: 0 0 12px; color: var(--text-2); max-width: 64ch; }
.blurb p:last-child { margin-bottom: 0; }
@media (min-width: 600px) {
  .detail .cover { grid-row: span 2; }
  .detail-more { grid-column: 2; }
}
@media (max-width: 599px) {
  .panel {
    width: 100%; max-height: 90vh; margin: auto 0 0; border-radius: 20px 20px 0 0;
  }
  .panel[open] { animation: rise .22s ease-out; }
  .panel-inner { padding: 24px 16px 32px; }
  .detail { grid-template-columns: 104px minmax(0, 1fr); gap: 16px; }
  .detail-head h2 { font-size: 20px; }
  .detail-head .subtitle { font-size: 15px; }
}
@keyframes rise { from { transform: translateY(24px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .panel[open] { animation: none; } }
.empty { padding: 32px 0; color: var(--text-2); }
.shelf-empty {
  margin-top: 32px; padding: 40px 24px; text-align: center;
  border: 1px dashed #CDD3D0; border-radius: 20px;
}
.shelf-empty .icon { width: 36px; height: 36px; color: var(--primary); stroke-width: 1.5; }
.shelf-empty h2 { margin: 12px 0 0; font-size: 18px; font-weight: 600; color: var(--text); }
.shelf-empty p { margin: 6px auto 0; max-width: 44ch; color: var(--text-2); font-size: 15px; }
.shelf-empty .button { margin-top: 16px; }
.more { display: flex; justify-content: center; padding: 32px 0 8px; }
.button {
  display: inline-flex; align-items: center; gap: 8px; padding: 12px 22px; border-radius: 16px; font-weight: 600;
  text-decoration: none; background: var(--primary); color: #fff;
}
.button.ghost { background: var(--bg); color: var(--primary); border: 1px solid var(--border); }
/* The ShelfSnap title with the download button under it */
.about { display: flex; flex-direction: column; gap: 12px; width: 100%; max-width: 340px; margin: 40px 0 48px; }
.about-art { display: block; border-radius: 16px; overflow: hidden; }
.about-art img { display: block; width: 100%; height: auto; }
/* Inside the edge, since the rounded corners clip anything past it */
.about-art:focus-visible { outline-color: #fff; outline-offset: -6px; }
/* Download and Website side by side, both filled */
.actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.actions .button { box-sizing: border-box; justify-content: center; padding: 12px 14px; }
.hero .actions .button { background: #fff; color: var(--primary-dark); }
.info { margin: 40px 0 48px; padding: 24px 28px; border: 1px solid var(--border); border-radius: 20px; }
.info p { margin: 0; max-width: 72ch; color: var(--text-2); }
.info strong { color: var(--text); }
.info .note { margin-top: 8px; font-size: 14px; }
/* Under 900px the catalog's banner has no room for the title, so the card
   carries it, with the download, instead */
.info-art { max-width: 340px; margin-bottom: 16px; }
.info-get { max-width: 340px; margin: 16px 0 4px; }
@media (max-width: 599px) { .info { padding: 20px; } }
@media (min-width: 900px) { .info-art, .info-get { display: none; } }
/* Wide screens: what ShelfSnap is on the left, how the install works on the
   right, so the card's width is used */
@media (min-width: 900px) {
  .info { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 48px; align-items: center; }
  .info .note { margin-top: 0; padding-left: 24px; border-left: 1px solid var(--border); }
}
/* In the catalog the title sits in the banner, opposite the library's name.
   Narrower screens have no room there, so the info card carries it instead */
.hero .about { display: none; }
@media (min-width: 900px) {
  .hero .about { display: flex; flex: none; width: 300px; margin: 0; gap: 14px; }
}
.credit { border-top: 1px solid var(--border); background: var(--bg); }
.credit .wrap {
  display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center;
  justify-content: center; text-align: center; padding-top: 18px; padding-bottom: 18px;
  font-size: 14px; color: var(--text-2);
}
.credit strong { color: var(--text); font-weight: 600; }
.credit nav { display: flex; gap: 20px; }
.credit a { display: inline-flex; align-items: center; gap: 6px; color: var(--text-2); text-decoration: none; font-weight: 600; }
.credit a:hover { color: var(--primary); }
.clamp { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
[hidden] { display: none !important; }
`;

// noindex keeps unlisted libraries, and pages that aren't catalogs, out of
// search results
function layout(
  title: string,
  description: string,
  body: string,
  nonce: string,
  noindex = false,
) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta name="theme-color" content="#2F6B4F">
<link rel="icon" href="/site/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/site/apple-touch-icon.png">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700&display=swap">
<style>${STYLES}</style>
</head>
<body>
${body}
<footer class="credit">
  <div class="wrap">
    <span>Created by <strong>${AUTHOR_NAME}</strong></span>
    <nav aria-label="Creator links">
      <a href="${AUTHOR_GITHUB}" rel="me noopener" target="_blank">${icon("github")}GitHub</a>
      <a href="${AUTHOR_LINKEDIN}" rel="me noopener" target="_blank">${icon("linkedin")}LinkedIn</a>
    </nav>
  </div>
</footer>
</body>
</html>`;
}

// The app download and the home page, which says what the app does
function appActions(extra = ""): string {
  return `<div class="actions${extra}">
  <a class="button" href="${APK_URL}">${icon("download")}Download</a>
  <a class="button" href="/" target="_blank" rel="noopener">${icon("globe")}Website</a>
</div>`;
}

// The ShelfSnap title, linking to the home page, with the two buttons under it
function about(): string {
  return `<div class="about">
  <a class="about-art" href="/"><img src="/site/shelfsnap.png" alt="ShelfSnap" width="1024" height="273" loading="lazy"></a>
  ${appActions()}
</div>`;
}

// What ShelfSnap is, at the bottom of the page. With art, the catalog's
// card also holds the title and the download on screens under 900px.
function info(art = false): string {
  return `<section class="info" aria-label="About ShelfSnap">
  ${art ? `<a class="about-art info-art" href="/"><img src="/site/shelfsnap.png" alt="ShelfSnap" width="1024" height="273" loading="lazy"></a>` : ""}
  <p><strong>This catalog is kept in ShelfSnap</strong>, a free, open-source app for people who own physical books. Scan a shelf, share a library, lend a copy. <a href="/">See what it does</a></p>
  ${art ? appActions(" info-get") : ""}
  <p class="note">The Android app downloads as an APK file. Your phone asks once before installing apps from outside the Play Store.</p>
</section>`;
}

function cover(book: CatalogBook, lazy: boolean): string {
  return book.coverUrl
    ? `<img src="${esc(book.coverUrl)}" alt=""${lazy ? ' loading="lazy"' : ""} referrerpolicy="no-referrer">`
    : `<span>${esc(book.title)}</span>`;
}

// Lowercase and accent-free, so the on-page filter matches the way the
// whole-library search does
function searchable(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

// ?genre= repeats for each ticked genre
function genreParams(genres: string[]): string {
  return genres.map((g) => `genre=${esc(g)}`).join("&amp;");
}

function genreHref(handle: string, genres: string[]): string {
  return `/lib/${esc(handle)}${genres.length ? `?${genreParams(genres)}` : ""}`;
}

// " in Fantasy", " in Fantasy or Horror", " in 3 genres"; plain text, not
// escaped, since labels come from the fixed list
function genresPhrase(labels: string[]): string {
  if (!labels.length) return "";
  if (labels.length <= 2) return ` in ${labels.join(" or ")}`;
  return ` in ${labels.length} genres`;
}

// What the panel shows when a book is tapped. It sits in a <template>
// next to the book, so opening it costs no requests. Its genres link to
// their shelf; Google's categories stay plain text.
function bookDetail(book: CatalogBook, handle: string): string {
  const facts: [string, string | null][] = [
    ["Published", book.publishedDate],
    ["Publisher", book.publisher],
    ["Pages", book.pageCount ? String(book.pageCount) : null],
    ["Language", book.language],
    ["ISBN", book.isbn],
  ];
  const shown = facts.filter((f): f is [string, string] => f[1] !== null);
  const factList = shown.length
    ? `<dl class="facts">${shown.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`
    : "";
  const chips = book.categories.length
    ? `<ul class="chips" aria-label="Categories">${book.categories.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>`
    : "";
  const blurb = book.description
    ? `<div class="blurb"><h3>About this book</h3>${book.description
        .split(/\n+/)
        .map((p) => `<p>${esc(p)}</p>`)
        .join("")}</div>`
    : "";
  const genres = book.genres.length
    ? `<ul class="genre-links" aria-label="Genres">${book.genres
        .map((g) => `<li><a href="${genreHref(handle, [g])}">${esc(genreLabel(g))}</a></li>`)
        .join("")}</ul>`
    : "";

  return `<div class="detail">
  <div class="cover">${cover(book, false)}</div>
  <div class="detail-head">
    <h2 id="panel-title">${esc(book.title)}</h2>
    ${book.subtitle ? `<p class="subtitle">${esc(book.subtitle)}</p>` : ""}
    ${book.authors.length ? `<p class="authors">${esc(book.authors.join(", "))}</p>` : ""}
    ${genres}
  </div>
  ${factList || chips || blurb ? `<div class="detail-more">${factList}${chips}${blurb}</div>` : ""}
</div>`;
}

function bookItem(book: CatalogBook, handle: string): string {
  const authors = book.authors.join(", ");
  const year = book.publishedDate?.slice(0, 4);
  const search = searchable(`${book.title} ${book.subtitle ?? ""} ${authors}`);

  return `<li class="book" data-search="${esc(search)}">
  <button type="button" class="book-open" aria-haspopup="dialog">
    <span class="cover">${cover(book, true)}</span>
    <span class="title clamp">${esc(book.title)}</span>
    ${authors ? `<span class="meta clamp">${esc(authors)}${year ? ` · ${esc(year)}` : ""}</span>` : ""}
  </button>
  <template>${bookDetail(book, handle)}</template>
</li>`;
}

// Grid items for the whole-library search; the page's script puts them in
// place of the loaded books
export function renderBookItems(books: CatalogBook[], handle: string): string {
  return books.map((book) => bookItem(book, handle)).join("");
}

// The genre panel as the server sends it: only the ticked genres, without
// counts. The page's script swaps in every genre with its count once
// /lib/:handle/genres answers, and reloads the page when a box changes.
function filters(handle: string, genres: string[]): string {
  const volume = (name: string) =>
    `<li><label class="volume"><input type="checkbox" name="genre" value="${esc(name)}" checked autocomplete="off"><span class="tick">${icon("check")}</span><span class="volume-name">${esc(genreLabel(name))}</span></label></li>`;
  const clear = genres.length
    ? `<a class="filters-clear" href="${genreHref(handle, [])}#catalog">Clear</a>`
    : "";
  return `<aside class="filters" id="filters" aria-labelledby="filters-title">
  <div class="filters-head">
    <h2 id="filters-title">Genres</h2>
    ${clear}
  </div>
  <ul class="stack" id="genre-list">${genres.map(volume).join("")}</ul>
  <p class="filters-note">Tick more than one to see books in any of them.</p>
</aside>`;
}

// The search row over the books. On phones it also holds the Genres button,
// which the script shows, and the ticked genres, each linking to the page
// without it.
function tools(handle: string, genres: string[], withSearch: boolean): string {
  const search = withSearch
    ? `<label class="search" id="search-box" hidden>
      ${icon("search")}
      <input id="search" type="search" placeholder="Search by title or author" aria-label="Search all books by title or author" autocomplete="off">
    </label>`
    : "";
  const badge = genres.length ? `<span class="badge">${genres.length}</span>` : "";
  const picked = genres.length
    ? `<ul class="picked" aria-label="Ticked genres">${genres
        .map(
          (g) =>
            `<li><a href="${genreHref(handle, genres.filter((x) => x !== g))}#catalog" aria-label="Take off ${esc(genreLabel(g))}">${esc(genreLabel(g))}${icon("close")}</a></li>`,
        )
        .join("")}${
        genres.length > 1
          ? `<li><a class="picked-clear" href="${genreHref(handle, [])}#catalog">Clear</a></li>`
          : ""
      }</ul>`
    : "";
  return `<div class="tools">
    ${search}
    <button type="button" class="genre-button" id="genre-button" aria-haspopup="dialog" hidden>${icon("sliders")}Genres${badge}</button>
    ${picked}
  </div>`;
}

// The genres sheet for phones. The script moves the genre list into it
// while it's open, and back into the panel when it closes.
function genreSheet(): string {
  return `<dialog class="panel sheet" id="genre-sheet" aria-labelledby="sheet-title">
  <div class="panel-inner">
    <div class="sheet-head"><h2 id="sheet-title">Genres</h2><button type="button" class="sheet-clear">Clear</button></div>
  </div>
  <div class="sheet-foot"><button type="button" class="button sheet-done">Show books</button></div>
</dialog>`;
}

export function renderCatalog(catalog: Catalog, nonce: string): string {
  const { library, books, nextCursor, handle, genres } = catalog;
  const banner = BANNERS[library.banner];
  const labels = genres.map(genreLabel);
  const phrase = genresPhrase(labels);
  const description =
    library.description ?? `Books in ${library.name}, shared with ShelfSnap.`;

  const empty = genres.length
    ? `<div class="shelf-empty">
  ${icon("book")}
  <h2>No public books${esc(phrase)} yet</h2>
  <p>Tick another genre, or browse everything that's public.</p>
  <a class="button ghost" href="${genreHref(handle, [])}#catalog">Show all books</a>
</div>`
    : `<div class="shelf-empty">
  ${icon("book")}
  <h2>No public books here yet</h2>
  <p>Books the owner marks as public show up here. Join the library in ShelfSnap to see everything it holds.</p>
</div>`;

  const list = books.length
    ? `<ul class="grid" id="books">${renderBookItems(books, handle)}</ul>
<ul class="grid" id="results" hidden></ul>
<ul class="grid loading" id="searching" aria-hidden="true" hidden>${'<li class="book"><div class="cover"></div><div class="line"></div><div class="line"></div></li>'.repeat(10)}</ul>
<p class="empty" id="no-match" role="status" hidden></p>`
    : empty;

  const moreHref = `/lib/${esc(handle)}?${genres.length ? `${genreParams(genres)}&amp;` : ""}after=${esc(nextCursor ?? "")}#catalog`;
  const more = nextCursor
    ? `<div class="more" id="more"><a class="button ghost" href="${moreHref}">${icon("more")}${genres.length ? `More${esc(phrase)}` : "More books"}</a></div>`
    : "";

  const bookCount = `${books.length} book${books.length === 1 ? "" : "s"}${esc(phrase)}${nextCursor ? " on this page" : ""}`;

  // Join opens the library in the app, where people ask to join. The app is
  // Android only, so the button shows only on Android: an intent link that
  // opens the installed app, or downloads it when it isn't installed.
  const androidJoin = `intent://lib/${handle}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(APK_URL)};end`;
  const joinScript = `<script nonce="${nonce}">
if (/Android/i.test(navigator.userAgent)) {
  const join = document.getElementById("join");
  join.href = ${JSON.stringify(androidJoin)};
  join.hidden = false;
}
</script>`;

  // The panel that opens when a book is tapped, filled from the book's
  // <template>; Esc, the close button and a tap outside it close it
  const panel = books.length
    ? `<dialog class="panel" id="book-panel" aria-labelledby="panel-title">
  <div class="panel-inner"></div>
  <button type="button" class="panel-close" aria-label="Close">${icon("close")}</button>
</dialog>`
    : "";

  const showShelf = books.length > 0 || genres.length > 0;

  // The genre script asks /lib/:handle/genres for the counts and fills the
  // panel with every genre that has public books. The counts are kept for
  // the visit, so after a box reloads the page the panel draws at once.
  // Typing filters the loaded books at once. A moment after typing stops,
  // the page asks /lib/:handle/search, which searches every public book the
  // way the app does (within the ticked genres), and shows those matches instead.
  const script = showShelf
    ? `<script nonce="${nonce}">
(() => {
  const handle = ${JSON.stringify(handle)};
  const genres = ${JSON.stringify(genres)};
  const tickedLabels = ${JSON.stringify(Object.fromEntries(genres.map((g) => [g, genreLabel(g)])))};
  const order = ${JSON.stringify(Object.values(GENRES))};
  const inGenre = ${JSON.stringify(phrase)};
  const hasMore = ${JSON.stringify(nextCursor !== null)};
  const tickSvg = ${JSON.stringify(icon("check")).replace(/</g, "\\u003c")};
  const base = "/lib/" + handle;
  const count = document.getElementById("count");
  let pageCount = count ? count.textContent : "";
  const fmt = (n) => n.toLocaleString("en");
  const books = (n) => fmt(n) + (n === 1 ? " book" : " books");

  // Kept per tab, for this library only; private browsing may refuse it
  const key = (k) => "catalog:" + handle + ":" + k;
  const recall = (k) => { try { return sessionStorage.getItem(key(k)); } catch { return null; } };
  const keep = (k, v) => {
    try { v === null ? sessionStorage.removeItem(key(k)) : sessionStorage.setItem(key(k), v); } catch {}
  };

  const filters = document.getElementById("filters");
  const list = document.getElementById("genre-list");
  const area = document.getElementById("results-area");
  const note = filters.querySelector(".filters-note");
  const sheet = document.getElementById("genre-sheet");
  const sheetBody = sheet.querySelector(".panel-inner");
  const genreButton = document.getElementById("genre-button");

  // On a phone the genres open in a sheet. Ticks there wait until it
  // closes, so picking three genres reloads the page once, not three times.
  filters.classList.add("js");
  genreButton.hidden = false;
  genreButton.addEventListener("click", () => {
    sheetBody.append(list, note);
    sheet.showModal();
    sheetBody.scrollTop = 0;
  });
  sheet.querySelector(".sheet-done").addEventListener("click", () => sheet.close());
  sheet.querySelector(".sheet-clear").addEventListener("click", () => {
    for (const i of list.querySelectorAll("input")) i.checked = false;
  });
  // The sheet's parts fill it, so a click on the dialog itself is the backdrop
  sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener("close", () => {
    filters.append(list, note);
    const chosen = picked();
    if (chosen.length !== genres.length || chosen.some((g) => !genres.includes(g))) show(chosen);
  });
  // Turning a phone sideways can make the page wide, where the panel shows
  matchMedia("(max-width: 759px)").addEventListener("change", (e) => {
    if (!e.matches && sheet.open) sheet.close();
  });

  const picked = () => [...list.querySelectorAll("input:checked")].map((i) => i.value);
  // The app's order, so one set of genres has one address for the cache
  function show(chosen) {
    const query = order.filter((n) => chosen.includes(n)).map((n) => "genre=" + encodeURIComponent(n)).join("&");
    area.classList.add("busy");
    location.assign(base + (query ? "?" + query : "") + "#catalog");
  }

  function volume(name, label, n, checked) {
    const li = document.createElement("li");
    const box = document.createElement("label");
    box.className = "volume";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "genre";
    input.value = name;
    input.checked = checked;
    input.setAttribute("aria-label", label + ", " + books(n));
    const tick = document.createElement("span");
    tick.className = "tick";
    tick.innerHTML = tickSvg;
    const text = document.createElement("span");
    text.className = "volume-name";
    text.textContent = label;
    const num = document.createElement("span");
    num.className = "volume-count";
    num.textContent = fmt(n);
    box.append(input, tick, text, num);
    li.append(box);
    return li;
  }

  let refocused = false;
  function render(data) {
    const all = data.genres.slice();
    for (const g of genres) {
      if (!all.some((x) => x.name === g)) all.push({ name: g, label: tickedLabels[g], count: 0 });
    }
    list.replaceChildren(...all.map((g) => volume(g.name, g.label, g.count, genres.includes(g.name))));
    // The box ticked before the reload gets focus back, for keyboards
    if (!refocused) {
      refocused = true;
      const last = recall("focus");
      keep("focus", null);
      const box = last && [...list.querySelectorAll("input")].find((i) => i.value === last);
      if (box) box.focus({ preventScroll: true });
    }
    // With more pages, the page only knows its own count; show the total
    // when it's known (one genre or none; books can sit in two genres)
    if (count && hasMore && genres.length < 2) {
      const n = genres.length ? all.find((g) => g.name === genres[0]).count : data.total;
      const text = books(n) + inGenre;
      if (count.textContent === pageCount) count.textContent = text;
      pageCount = text;
    }
  }

  const cached = recall("genres");
  if (cached) { try { render(JSON.parse(cached)); } catch {} }
  fetch(base + "/genres", { headers: { Accept: "application/json" } })
    .then((res) => { if (!res.ok) throw new Error("HTTP " + res.status); return res.text(); })
    .then((text) => {
      if (text !== cached) render(JSON.parse(text));
      keep("genres", text);
    })
    // The server's panel (the ticked genres and Clear) still works
    .catch(() => {});

  list.addEventListener("change", (e) => {
    const box = e.target;
    if (!(box instanceof HTMLInputElement) || sheet.open) return;
    keep("focus", box.value);
    show(picked());
  });
  // Back to this page from the cache: undo the half-made change
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    area.classList.remove("busy");
    for (const i of list.querySelectorAll("input")) i.checked = genres.includes(i.value);
  });

  const input = document.getElementById("search");
  const grid = document.getElementById("books");
  if (!grid) return;
  const results = document.getElementById("results");
  const more = document.getElementById("more");
  const searching = document.getElementById("searching");
  const status = document.getElementById("no-match");
  const items = [...grid.querySelectorAll(".book")];
  let timer = 0;
  let controller = null;

  const clean = (s) => s.toLowerCase().normalize("NFD").replace(/\\p{M}/gu, "");
  // Same word rules as the app's search tokens
  const searchWords = (s) => clean(s).split(/[^\\p{L}\\p{N}]+/u)
    .filter((w) => w.length >= ${SEARCH_TOKEN_MIN}).map((w) => w.slice(0, ${SEARCH_TOKEN_MAX}));

  // A status line, with an optional link after it
  const say = (text, link) => {
    status.replaceChildren(text);
    if (link) {
      const a = document.createElement("a");
      a.href = link.href;
      a.textContent = link.text;
      status.append(" ", a);
    }
    status.hidden = !text;
  };

  function showPage() {
    results.hidden = true;
    results.replaceChildren();
    searching.hidden = true;
    grid.hidden = false;
    if (more) more.hidden = false;
  }

  // Blank covers in place of the page's books until the search answers
  function showLoading() {
    grid.hidden = true;
    if (more) more.hidden = true;
    searching.hidden = false;
  }

  function filterPage(value) {
    const words = clean(value).split(/\\s+/).filter(Boolean);
    let shown = 0;
    for (const item of items) {
      const match = words.every((w) => item.dataset.search.includes(w));
      item.hidden = !match;
      if (match) shown++;
    }
    return shown;
  }

  async function searchLibrary(query, value, shown) {
    controller = new AbortController();
    try {
      const url = base + "/search?q=" + encodeURIComponent(query) + genres.map((g) => "&genre=" + encodeURIComponent(g)).join("");
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (input.value !== value) return;
      // Built and escaped on the server, same as the books above
      results.innerHTML = data.html;
      searching.hidden = true;
      results.hidden = false;
      const n = data.count;
      count.textContent = fmt(n) + (data.capped ? " newest matches" : n === 1 ? " match" : " matches") + inGenre;
      if (data.capped) say("Only the newest matches are shown. Add another word to narrow the search.");
      else if (n) say("");
      else if (genres.length) {
        say("No books" + inGenre + " match \\u201c" + value.trim() + "\\u201d.",
          { href: base + "?q=" + encodeURIComponent(value.trim()), text: "Search all books" });
      }
      else say("No books in this library match your search.");
    } catch (err) {
      if (err.name === "AbortError") return;
      // Fall back to the matches on this page
      showPage();
      count.textContent = shown + " on this page";
      say("Couldn't search the whole library, so only the books on this page are shown.");
    }
  }

  document.getElementById("search-box").hidden = false;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    if (controller) controller.abort();
    showPage();
    const value = input.value;
    const shown = filterPage(value);
    if (!value.trim()) {
      count.textContent = pageCount;
      say("");
      return;
    }
    const words = searchWords(value);
    if (!words.length) {
      count.textContent = shown + " on this page";
      say(shown ? "" : "No books on this page match your search.");
      return;
    }
    count.textContent = "Searching all books…";
    say("");
    showLoading();
    timer = setTimeout(() => searchLibrary(words.join(" "), value, shown), 350);
  });

  const dialog = document.getElementById("book-panel");
  const body = dialog.querySelector(".panel-inner");
  document.querySelector("main").addEventListener("click", (e) => {
    const button = e.target.closest(".book-open");
    if (!button) return;
    body.replaceChildren(button.parentElement.querySelector("template").content.cloneNode(true));
    dialog.showModal();
    body.scrollTop = 0;
  });
  dialog.querySelector(".panel-close").addEventListener("click", () => dialog.close());
  // The panel fills the dialog, so a click on the dialog itself is the backdrop
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  // "Search all books" from a genre carries the search over in ?q=
  const carried = new URLSearchParams(location.search).get("q");
  if (carried) {
    input.value = carried.slice(0, ${SEARCH_QUERY_MAX});
    input.dispatchEvent(new Event("input"));
  }
})();
</script>`
    : "";

  const body = `<header class="hero" style="background-image:url('${banner}')">
  <div class="wrap">
    <div class="hero-text">
      <h1>${esc(library.name)}</h1>
      ${library.description ? `<p>${esc(library.description)}</p>` : ""}
      <a class="button" id="join" href="${APK_URL}" hidden>${icon("join")}Join in ShelfSnap</a>
    </div>
    ${about()}
  </div>
</header>
<main class="wrap">
  <div class="layout${showShelf ? "" : " solo"}" id="catalog">
    ${showShelf ? filters(handle, genres) : ""}
    <div class="results" id="results-area">
      ${
        showShelf
          ? `<div class="bar">
        ${tools(handle, genres, books.length > 0)}
        ${books.length ? `<span class="count" id="count" aria-live="polite">${bookCount}</span>` : ""}
      </div>`
          : ""
      }
      ${list}
      ${more}
    </div>
  </div>
  ${info(true)}
</main>
${panel}
${showShelf ? genreSheet() : ""}
${joinScript}
${script}`;

  return layout(
    labels.length ? `${labels.join(", ")} · ${library.name} · ShelfSnap` : `${library.name} · ShelfSnap`,
    description,
    body,
    nonce,
    library.unlisted,
  );
}

export function renderNotFound(nonce: string): string {
  const body = `<main class="wrap" style="padding-top:64px">
  <h1 style="margin:0;font-size:32px">No public library here</h1>
  <p style="color:var(--text-2);max-width:56ch">This address doesn't belong to a public library. It may have been changed, or the library may now be private.</p>
  ${about()}
  ${info()}
</main>`;
  return layout("Library not found · ShelfSnap", "No public library at this address.", body, nonce, true);
}

export function renderError(nonce: string): string {
  const body = `<main class="wrap" style="padding-top:64px">
  <h1 style="margin:0;font-size:32px">This catalog didn't load</h1>
  <p style="color:var(--text-2);max-width:56ch">Something went wrong on our side. Refresh the page in a minute.</p>
</main>`;
  return layout("Catalog unavailable · ShelfSnap", "This catalog didn't load.", body, nonce, true);
}
