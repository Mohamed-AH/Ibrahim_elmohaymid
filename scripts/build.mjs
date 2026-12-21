#!/usr/bin/env node
/* Pre-renders the site: site/ (+ data) -> dist/ with one real HTML file per page, sitemap.xml, robots.txt, _redirects, 404.html.
   No dependencies. Run:  node scripts/build.mjs   (wrangler.jsonc runs it automatically on every deploy). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { init, setAnnouncements, setTweets, applyMedia, mergeLibraries, state, SITE, OFFICIAL_NAME, SHORT_NAME, byId, seriesById, SECTIONS, secById, isFlat, href, SCHEDULE, hasDocs, CONTACT } from "../site/js/core.js";
import { resolve, notFoundPage, chromeTop, chromeBottom, footer, headHtml } from "../site/js/views.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "site"), OUT = path.join(ROOT, "dist");
const readJSON = (f, optional = false) => { try { return JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")); } catch (e) { if (optional) return null; throw e; } };

const t0 = Date.now();
/* MEDIA_JSON=<file>: build with another media manifest (tests/player_check.mjs uses tests/fixtures/media.json) */
const MEDIA = process.env.MEDIA_JSON ? JSON.parse(fs.readFileSync(path.resolve(process.env.MEDIA_JSON), "utf8")) : readJSON("data/media.json", true);
const ALL0 = mergeLibraries(readJSON("data/library.json", true), readJSON("data/makkah.json", true), readJSON("data/books.json", true));   // library.json + lessons imported from makkahscholars.org + the books (tools/import_writings.py)
/* Only hosted lessons are published (owner 2026-12-17: "publish after upload is complete, we don't want to send users to
   Telegram"): a lesson with no file in media.json, and a series with none hosted, wait until the owner runs fetch_audio.py.
   SHOW_UNHOSTED=1 publishes them too (linking to their Telegram post); MEDIA_JSON test builds keep all. */
const strict = MEDIA && Object.keys(MEDIA).length && !process.env.SHOW_UNHOSTED && !process.env.MEDIA_JSON;
/* the same for the books: a PDF not yet hosted by tools/fetch_docs.py is left out, and a book with none of its files hosted */
const ALL = strict ? { ...ALL0, books: (ALL0.books || []).map(b => ({ ...b, files: b.files.filter(f => MEDIA[f.url] && /^https:\/\//.test(MEDIA[f.url].url || "")) })).filter(b => b.files.length) } : ALL0;
if (strict && (ALL0.books || []).length) console.log(`${(ALL0.books || []).length - ALL.books.length} books wait for their PDF (tools/fetch_docs.py)`);
const hosted = strict ? new Set(applyMedia(ALL, MEDIA).lessons.filter(l => l.src).map(l => l.id)) : null;
const LIB = hosted ? (ls => ({ ...ALL, lessons: ls, series: (ALL.series || []).filter(s => ls.some(l => l.series === s.id)) }))((ALL.lessons || []).filter(l => hosted.has(l.id))) : ALL;
if (hosted) console.log(`${(ALL.lessons || []).length - LIB.lessons.length} lessons wait for hosted audio (SHOW_UNHOSTED=1 shows them)`);
init(readJSON("catalogue.json"), LIB, readJSON("data/bio.json", true), MEDIA, readJSON("data/articles.json", true));
const DB = state.DB;
setAnnouncements(readJSON("data/announcements.json", true));
setTweets(readJSON("data/tweets.json", true));   // the Sheikh's tweets (tools/import_tweets.py)   // posters whose end date has passed are left out

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: s => !/[\\/]shell\.html$/.test(s) && !/[\\/]data[\\/]media\.json$/.test(s) && !/[\\/]data[\\/](makkah|books|articles|tweets)\.json$/.test(s) });   // the manifest stays out of dist: the merged library below carries the mirrored links

const shell = fs.readFileSync(path.join(SRC, "shell.html"), "utf8");
const fill = (tpl, map) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => map[k]);   // single pass: page content is never re-scanned for placeholders
/* The 24-hour channel card («بث متواصل ٢٤ ساعة», صوتي | مدغشقر): served under /rebroadcast/ on this domain by the rebroadcast
   Worker (not this repo), drawn into the home page's #dj-live slot. Only the home page loads it. */
const LIVE_TAG = '<script src="/rebroadcast/mini.js" defer></script>';
const render = p => fill(shell, { HEAD: headHtml(p), TOP: chromeTop(p.nav), MAIN: p.html, FOOT: footer(), BOTTOM: chromeBottom(p.nav), ROUTE: p.path,
  TAIL: p.path === "/" ? LIVE_TAG : "" });
const write = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
write("data/library.json", JSON.stringify(applyMedia(LIB, MEDIA)));
if (state.tweets.length) write("data/tweets.json", JSON.stringify({ tweets: state.tweets }));   // loaded only when the footer links /tweets/
if (state.articles.length) write("data/articles.json", JSON.stringify({ articles: state.articles }));   // the browser loads it only when the footer links /articles/   // the one library file browsers load: all sources merged, mirrored links applied
{ /* CSP: allow audio only from the hosts our own copies live on (MEDIA_BASE of tools/fetch_audio.py) */
  const hosts = [...new Set(Object.values(MEDIA || {}).map(m => { try { const u = new URL(m.url); return u.protocol === "https:" ? u.origin : ""; } catch { return ""; } }).filter(Boolean))].sort();
  const hf = path.join(OUT, "_headers");
  fs.writeFileSync(hf, fs.readFileSync(hf, "utf8").replace(/media-src ([^;]*)/, (_, cur) => "media-src " + [...new Set([...cur.trim().split(/\s+/), ...hosts])].join(" ")));   // keeps the hosts _headers already lists (the 24-hour channel)
}

/* routes */
const routes = ["/", "/library/", "/search/"];
if (DB.books.length) routes.push("/books/");
if (state.articles.length) { routes.push(href.articles()); for (const a of state.articles) routes.push(href.article(a.id)); }
if (state.tweets.length) { routes.push(href.tweets()); for (const t of state.tweets) routes.push(href.tweet(t.id)); }
if (state.bio) routes.push("/about/");
if (state.ann.length) routes.push("/announcements/");   // no page (and no sitemap entry) while there are no posters
if (hasDocs()) routes.push("/tazkiyat/");
if (CONTACT) routes.push("/contact/", "/contact/sent/", "/contact/error/");
if (SCHEDULE.items.length) routes.push("/schedule/");
for (const s of SECTIONS) if (s.id !== "books" && !isFlat(s.id) && DB.series.some(x => x.sec === s.id)) routes.push(`/section/${s.id}/`);
for (const s of DB.series) routes.push(href.series(s.id));
for (const l of DB.lessons) routes.push(href.lesson(l.id));

const indexable = [];
let bad = 0;
for (const r of routes) {
  const p = resolve(r);
  if (p.status !== 200) { console.error("!! route did not resolve:", r); bad++; continue; }
  write(r.replace(/^\//, "") + "index.html", render(p));
  if (!p.noindex) indexable.push(r);
}
write("404.html", render(notFoundPage()));

/* web app manifest: what Android / desktop Chrome use when the site is added to the home screen (iOS reads the apple-* tags in
   shell.html instead). The icons come from tools/make_icons.mjs. */
write("manifest.webmanifest", JSON.stringify({
  id: "/", name: OFFICIAL_NAME, short_name: SHORT_NAME, description: resolve("/").description,
  lang: "ar", dir: "rtl", start_url: "/", scope: "/", display: "standalone", orientation: "any",
  background_color: "#16224a", theme_color: "#16224a", categories: ["education", "books"],
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
    { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 2) + "\n");

/* sitemap / robots / redirects */
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(r => `  <url><loc>${SITE}${r}</loc></url>`).join("\n")}\n</urlset>\n`);
// Preview stage (until the Sheikh approves the site and it has its own domain): ask search engines to stay away. PUBLIC=1 opens it.
write("robots.txt", process.env.PUBLIC ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n");
const flat = SECTIONS.filter(s => s.id !== "books" && isFlat(s.id) && DB.series.some(x => x.sec === s.id));
const moved = { misc: "lectures",   // series merged into another (old links keep working)
  "durar-bahiyya": "af-durar-bahiyya", "qawaid-4": "af-qawaid-4" };   // books taught in Africa, moved to «دروس أفريقيا» (2026-12-20)
/* a lesson hidden as a copy of another ("same_as" in data/telegram_overrides.json) sends its old link to the one kept */
const copies = Object.entries((() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/telegram_overrides.json"), "utf8")); } catch { return {}; } })())
  .filter(([a, o]) => o && o.publish === false && typeof o.same_as === "string" && !byId[a] && byId[o.same_as]).map(([a, o]) => `${href.lesson(a)} ${href.lesson(o.same_as)} 301`);
write("_redirects", [...flat.map(s => `/section/${s.id}/ ${href.section(s)} 301`),
  ...state.tweets.filter(t => t.aka).map(t => `${href.tweet(t.aka)} ${href.tweet(t.id)} 301`),   // a repost first published under its Telegram number, matched later to its tweet
  ...Object.entries(moved).filter(([a, b]) => !seriesById[a] && seriesById[b]).map(([a, b]) => `${href.series(a)} ${href.series(b)} 301`), ...copies].join("\n") + "\n");

console.log(`built ${routes.length + 1} pages (${indexable.length} in sitemap) in ${Date.now() - t0} ms -> dist/` + (bad ? `  [${bad} FAILED]` : ""));
process.exit(bad ? 1 : 0);
