#!/usr/bin/env node
/* Pre-renders the site: site/ (+ data) -> dist/ with one real HTML file per page, sitemap.xml, robots.txt, _redirects, 404.html.
   No dependencies. Run:  node scripts/build.mjs   (wrangler.jsonc runs it automatically on every deploy). */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { init, setAnnouncements, setTweets, applyMedia, mergeLibraries, state, SITE, OFFICIAL_NAME, SHORT_NAME, byId, seriesById, SECTIONS, secById, isFlat, href, SCHEDULE, hasDocs, CONTACT, tweetYears, todayRiyadh, norm, twSubjects, X_PATH } from "../site/js/core.js";
import { resolve, notFoundPage, chromeTop, chromeBottom, footer, headHtml, twHomeDay, seriesTweets } from "../site/js/views.js";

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
setAnnouncements(readJSON("data/announcements.json", true));   // posters whose end date has passed are left out
/* The Sheikh's X tweets that he approved, as on the sheikhmaher site: tweets/collected/<year>.json (tools/tweets_merge.py) and
   tweets/topics.json are in the repo; the review Worker's «تحديث الموقع» (review/README.md) commits tweets/approved.json (the ids he
   kept), tweets/edits.json (reworded) and tweets/topic_edits.json. Only approved tweets are published. Pictures and videos show from
   the archive of his X media once tools/web_tweet_media.py has written tweets/xmedia.json (served at /x/ by worker/xmedia.js);
   until then the tweet links to them on X.
   TWEETS_DIR=<folder>: tests (a folder laid out like tweets/). */
{
  const TD = process.env.TWEETS_DIR ? path.resolve(process.env.TWEETS_DIR) : path.join(ROOT, "tweets");
  const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(TD, f), "utf8")); } catch { return d; } };
  /* Two ways, set by the owner in the review page («النشر», written to tweets/settings.json): "approve" (default) publishes only the
     tweets he kept (approved.json); "hide" publishes every tweet offered for review (featured and archive in scores.json) except
     those he left out (hidden.json). Wording and topic changes apply either way. */
  const mode = rd("settings.json", {}).mode === "hide" ? "hide" : "approve", hidden = new Set(rd("hidden.json", []));
  const scored = rd("scores.json", {}), offered = id => scored[id] && (scored[id][0] === "featured" || scored[id][0] === "archive");
  const approved = mode === "hide" ? new Set(Object.keys(scored).filter(id => offered(id) && !hidden.has(id))) : new Set(rd("approved.json", [])), edits = rd("edits.json", {}), tedits = rd("topic_edits.json", {}), tp = rd("topics.json", { topics: [], tags: {} }), sc = rd("scores.json", {});
  const ours = u => MEDIA && typeof u === "string" && Object.prototype.hasOwnProperty.call(MEDIA, u) && /^https:\/\//.test(MEDIA[u].url || "") ? MEDIA[u].url : "";
  /* our copies from the archive of his X media (tools/web_tweet_media.py -> tweets/xmedia.json; the Worker serves them at /x/ from the
     private bucket, worker/xmedia.js): 640 px and 1200 px pictures, the archived video and, when that one is heavy, a light copy */
  const XM = rd("xmedia.json", {}).m || {}, xp = p => typeof p === "string" && X_PATH.test("/x/" + p) ? "/x/" + p : "";
  const fromX = m => { const x = Object.prototype.hasOwnProperty.call(XM, m.url) ? XM[m.url] : null; if (!x || !xp(x.l)) return null;
    const dims = { w: x.w, h: x.h }, sm = xp(x.s) || xp(x.l);
    if (m.type !== "video") return { type: "photo", src: xp(x.l), sm, ...dims };
    if (!xp(x.v)) return null;
    const light = xp(x.lt);
    return { type: "video", poster: xp(x.l), sm, src: light || xp(x.v), ...(light ? { hi: xp(x.v), hb: x.vb, mb: x.lb } : { mb: x.vb }), dur: m.dur || x.d, ...dims };
  };
  const rows = [], subjects = (rd("subjects.json", {}).subjects || []).filter(x => x && Array.isArray(x.w) && x.w.length);   // subject pages (core.js twSubjects)
  /* «فائدة اليوم» is drawn from tweets that teach: chosen, long enough, citing the Quran, a hadith or a scholar, and not about
     refutations, rulers, lessons or the Africa trips (as sheikhmaher's tools/tweets_publish.py) */
  const CITES = /قال تعالي|قوله تعالي|قال رسول الله|قال النبي|رواه|اخرجه|متفق عليه|قال ابن|قال شيخ الاسلام|قال الامام|ابن القيم|ابن تيميه|ابن باز|ابن عثيمين|الالباني|﴿/;
  const NOT_DAILY = new Set(["manhaj", "rulers", "lessons", "dawah"]);
  if (approved.size) for (const f of fs.readdirSync(path.join(TD, "collected")).filter(f => /^\d{4}\.json$/.test(f))) for (const t of rd("collected/" + f, [])) {
    if (!approved.has(t.id)) continue;
    const text = typeof edits[t.id] === "string" ? edits[t.id] : t.text, topics = tedits[t.id] || tp.tags[t.id] || [], feat = (sc[t.id] || [])[0] === "featured";
    rows.push({ id: t.id, at: t.date, text, topics, feat, quote: t.quote, subj: twSubjects(text, subjects),
      daily: feat && text.length > 80 && CITES.test(norm(text)) && topics.length > 0 && !topics.some(k => NOT_DAILY.has(k)),
      media: (t.media || []).map(m => fromX(m) || (m.type === "video" ? (ours(m.url) && ours(m.video) ? { type: "video", poster: ours(m.url), src: ours(m.video), dur: m.dur } : { type: "video", x: true })
        : ours(m.url) ? { type: "photo", src: ours(m.url) } : { type: "photo", x: true })) });
  }
  const hosts = [...new Set(Object.values(MEDIA || {}).map(m => { try { return new URL(m.url).origin; } catch { return ""; } }).filter(o => o.startsWith("https://")))];
  setTweets({ tweets: rows, topics: tp.topics, subjects, subjectMin: rd("subjects.json", {}).min }, new RegExp("^(" + (hosts.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "(?!)") + ")/"));
  state.twHosts = hosts;
  /* the files the Worker may serve from the private bucket: those of the tweets published now (a hidden tweet's are left out) */
  state.xAllow = [...new Set(state.tweets.flatMap(t => t.media.flatMap(m => [m.src, m.sm, m.poster, m.hi]).filter(u => u && u.startsWith("/x/")).map(u => u.slice(3))))].sort();
  if (approved.size) console.log(`${state.tweets.length} ${mode === "hide" ? "tweets published (all but the hidden)" : "approved tweets published"} (${state.tweets.reduce((n, t) => n + t.media.filter(m => m.x).length, 0)} pictures or videos still link to X: tools/web_tweet_media.py; ${state.xAllow.length} files served from the archive)`);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: s => !/[\\/]shell\.html$/.test(s) && !/[\\/]data[\\/]media\.json$/.test(s) && !/[\\/]data[\\/](makkah|books|articles|tweets)\.json$/.test(s) });   // the manifest stays out of dist: the merged library below carries the mirrored links

const shell = fs.readFileSync(path.join(SRC, "shell.html"), "utf8");
const fill = (tpl, map) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => map[k]);   // single pass: page content is never re-scanned for placeholders
/* The 24-hour channel card («بث متواصل ٢٤ ساعة», صوتي | مدغشقر): served under /rebroadcast/ on this domain by the rebroadcast
   Worker (not this repo), drawn into the home page's #dj-live slot. Only the home page loads it. */
const LIVE_TAG = '<script src="/rebroadcast/mini.js" defer></script>';
const render = p => fill(shell, { HEAD: headHtml(p), TOP: chromeTop(p.nav), MAIN: p.html, FOOT: footer(), BOTTOM: chromeBottom(p.nav), ROUTE: p.path,
  TAIL: (p.path === "/" ? LIVE_TAG : "") + BEACON });
/* Cloudflare Web Analytics (visits, countries, devices): CF_BEACON_TOKEN=<token from Cloudflare → Analytics → Web Analytics> */
const BEACON = /^[0-9a-f]{32}$/.test(process.env.CF_BEACON_TOKEN || "") ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${process.env.CF_BEACON_TOKEN}"}'></script>` : "";
const write = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
write("data/library.json", JSON.stringify(applyMedia(LIB, MEDIA)));
/* the tweets the browser loads for search, filters and «عرض المزيد» (js/tweets.js): the published cards, under a content-hashed name */
write("data/xallow.json", JSON.stringify(state.xAllow || []));
if (state.tweets.length) {
  const tw = JSON.stringify({ hosts: state.twHosts, topics: state.tweetTopics, subjects: state.tweetSubjects, tweets: state.tweets.map(({ id, at, text, topics, subj, feat, daily, quote, media }) => ({ id, at, text, topics, ...(subj.length ? { subj } : {}), ...(feat ? { feat } : {}), ...(daily ? { daily } : {}), ...(quote ? { quote } : {}), ...(media.length ? { media } : {}) })) });
  state.twSrc = `/data/tw.${crypto.createHash("sha256").update(tw).digest("hex").slice(0, 10)}.json`;
  write(state.twSrc.slice(1), tw);
  /* the library search page asks the Worker for the best tweets (worker/xmedia.js /api/tws): one line per tweet, its words
     normalised as the search compares them, then the card's data; and the files of these tweets that /x/ may serve */
  const card = ({ id, at, text, topics, subj, feat, daily, quote, media }) => ({ id, at, text, topics, ...(subj.length ? { subj } : {}), ...(feat ? { feat } : {}), ...(daily ? { daily } : {}), ...(quote ? { quote } : {}), ...(media.length ? { media } : {}) });
  write("data/tws.txt", "#" + JSON.stringify({ topics: state.tweetTopics }) + "\n" + state.tweets.map(t => `${t.id}\t${norm(t.text).replace(/[\t\r\n]+/g, " ")}\t${JSON.stringify(card(t))}`).join("\n") + "\n");
  state.buildDay = todayRiyadh();
  /* the home page's «من تغريدات الشيخ» for the next 45 days (app.js shows the day's when the page was built on an earlier day) */
  const days = {}; for (let i = 0; i < 45; i++) { const d = new Date(Date.parse(state.buildDay + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10); days[d] = twHomeDay(d); }
  const dj = JSON.stringify({ days });
  state.twDays = `/data/twdays.${crypto.createHash("sha256").update(dj).digest("hex").slice(0, 10)}.json`;
  write(state.twDays.slice(1), dj);
  /* a series page's «من تغريدات الشيخ في هذا الباب» (views.js seriesTweets), for the browser when it draws the page itself */
  const sj = JSON.stringify(Object.fromEntries(DB.series.map(x => [x.id, seriesTweets(x.id)]).filter(x => x[1])));
  if (sj !== "{}") { state.twSer = `/data/twser.${crypto.createHash("sha256").update(sj).digest("hex").slice(0, 10)}.json`; write(state.twSer.slice(1), sj); }
  /* link-preview pictures of the tweets pages (tools/make_tweet_cards.py): og/tweets.png, og/tweets-<topic>.png */
  state.twOg = {};
  for (const k of ["home", ...state.tweetTopics.map(x => x.key)]) { const f = `og/tweets${k === "home" ? "" : "-" + k}.png`; if (fs.existsSync(path.join(SRC, f))) state.twOg[k] = "/" + f; }
}
/* anonymous counts (worker/stats.js, the review page's «الإحصاءات»): the pages send them to /e on this site. STATS=0 turns it off. */
state.statsUrl = process.env.STATS === "0" ? "" : "/e";
if (state.articles.length) write("data/articles.json", JSON.stringify({ articles: state.articles }));   // the browser loads it only when the footer links /articles/   // the one library file browsers load: all sources merged, mirrored links applied
{ /* CSP: allow audio only from the hosts our own copies live on (MEDIA_BASE of tools/fetch_audio.py) */
  const hosts = [...new Set(Object.values(MEDIA || {}).map(m => { try { const u = new URL(m.url); return u.protocol === "https:" ? u.origin : ""; } catch { return ""; } }).filter(Boolean))].sort();
  const hf = path.join(OUT, "_headers");
  const add = (dir, extra) => t => t.replace(new RegExp(dir + " ([^;]*)"), (_, cur) => dir + " " + [...new Set([...cur.trim().split(/\s+/), ...extra])].join(" "));
  fs.writeFileSync(hf, [add("media-src", hosts), add("img-src", state.tweets.length ? hosts : [])].reduce((t, f) => f(t), fs.readFileSync(hf, "utf8")));   // keeps the hosts _headers already lists (the 24-hour channel); pictures of the tweets come from our media host
}

/* routes */
const routes = ["/", "/library/", "/search/"];
if (DB.books.length) routes.push("/books/");
if (state.articles.length) { routes.push(href.articles()); for (const a of state.articles) routes.push(href.article(a.id)); }
if (state.tweets.length) { routes.push(href.tweets()); for (const y of tweetYears()) routes.push(href.tweetYear(y)); for (const k of state.tweetTopics) routes.push(href.tweetTopic(k.key)); for (const k of state.tweetSubjects) routes.push(href.tweetTopic(k.key)); for (const t of state.tweets) routes.push(href.tweet(t.id)); }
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
  if (!p.noindex) indexable.push({ r, lastmod: p.lastmod, images: p.images || [] });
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
/* sitemap.xml lists two: the tweets (sitemap-tweets.xml, with each tweet's date and its pictures) and the rest (sitemap-pages.xml) */
const xe = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const urlset = list => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${list.map(x => `  <url><loc>${xe(SITE + x.r)}</loc>${x.lastmod ? `<lastmod>${x.lastmod}</lastmod>` : ""}${x.images.map(i => `<image:image><image:loc>${xe(i)}</image:loc></image:image>`).join("")}</url>`).join("\n")}\n</urlset>\n`;
const isTw = x => /^\/tweets?\//.test(x.r), stamp = new Date().toISOString().slice(0, 10);
write("sitemap-pages.xml", urlset(indexable.filter(x => !isTw(x))));
const maps = ["sitemap-pages.xml"];
if (indexable.some(isTw)) { write("sitemap-tweets.xml", urlset(indexable.filter(isTw))); maps.push("sitemap-tweets.xml"); }
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.map(m => `  <sitemap><loc>${SITE}/${m}</loc><lastmod>${stamp}</lastmod></sitemap>`).join("\n")}\n</sitemapindex>\n`);
// Preview stage (until the Sheikh approves the site and it has its own domain): ask search engines to stay away. PUBLIC=1 opens it.
write("robots.txt", process.env.PUBLIC ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n");
const flat = SECTIONS.filter(s => s.id !== "books" && isFlat(s.id) && DB.series.some(x => x.sec === s.id));
const moved = { misc: "lectures",   // series merged into another (old links keep working)
  "durar-bahiyya": "af-durar-bahiyya", "qawaid-4": "af-qawaid-4" };   // books taught in Africa, moved to «دروس أفريقيا» (2026-12-20)
/* a lesson hidden as a copy of another ("same_as" in data/telegram_overrides.json) sends its old link to the one kept */
const copies = Object.entries((() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/telegram_overrides.json"), "utf8")); } catch { return {}; } })())
  .filter(([a, o]) => o && o.publish === false && typeof o.same_as === "string" && !byId[a] && byId[o.same_as]).map(([a, o]) => `${href.lesson(a)} ${href.lesson(o.same_as)} 301`);
write("_redirects", [...flat.map(s => `/section/${s.id}/ ${href.section(s)} 301`),
  ...Object.entries(moved).filter(([a, b]) => !seriesById[a] && seriesById[b]).map(([a, b]) => `${href.series(a)} ${href.series(b)} 301`), ...copies].join("\n") + "\n");

console.log(`built ${routes.length + 1} pages (${indexable.length} in sitemap) in ${Date.now() - t0} ms -> dist/` + (bad ? `  [${bad} FAILED]` : ""));
process.exit(bad ? 1 : 0);
