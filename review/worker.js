/* The review Worker (almuhaymid-review, review/wrangler.jsonc): where the Sheikh keeps or hides his old X posts before any of
   them reaches his site. The public site never reads this database; only «نشر» (owner) sends the kept posts to the repository.

     POST /tg            Telegram webhook of the review bot (review/bot.js); checked by Telegram's secret header, not by login
     GET  /              the review page (review/page.js); login first (review/auth.js)
     GET|POST /login     password login (only when Cloudflare Access is not used)   POST /logout
     GET  /api/state     counts and years             GET  /api/next     the next unreviewed posts
     POST /api/decide    keep / hide / back to new    POST /api/undo     undo this reviewer's last choice
     GET  /api/list      (owner) every post, filtered  GET|POST /api/publish  (owner) commit the kept posts
     POST /api/bot       (owner) register the bot's webhook

   Settings (wrangler secret put … -c review/wrangler.jsonc): see review/README.md. */
import { store, STATUSES } from "./db.js";
import { whoIs, mode, roleFor, sessionCookie, clearCookie } from "./auth.js";
import { webhook, register } from "./bot.js";
import { reviewPage, loginPage } from "./page.js";
import { publicPost } from "./posts.js";

export const REPO = "Mohamed-AH/ibrahim_elmohaymid", FILE = "site/data/tweets.json";

const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "strict-transport-security": "max-age=15552000",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()", "x-robots-tag": "noindex, nofollow" };
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { ...SEC, "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
function html(body, nonce, status = 200, extra = {}) {
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src https://pbs.twimg.com https://media.mohaymid.com data:; media-src https://video.twimg.com https://media.mohaymid.com; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
  return new Response(body, { status, headers: { ...SEC, "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": csp, ...extra } });
}
const newNonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[+/=]/g, "");
const year = v => { const y = parseInt(v, 10); return y >= 1400 && y <= 1500 ? y : 0; };
const isoOrEmpty = v => (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(String(v || "")) ? String(v) : "");

/* ---------- login attempts (password mode): 10 wrong in 15 minutes per address -> wait ---------- */
async function tooMany(db, ip, add) {
  const k = "fail:" + ip, now = Date.now(), [n, t] = ((await db.getMeta(k)) || "0,0").split(",").map(Number);
  const fresh = now - t < 15 * 60e3, count = fresh ? n : 0;
  if (add) await db.setMeta(k, `${count + 1},${fresh ? t : now}`);
  return count >= 10;
}

/* ---------- GitHub: write site/data/tweets.json on main (the site redeploys from main) ---------- */
async function gitBlobSha(text) {
  const body = new TextEncoder().encode(text), head = new TextEncoder().encode(`blob ${body.length}\0`), all = new Uint8Array(head.length + body.length);
  all.set(head); all.set(body, head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function commitTweets(env, posts, fetcher = fetch) {
  const h = { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github+json", "user-agent": "almuhaymid-review", "x-github-api-version": "2022-11-28" };
  const url = `https://api.github.com/repos/${REPO}/contents/${FILE}`;
  const text = JSON.stringify({ tweets: posts.map(publicPost) }, null, 1) + "\n";
  const b64 = s => { let bin = ""; const b = new TextEncoder().encode(s); for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(bin); };
  for (let n = 0; n < 3; n++) {
    const cur = await fetcher(url + "?ref=main", { headers: h });
    if (!cur.ok && cur.status !== 404) throw new Error("GitHub " + cur.status);
    const sha = cur.ok ? (await cur.json()).sha : undefined;
    if (sha && sha === await gitBlobSha(text)) return { changed: false };
    const r = await fetcher(url, { method: "PUT", headers: { ...h, "content-type": "application/json" },
      body: JSON.stringify({ message: `Tweets (review): publish ${posts.length} approved posts`, content: b64(text), branch: "main", ...(sha ? { sha } : {}) }) });
    if (r.ok) return { changed: true };
    if (r.status !== 409 && r.status !== 422) throw new Error("GitHub " + r.status);
  }
  throw new Error("GitHub: the file kept changing, try again");
}

export async function handle(req, env, { fetcher = fetch } = {}) {
  const url = new URL(req.url), path = url.pathname;
  if (path === "/tg") return webhook(req, env, { fetcher });
  if (!env.DB) return new Response("review database not configured", { status: 503 });
  const db = store(env.DB), m = mode(env);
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
  if (!path.startsWith("/api/")) return new Response("not found", { status: 404, headers: SEC });
  if (req.method === "POST" && req.headers.get("x-review") !== "1") return json({ error: "bad request" }, 400);   // only the page's own script (no cross-site forms)
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const p = url.searchParams;
  try {
    if (path === "/api/state" && req.method === "GET") return json({ admin: me.admin, counts: await db.counts(year(p.get("year"))), years: await db.years() });
    if (path === "/api/next" && req.method === "GET") {
      const from = isoOrEmpty(p.get("from"));   // from: resume at a post (included); before: the posts after it
      return json({ posts: await db.next(year(p.get("year")), from || isoOrEmpty(p.get("before")), Math.min(20, Math.max(1, parseInt(p.get("n"), 10) || 5)), !!from) });
    }
    if (path === "/api/decide" && req.method === "POST") {
      if (!STATUSES.includes(body.status) || !/^\d{5,25}$/.test(String(body.id))) return json({ error: "bad request" }, 400);
      const r = await db.decide(body.id, body.status, me.who);
      return r ? json({ ok: true, ...r }) : json({ error: "not found" }, 404);
    }
    if (path === "/api/undo" && req.method === "POST") return json({ post: await db.undo(me.who) });
    if (!me.admin) return json({ error: "owner only" }, 403);
    if (path === "/api/list" && req.method === "GET") return json(await db.list({ status: p.get("status") || "", year: year(p.get("year")), q: String(p.get("q") || "").slice(0, 100), offset: parseInt(p.get("offset"), 10) || 0 }));
    if (path === "/api/publish" && req.method === "GET") { const last = await db.getMeta("published"); return json({ kept: (await db.counts(0)).kept, last: last ? JSON.parse(last) : null }); }
    if (path === "/api/publish" && req.method === "POST") {
      if (!env.GH_TOKEN) return json({ error: "GH_TOKEN is not set" }, 503);
      const posts = await db.kept(), r = await commitTweets(env, posts, fetcher);
      if (r.changed) await db.setMeta("published", JSON.stringify({ at: new Date().toISOString(), count: posts.length, by: me.who }));
      return json({ ok: true, changed: r.changed, count: posts.length });
    }
    if (path === "/api/bot" && req.method === "POST") {
      if (!env.REVIEW_BOT_TOKEN) return json({ error: "REVIEW_BOT_TOKEN is not set" }, 503);
      await register(env, url.origin, fetcher);
      return json({ ok: true });
    }
  } catch (e) { console.log("review api: " + e.message); return json({ error: e.message }, 500); }
  return json({ error: "not found" }, 404);
}

export default { fetch: (req, env) => handle(req, env) };
