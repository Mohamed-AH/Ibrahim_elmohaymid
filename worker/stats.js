/* POST /e: the site's anonymous counts (site/js/stats.js), as on the sheikhmaher site. One small batch per page view, sent when the
   page is hidden, from every page of the site. Kept as a count per Riyadh day for each kind and key, in the review database (binding STATS, the same D1 as
   review/wrangler.jsonc), where the review page's «الإحصاءات» tab reads them. No cookies, IP addresses or identifiers; only known
   kinds with keys of a known shape; one visit counts a key at most five times; rows older than 400 days are dropped.
   Without the STATS binding nothing is kept (the site works as before). */
export const LESSON = /^[a-z_]{2,30}-\d{1,6}$/i;
export const KINDS = {
  visit: /^(new|back)$/,
  from: /^(wa|x|tg|link|img|more|copy|google|bing|social|other|direct)$/,
  // the pages of the whole site (site/js/stats.js pageKey): one key per kind of page, and per section, series and tweets page
  page: /^(home|library|search|books|articles|about|schedule|announcements|tazkiyat|contact|lesson|other|tweets|tweet|sec-[a-z]{2,20}|ser-[a-z0-9-]{2,40}|art-[a-z0-9-]{2,60}|tw-[a-z]{2,20}|ty-1[34]\d\d)$/,
  // lessons: started (once per page load), heard to the end, downloaded, the video played; the 24-hour channel opened
  play: LESSON, done: LESSON, dl: LESSON, vplay: LESSON, live: /^open$/,
  open: /^\d{5,25}$/, copy: /^\d{5,25}$/, shared: /^\d{5,25}$/,
  share: /^(wa|x|tg|link|img|more)$/,
  search: /^.{3,60}$/su, search0: /^.{3,60}$/su,     // the tweets search (and what found nothing)
  ssearch: /^.{3,60}$/su, ssearch0: /^.{3,60}$/su,   // the library search: the search page, and the home page's search box that leads to it
                                                     // (since 2026-12-28 it shows tweets too: ssearch0 = no lesson and no tweet)
  stw: /^\d{5,25}$/,       // a tweet opened from the library search's «من تغريدات الشيخ»
  twplay: /^\d{5,25}$/,    // a tweet's video started (views.js tweetMedia, app.js)
};
const SCHEMA = "CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind, key))";
const ready = new WeakMap();
export const ensureStats = DB => { if (!ready.has(DB)) ready.set(DB, DB.prepare(SCHEMA).run().catch(e => { ready.delete(DB); throw e; })); return ready.get(DB); };
export const riyadhDay = (now = Date.now()) => new Date(now + 3 * 3600e3).toISOString().slice(0, 10);

/* the events of one batch -> Map("kind\u0001key" -> count), or null when the batch isn't ours */
export function parse(raw) {
  if (typeof raw !== "string" || raw.length > 6000) return null;
  let ev; try { ev = JSON.parse(raw).e; } catch (e) { return null; }
  if (!Array.isArray(ev)) return null;
  const n = new Map();
  for (const x of ev.slice(0, 40)) {
    if (!Array.isArray(x) || typeof x[0] !== "string" || typeof x[1] !== "string" || !Object.hasOwn(KINDS, x[0])) continue;
    let v = x[1].normalize("NFC").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
    if (/search/.test(x[0])) v = v.toLowerCase();   // lesson ids keep their case
    if (!KINDS[x[0]].test(v)) continue;
    const k = x[0] + "\u0001" + v; n.set(k, Math.min(5, (n.get(k) || 0) + 1));
  }
  return n.size ? n : null;
}

export async function collect(req, env, now = Date.now()) {
  const ok = new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  if (req.method !== "POST" || !env.STATS) return ok;
  const url = new URL(req.url), o = req.headers.get("origin");
  if (o && o !== url.origin) return ok;                                   // only the site's own pages (a beacon sends its Origin)
  const n = parse(await req.text().catch(() => ""));
  if (!n) return ok;
  try {
    await ensureStats(env.STATS);
    const day = riyadhDay(now), up = env.STATS.prepare("INSERT INTO stats (day, kind, key, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(day, kind, key) DO UPDATE SET n = n + ?4");
    await env.STATS.batch([...n].map(([k, c]) => { const [kind, key] = k.split("\u0001"); return up.bind(day, kind, key, c); }));
    if (Math.random() < .01) await env.STATS.prepare("DELETE FROM stats WHERE day < ?").bind(riyadhDay(now - 400 * 86400e3)).run();
  } catch (e) { console.log("stats: " + e.message); }
  return ok;
}
