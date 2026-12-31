/* The review Worker (almuhaymid-review, review/wrangler.jsonc): where the Sheikh keeps or leaves out his X tweets before
   any of them reaches his site, as on the sheikhmaher site. The tweets are read from this repo (review/data.js); the database
   keeps only the choices (review/db.js). «نشر» (owner) commits tweets/approved.json, tweets/edits.json and
   tweets/topic_edits.json to main in one commit, and the site rebuilds with the approved tweets.

     POST /tg            Telegram webhook of the review bot (review/bot.js); checked by Telegram's secret header, not by login
     GET  /              the review page (review/page.js); login first (review/auth.js)
     GET|POST /login     password login (only when Cloudflare Access is not used)   POST /logout
     GET  /api/state     years, counts, topics          GET  /api/next     the next pending tweets (simple view)
     PUT  /api/reviews/:id   keep / leave out / back to pending (the owner also: wording, topics)
     GET  /api/tweets?year=, /api/reviews?year=   (owner) a whole year, for the full list
     GET|POST /api/publish   (owner) commit the choices    POST /api/mode  (owner) the site shows: "approve" the kept tweets only | "hide" all but the left out        POST /api/bot  (owner) register the bot's webhook
     GET  /api/find?q=   a tweet by its link on X or on the site, its id, or words     POST /api/hide-now  {id, year}: «مستبعدة», and off the site at once
     GET  /api/progress  (owner) kept / left out / left, per year and per reviewer, the last 14 days, the latest choices
     GET|POST /api/people, DELETE /api/people/:tg   (owner) the bot's reviewers (plus the REVIEWERS secret) and who asked
     GET  /api/stats?days=7|30|90|365   (owner) the site's anonymous counts («الإحصاءات»; worker/stats.js on the site collects them)
     GET|POST /api/lessons, POST /api/lessons-mode   (owner) «الدروس الجديدة»: the Telegram lessons that wait, and the decisions (review/lessons.js)
     GET  /fonts/naskh.woff2, /fonts/kufi.woff2   the page's two fonts (the site's own, site/fonts/ on main), cached a year
     GET  /x/<path>      (after login) a picture or video of his X posts from the PRIVATE archive bucket (binding XMEDIA), any
                         file listed in tweets/xmedia.json, hidden tweets' too (the site's own /x/ serves the published ones only)

   Settings (npx wrangler secret put … -c review/wrangler.jsonc): see review/README.md. */
import { store, STATUSES, ensureSchema, nextPending } from "./db.js";
import { repo, REPO, hijriSpan, xPath } from "./data.js";
import { serveX, X_FILE } from "../worker/xmedia.js";
import { SECTIONS } from "../site/js/core.js";
import { whoIs, mode, roleFor, sessionCookie, clearCookie } from "./auth.js";
import { webhook, register } from "./bot.js";
import { findTweets, hideNow } from "./find.js";
import { commitChoices } from "./github.js";
import { lessonsState, decideLessons, setLessonsMode, LMODES } from "./lessons.js";
import { LESSONS_SOURCE } from "./lessons_page.js";
export { commitChoices };
import { reviewPage, loginPage, FONTS, FIND_SOURCE } from "./page.js";

const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "strict-transport-security": "max-age=15552000",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()", "x-robots-tag": "noindex, nofollow" };
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { ...SEC, "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
function html(body, nonce, status = 200, extra = {}) {
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' https://pbs.twimg.com https://media.mohaymid.com data:; media-src 'self' https://video.twimg.com https://media.mohaymid.com; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
  return new Response(body, { status, headers: { ...SEC, "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": csp, ...extra } });
}
const newNonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[+/=]/g, "");
const year = v => { const y = parseInt(v, 10); return y >= 2006 && y <= 2100 ? y : 0; };

/* ---------- login attempts (password mode): 10 wrong in 15 minutes per address -> wait ---------- */
async function tooMany(db, ip, add) {
  const k = "fail:" + ip, now = Date.now(), [n, t] = ((await db.getMeta(k)) || "0,0").split(",").map(Number);
  const fresh = now - t < 15 * 60e3, count = fresh ? n : 0;
  if (add) await db.setMeta(k, `${count + 1},${fresh ? t : now}`);
  return count >= 10;
}

/* ---------- GitHub: «نشر» writes the choices to main in one commit (the site rebuilds from main) ---------- */
/* the files «تحديث الموقع» writes. mode "approve": the site shows the kept tweets only; "hide": every tweet offered for review
   except the ones left out (scripts/build.mjs reads tweets/settings.json). Wording and topic changes go with every tweet not left out. */
export const MODES = ["approve", "hide"];
export function choiceFiles(rows, mode = "approve") {
  const ok = rows.filter(r => r.status === "approved").sort((a, b) => a.id.localeCompare(b.id)), out = rows.filter(r => r.status === "skipped").sort((a, b) => a.id.localeCompare(b.id));
  const edits = {}, tedits = {};
  for (const r of rows.filter(r => r.status !== "skipped").sort((a, b) => a.id.localeCompare(b.id))) { if (r.text) edits[r.id] = r.text; if (r.topics) tedits[r.id] = JSON.parse(r.topics); }
  return { count: ok.length, hidden: out.length, edited: Object.keys(edits).length, files: {
    "tweets/settings.json": JSON.stringify({ mode: MODES.includes(mode) ? mode : "approve" }, null, 1) + "\n",
    "tweets/approved.json": JSON.stringify(ok.map(r => r.id), null, 1) + "\n",
    "tweets/hidden.json": JSON.stringify(out.map(r => r.id), null, 1) + "\n",
    "tweets/edits.json": JSON.stringify(edits, null, 1) + "\n",
    "tweets/topic_edits.json": JSON.stringify(tedits, null, 1) + "\n" } };
}

/* the page's fonts: the site's own files, read from the repo once and kept by the edge and the browser (they never change
   under the same name), so the Sheikh's phone fetches about 60 KB once. Open before login: the login page uses them too. */
async function font(name, env, fetcher) {
  const file = Object.hasOwn(FONTS, name) && FONTS[name];
  if (!file) return new Response("not found", { status: 404, headers: SEC });
  const base = env.TWEETS_BASE || `https://raw.githubusercontent.com/${REPO}/${env.BRANCH || "main"}/`;
  const r = await fetcher(base + file, { cf: { cacheTtl: 2592000, cacheEverything: true } }).catch(() => null);
  if (!r || !r.ok) return new Response("font unavailable", { status: 502, headers: { ...SEC, "cache-control": "no-store" } });
  return new Response(r.body, { headers: { ...SEC, "content-type": "font/woff2", "cache-control": "public, max-age=31536000, immutable" } });
}

/* /x/<path> for the review page: only files that tweets/xmedia.json lists (read from main, kept five minutes), so the bucket's
   other keys (the manifest, exported post files) are never served. Private to the browser: the page is behind the login. */
let xallow = null, xallowAt = 0;
export const _resetX = () => { xallow = null; };
async function xfile(req, env, data, path) {
  const m = X_FILE.exec(path);
  if (!m) return new Response("not found", { status: 404, headers: SEC });
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers: { ...SEC, allow: "GET, HEAD" } });
  if (!env.XMEDIA) return new Response("media bucket not bound (review/wrangler.jsonc)", { status: 503, headers: SEC });
  if (!xallow || Date.now() - xallowAt > 5 * 60e3) {
    const set = new Set();
    for (const x of Object.values(await data.xmedia())) for (const k of ["s", "l", "v", "lt"]) { const p = xPath(x && x[k]); if (p) set.add(p.slice(3)); }
    xallow = set; xallowAt = Date.now();
  }
  if (!xallow.has(m[1])) return new Response("not found", { status: 404, headers: SEC });
  return serveX(req, env, null, m[1], m[2], { cc: "private, max-age=604800" });
}

/* «الإحصاءات» (owner): the site's anonymous counts (worker/stats.js writes them to this database) for the last N days: totals,
   visits and shares per day, the top keys of each kind, and the words of the tweets in the top lists (read from tweets/ on main) */
const STATS_SCHEMA = "CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind, key))";
export async function stats(DB, data, d) {
  const days = [7, 30, 90, 365].includes(Number(d)) ? Number(d) : 30;
  const since = new Date(Date.now() + 3 * 3600e3 - (days - 1) * 86400e3).toISOString().slice(0, 10);
  await DB.prepare(STATS_SCHEMA).run();
  const [{ results: rows = [] }, { results: daily = [] }] = await Promise.all([
    DB.prepare("SELECT kind, key, SUM(n) AS n FROM stats WHERE day >= ? GROUP BY kind, key ORDER BY n DESC").bind(since).all(),
    DB.prepare("SELECT day, kind, SUM(n) AS n FROM stats WHERE day >= ? AND kind IN ('visit', 'page', 'play', 'open', 'shared', 'copy') GROUP BY day, kind ORDER BY day").bind(since).all(),
  ]);
  const by = {}; for (const r of rows) (by[r.kind] ||= []).push([r.key, r.n]);
  const top = (k, n = 15) => (by[k] || []).slice(0, n);
  const ids = new Set([...top("open"), ...top("shared"), ...top("copy"), ...top("stw"), ...top("twplay")].map(([id]) => id)), text = {};
  const years = new Set([...ids].map(id => new Date(Number(BigInt(id) >> 22n) + 1288834974657).getUTCFullYear()));   // a tweet id carries its time
  for (const y of years) for (const t of await data.year(y).catch(() => [])) if (ids.has(t.id)) text[t.id] = String(t.text || "").slice(0, 220);
  const topics = (await data.topics().catch(() => ({ topics: [] }))).topics || [];
  /* lessons: the titles of those in the top lists, and the plays added up per series (site/data/library.json on main) */
  const lib = await data.library().catch(() => ({ lessons: [], series: [] }));
  const ser = Object.fromEntries((lib.series || []).map(x => [x.id, x.title])), les = Object.fromEntries((lib.lessons || []).map(l => [l.id, l]));
  const lessons = {};
  for (const [id] of [...top("play", 30), ...top("done", 30), ...top("dl", 30), ...top("vplay", 30)]) { const l = les[id]; if (l) lessons[id] = { t: String(l.title || "").slice(0, 160), s: ser[l.series] || "" }; }
  const bySeries = {}; for (const [id, n] of by.play || []) { const l = les[id]; if (l && ser[l.series]) bySeries[ser[l.series]] = (bySeries[ser[l.series]] || 0) + n; }
  const names = { ...Object.fromEntries(SECTIONS.map(x => ["sec-" + x.id, x.title])), ...Object.fromEntries(Object.entries(ser).map(([k, t]) => ["ser-" + k, t])) };
  return { days, since, daily, total: Object.fromEntries(Object.entries(by).map(([k, l]) => [k, l.reduce((a, [, n]) => a + n, 0)])),
    visit: by.visit || [], from: by.from || [], page: top("page", 60), open: top("open"), shared: top("shared"), copy: top("copy"), share: by.share || [],
    search: top("search", 30), search0: top("search0", 30), ssearch: top("ssearch", 30), ssearch0: top("ssearch0", 30), stw: top("stw"), twplay: top("twplay"),
    play: top("play", 30), done: top("done", 30), dl: top("dl", 30), vplay: top("vplay", 30), series: Object.entries(bySeries).sort((a, b) => b[1] - a[1]).slice(0, 20),
    lessons, names, text, topics: topics.map(x => ({ key: x.key, t: x.t })) };
}

export async function handle(req, env, { fetcher = fetch } = {}) {
  const url = new URL(req.url), path = url.pathname;
  if (env.DB) await ensureSchema(env.DB);
  if (path === "/tg") return webhook(req, env, { fetcher });
  if (path.startsWith("/fonts/")) return font(path.slice(7), env, fetcher);
  if (!env.DB) return new Response("review database not configured", { status: 503 });
  const db = store(env.DB), data = repo(env, fetcher), m = mode(env);
  if (!m) return new Response("login not configured (review/README.md)", { status: 503, headers: SEC });

  if (m === "password" && path === "/login") {
    const nonce = newNonce();
    if (req.method === "GET") return html(loginPage({ nonce }), nonce);
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const ip = req.headers.get("cf-connecting-ip") || "?";
    if (await tooMany(db, ip, false)) return html(loginPage({ nonce, error: "محاولات كثيرة. حاولوا بعد ربع ساعة." }), nonce, 429);
    const role = await roleFor((await req.formData().catch(() => new FormData())).get("p"), env);
    if (!role) { await tooMany(db, ip, true); return html(loginPage({ nonce, error: "كلمة المرور غير صحيحة." }), nonce, 401); }
    return new Response(null, { status: 303, headers: { ...SEC, location: "/", "set-cookie": await sessionCookie(env, role) } });
  }
  if (path === "/logout" && req.method === "POST") return new Response(null, { status: 303, headers: { ...SEC, location: m === "password" ? "/login" : "/cdn-cgi/access/logout", "set-cookie": clearCookie() } });

  const me = await whoIs(req, env, fetcher);
  if (!me) {
    if (path.startsWith("/api/")) return json({ error: "login" }, 401);
    return m === "password" ? new Response(null, { status: 303, headers: { ...SEC, location: "/login" } }) : new Response("forbidden", { status: 403, headers: SEC });
  }
  if (path === "/") { const nonce = newNonce(); return html(reviewPage({ nonce, admin: me.admin, signOut: true }), nonce); }
  if (path.startsWith("/x/")) return xfile(req, env, data, path);
  if (path === "/find.js") return new Response(FIND_SOURCE, { headers: { ...SEC, "content-type": "text/javascript; charset=utf-8", "cache-control": "private, max-age=3600" } });   // «🔎 إخفاء تغريدة», loaded when opened
  if (path === "/lessons.js" && me.admin) return new Response(LESSONS_SOURCE, { headers: { ...SEC, "content-type": "text/javascript; charset=utf-8", "cache-control": "private, max-age=300" } });   // «الدروس الجديدة»
  if (!path.startsWith("/api/")) return new Response("not found", { status: 404, headers: SEC });
  if (req.method !== "GET" && req.headers.get("x-review") !== "1") return json({ error: "bad request" }, 400);   // only the page's own script (no cross-site forms)
  const p = url.searchParams, y = year(p.get("year"));
  try {
    if (path === "/api/state" && req.method === "GET") {
      const [ys, c, tp] = await Promise.all([data.years(), db.counts(), data.topics()]);
      return json({ admin: me.admin, topics: tp.topics, years: ys.map(x => ({ ...x, span: hijriSpan(x.year), approved: (c[x.year] || {}).approved || 0, skipped: (c[x.year] || {}).skipped || 0 })) });
    }
    if (path === "/api/next" && req.method === "GET") {
      const id = v => (/^\d{5,25}$/.test(v || "") ? v : ""), from = id(p.get("from"));   // from: resume at that tweet; after: the ones after it
      return json(await nextPending(data, db, y, from || id(p.get("after")), Math.min(20, Math.max(1, parseInt(p.get("n"), 10) || 5)), !!from));
    }
    const rm = path.match(/^\/api\/reviews\/(\d{5,25})$/);
    if (rm && req.method === "PUT") {
      const b = await req.json().catch(() => ({}));
      if (!STATUSES.includes(b.status) || !year(b.year)) return json({ error: "bad request" }, 400);
      if (!(await data.year(b.year)).some(t => t.id === rm[1])) return json({ error: "not found" }, 404);
      const extra = {};
      if (me.admin && "text" in b) extra.text = typeof b.text === "string" && b.text.trim() ? b.text.trim().slice(0, 5000) : null;
      if (me.admin && "topics" in b) {
        const keys = new Set((await data.topics()).topics.map(t => t.key));
        extra.topics = Array.isArray(b.topics) ? [...new Set(b.topics)].filter(k => keys.has(k)).slice(0, 3) : null;
      }
      return json({ ok: true, ...(await db.decide(rm[1], b.year, b.status, me.who, extra)) });
    }
    if (path === "/api/find" && req.method === "GET") {   // «🔎 إخفاء تغريدة»: a link, an id or words (every logged-in reviewer)
      const q = String(p.get("q") || "").slice(0, 300);
      return json(q.trim() ? await findTweets(data, db, q) : { list: [] });
    }
    if (path === "/api/hide-now" && req.method === "POST") {   // out of the site at once: only this change is committed
      const b = await req.json().catch(() => ({}));
      if (!/^\d{5,25}$/.test(String(b.id || "")) || !year(b.year)) return json({ error: "bad request" }, 400);
      const t = (await data.year(b.year)).find(x => x.id === String(b.id));
      if (!t) return json({ error: "not found" }, 404);
      return json({ ok: true, ...(await hideNow(env, db, t, me.who, commitChoices, fetcher)) });
    }
    if (!me.admin) return json({ error: "owner only" }, 403);
    if (path === "/api/lessons" || path === "/api/lessons-mode") {   // «الدروس الجديدة»
      if (!env.GH_TOKEN) return json({ error: "GH_TOKEN is not set" }, 503);
      if (path === "/api/lessons" && req.method === "GET") return json(await lessonsState(env, fetcher));
      if (req.method !== "POST") return json({ error: "bad request" }, 400);
      const b = await req.json().catch(() => null) || {};
      if (path === "/api/lessons-mode") return LMODES.includes(b.mode) ? json(await setLessonsMode(env, b.mode, commitChoices, fetcher)) : json({ error: "bad request" }, 400);
      try { return json(await decideLessons(env, b.list, commitChoices, fetcher)); } catch (e) { if (e.bad) return json({ error: e.message }, 400); throw e; }
    }
    if (path === "/api/tweets" && req.method === "GET") return y ? json(await data.year(y)) : json({ error: "year" }, 400);
    if (path === "/api/reviews" && req.method === "GET") return y ? json(await db.reviews(y)) : json({ error: "year" }, 400);
    const siteMode = async () => { const m = await db.getMeta("mode"); return MODES.includes(m) ? m : "approve"; };
    if (path === "/api/publish" && req.method === "GET") {
      const [last, mode, rows, ys] = await Promise.all([db.getMeta("published"), siteMode(), db.all(), data.years()]), c = choiceFiles(rows);
      const offered = ys.reduce((a, y) => a + y.count, 0);
      return json({ mode, approved: c.count, hidden: c.hidden, offered, shown: mode === "hide" ? offered - c.hidden : c.count, last: last ? JSON.parse(last) : null });
    }
    if (path === "/api/mode" && req.method === "POST") {   // which tweets the site shows; takes effect at the next «تحديث الموقع»
      const b = await req.json().catch(() => ({}));
      if (!MODES.includes(b.mode)) return json({ error: "bad request" }, 400);
      await db.setMeta("mode", b.mode);
      return json({ ok: true, mode: b.mode });
    }
    if (path === "/api/publish" && req.method === "POST") {
      if (!env.GH_TOKEN) return json({ error: "GH_TOKEN is not set" }, 503);
      const mode = await siteMode(), c = choiceFiles(await db.all(), mode);
      const r = await commitChoices(env, c.files, mode === "hide" ? `Tweets: all shown but ${c.hidden} hidden, ${c.edited} reworded (from the review page)` : `Tweets: ${c.count} approved, ${c.edited} reworded (from the review page)`, fetcher);
      if (r.changed) await db.setMeta("published", JSON.stringify({ at: new Date().toISOString(), count: c.count, hidden: c.hidden, mode, by: me.who }));
      return json({ ok: true, changed: r.changed, count: c.count, hidden: c.hidden, mode });
    }
    if (path === "/api/progress" && req.method === "GET") {
      const since = new Date(Date.now() - 13 * 86400e3).toISOString().slice(0, 10);
      const [ys, c, pr, people] = await Promise.all([data.years(), db.counts(), db.progress(since), db.people()]);
      const names = Object.fromEntries(people.map(x => ["tg:" + x.tg, x.name])), texts = {};
      for (const yr of new Set(pr.recent.map(r => r.year))) for (const t of await data.year(yr).catch(() => [])) texts[t.id] = t.text;
      return json({ since, years: ys.map(x => ({ ...x, span: hijriSpan(x.year), approved: (c[x.year] || {}).approved || 0, skipped: (c[x.year] || {}).skipped || 0 })),
        reviewers: pr.reviewers.map(r => ({ ...r, name: names[r.by] || "" })), days: pr.days,
        recent: pr.recent.map(r => ({ ...r, name: names[r.by] || "", text: (texts[r.id] || "").slice(0, 160) })) });
    }
    if (path === "/api/stats" && req.method === "GET") return json(await stats(env.DB, data, p.get("days")));
    if (path === "/api/people" && req.method === "GET") {
      const fixed = String(env.REVIEWERS || "").split(/[,\s]+/).filter(x => /^\d{3,15}$/.test(x));
      return json({ people: await db.people(), fixed, knocks: await db.knocks() });
    }
    if (path === "/api/people" && req.method === "POST") {
      const b = await req.json().catch(() => ({})), tg = String(b.tg || "").trim(), name = String(b.name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
      if (!/^\d{3,15}$/.test(tg) || !name) return json({ error: "bad request" }, 400);
      await db.addPerson(tg, name, me.who);
      return json({ ok: true });
    }
    const pm = path.match(/^\/api\/people\/(\d{3,15})$/);
    if (pm && req.method === "DELETE") { await db.removePerson(pm[1]); return json({ ok: true }); }
    if (path === "/api/bot" && req.method === "POST") {
      if (!env.REVIEW_BOT_TOKEN) return json({ error: "REVIEW_BOT_TOKEN is not set" }, 503);
      await register(env, url.origin, fetcher);
      return json({ ok: true });
    }
  } catch (e) { console.log("review api: " + e.message); return json({ error: e.message }, 500); }
  return json({ error: "not found" }, 404);
}

export default { fetch: (req, env) => handle(req, env) };
