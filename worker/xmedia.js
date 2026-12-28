/* The Sheikh's X media and the tweets search, both answered by the Worker.

   GET /x/<path>  ->  R2 object archive/x/<path> in the PRIVATE archive bucket (binding XMEDIA, almuhaymid-x-archive;
   tools/archive_tweet_media.py made the originals, tools/web_tweet_media.py the light copies under web/). Only files of tweets that
   are on the site are served: scripts/build.mjs writes their paths to /data/xallow.json, so a tweet the Sheikh hides stops having
   its pictures and videos served at the next build, with no step on anyone's computer. Videos answer Range requests (206), so a
   phone can start and seek without downloading the whole file. Pictures are kept in Cloudflare's cache at the edge.

   GET /api/tws?q=<words>&n=<1..10>  ->  { n: how many tweets match, topics, tweets: the best n (default 5) }, for the library
   search page (app.js wireSearch), so a phone downloads a few KB instead of the whole tweets file. Same words as the tweets
   search (twTerms: prefixes stemmed, every word must be there), over the published tweets only (/data/tws.txt, written by the build). */
import { twTerms } from "../site/js/core.js";

export const X_PREFIX = "archive/x/";
const PATH = /^\/x\/((?:media|web)\/\d{1,25}\/[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp|gif|mp4))$/;
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4" };
const TTL = 5 * 60e3;   // how long one Worker keeps the list of allowed files / the search data before reading them again

const asset = (env, p) => env.ASSETS.fetch(new Request("https://site.invalid" + p));
let allow = null, allowAt = 0;
async function allowed(env, now = Date.now()) {
  if (!allow || now - allowAt > TTL) {
    const r = await asset(env, "/data/xallow.json");
    const list = r.ok ? await r.json().catch(() => []) : [];
    allow = new Set(Array.isArray(list) ? list : []); allowAt = now;
  }
  return allow;
}
export const _reset = () => { allow = null; tws = null; };

const plain = (status, text = "") => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function xmedia(req, env, ctx) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  const url = new URL(req.url), m = PATH.exec(url.pathname);
  if (!m) return plain(404, "not found");
  if (!env.XMEDIA) return plain(503, "media bucket not bound");
  if (!(await allowed(env)).has(m[1])) return plain(404, "not found");
  const key = (env.X_PREFIX || X_PREFIX) + m[1], video = m[2] === "mp4";
  const range = req.headers.get("range");
  const cache = !video && !range && req.method === "GET" && typeof caches !== "undefined" ? caches.default : null;
  const ck = cache && new Request(url.origin + url.pathname);
  if (cache) { const hit = await cache.match(ck); if (hit) return hit; }

  const h = new Headers({ "content-type": TYPES[m[2]], "cache-control": "public, max-age=604800", "accept-ranges": "bytes", "x-content-type-options": "nosniff" });
  if (req.method === "HEAD") {
    const o = await env.XMEDIA.head(key);
    if (!o) return plain(404, "not found");
    h.set("content-length", String(o.size)); if (o.httpEtag) h.set("etag", o.httpEtag);
    return new Response(null, { headers: h });
  }
  let obj;
  try { obj = await env.XMEDIA.get(key, { range: req.headers, onlyIf: req.headers }); }
  catch (e) { if (range) return new Response(null, { status: 416 }); throw e; }   // a range the file cannot answer
  if (!obj) return plain(404, "not found");
  if (obj.httpEtag) h.set("etag", obj.httpEtag);
  if (!("body" in obj) || !obj.body) return new Response(null, { status: range ? 412 : 304, headers: h });   // If-None-Match / If-Match
  let status = 200;
  if (range && obj.range) {
    const r = obj.range, start = "suffix" in r && r.suffix != null ? Math.max(0, obj.size - r.suffix) : (r.offset || 0);
    const len = r.length != null ? r.length : obj.size - start;
    if (start >= obj.size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${obj.size}` } });
    h.set("content-range", `bytes ${start}-${start + len - 1}/${obj.size}`); h.set("content-length", String(len)); status = 206;
  } else h.set("content-length", String(obj.size));
  const res = new Response(obj.body, { status, headers: h });
  if (cache && status === 200) { const put = cache.put(ck, res.clone()); if (ctx && ctx.waitUntil) ctx.waitUntil(put); else put.catch(() => {}); }
  return res;
}

/* ---- the tweets search ---- */
let tws = null, twsAt = 0;
/* /data/tws.txt: first line "#" + {"topics": [...]}, then one tweet per line: id \t normalised text \t the tweet's JSON (as in tw.<hash>.json) */
async function data(env, now = Date.now()) {
  if (!tws || now - twsAt > TTL) {
    const r = await asset(env, "/data/tws.txt"), text = r.ok ? await r.text() : "";
    const lines = text.split("\n"), rows = [];
    let topics = [];
    for (const l of lines) {
      if (l.startsWith("#")) { try { topics = JSON.parse(l.slice(1)).topics || []; } catch (e) {} continue; }
      const a = l.indexOf("\t"), b = l.indexOf("\t", a + 1);
      if (a > 0 && b > a) rows.push({ id: l.slice(0, a), nt: l.slice(a + 1, b), at: b + 1, line: l });
    }
    tws = { topics, rows }; twsAt = now;
  }
  return tws;
}
const count = (s, w) => { let n = 0, i = -1; while (n < 3 && (i = s.indexOf(w, i + 1)) >= 0) n++; return n; };
export function rank(rows, terms) {
  const hits = [];
  for (const r of rows) {
    if (!terms.every(w => r.nt.includes(w))) continue;
    let s = 0; for (const w of terms) { s += count(r.nt, w); if (r.nt.slice(0, 100).includes(w)) s += 1; }
    hits.push({ r, s, feat: r.line.includes('"feat":true') });
  }
  const newer = (a, b) => b.r.id.length - a.r.id.length || (b.r.id > a.r.id ? 1 : b.r.id < a.r.id ? -1 : 0);
  return hits.sort((a, b) => (b.s + (b.feat ? 2 : 0)) - (a.s + (a.feat ? 2 : 0)) || newer(a, b));
}

export async function tweetSearch(req, env, ctx) {
  if (req.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
  const url = new URL(req.url), terms = twTerms(String(url.searchParams.get("q") || "").slice(0, 80));
  const n = Math.min(10, Math.max(1, parseInt(url.searchParams.get("n"), 10) || 5));
  const json = (o, cc = "public, max-age=600") => new Response(JSON.stringify(o), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": cc, "x-content-type-options": "nosniff" } });
  if (!terms.length) return json({ n: 0, topics: [], tweets: [] });
  const cache = typeof caches !== "undefined" ? caches.default : null, ck = cache && new Request(`${url.origin}/api/tws?t=${encodeURIComponent(terms.join(" "))}&n=${n}`);
  if (cache) { const hit = await cache.match(ck); if (hit) return hit; }
  const d = await data(env), hits = rank(d.rows, terms);
  const tweets = hits.slice(0, n).map(h => { try { return JSON.parse(h.r.line.slice(h.r.at)); } catch (e) { return null; } }).filter(Boolean);
  const res = json({ n: hits.length, topics: d.topics, tweets });
  if (cache) { const put = cache.put(ck, res.clone()); if (ctx && ctx.waitUntil) ctx.waitUntil(put); else put.catch(() => {}); }
  return res;
}
