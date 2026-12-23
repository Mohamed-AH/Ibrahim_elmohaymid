/* Who is using the review page. Two ways in, chosen by the Worker's settings:

   1. Cloudflare Access (preferred): ACCESS_TEAM ("<team>.cloudflareaccess.com") and ACCESS_AUD (the application's audience tag).
      Access sends a code to the person's email and keeps them signed in for the session length set in Access. The Worker still
      checks Access's signed token itself (Cf-Access-Jwt-Assertion), so the page cannot be reached around Access.
      ADMIN_EMAILS (comma-separated): who gets the owner's view (every choice, «نشر»); everyone else Access lets in only reviews.
   2. Passwords (fallback, when Access is not set up): REVIEW_PASSWORD (the Sheikh: review only) and ADMIN_PASSWORD (the owner),
      plus SESSION_SECRET (any long random text). One login keeps the phone signed in for 90 days; changing a password signs that
      role out everywhere. 10 wrong passwords from one address in 15 minutes lock it out for 15 minutes.

   -> { who: "web:<email>" | "web:admin" | "web:sheikh", admin: bool } or null */

const enc = new TextEncoder();
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
/* compare two strings without leaking where they differ */
async function same(a, b) { const k = "cmp"; return (await hmac(k, String(a))) === (await hmac(k, String(b))) && String(a).length === String(b).length; }

export const mode = env => (env.ACCESS_TEAM && env.ACCESS_AUD ? "access" : env.SESSION_SECRET && (env.REVIEW_PASSWORD || env.ADMIN_PASSWORD) ? "password" : "");
const emails = env => new Set(String(env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean));

/* ---------- Cloudflare Access ---------- */
let certs = { at: 0, keys: [] };
async function accessKeys(env, fetcher) {
  if (Date.now() - certs.at < 3600e3 && certs.keys.length) return certs.keys;
  const r = await fetcher(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error("Access certs " + r.status);
  certs = { at: Date.now(), keys: (await r.json()).keys || [] };
  return certs.keys;
}
export async function verifyAccess(token, env, fetcher = fetch, nowSec = Date.now() / 1000) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  let head, body;
  try { head = JSON.parse(new TextDecoder().decode(unb64url(parts[0]))); body = JSON.parse(new TextDecoder().decode(unb64url(parts[1]))); } catch { return null; }
  if (head.alg !== "RS256") return null;
  const jwk = (await accessKeys(env, fetcher)).find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
  if (!ok || !aud.includes(env.ACCESS_AUD) || !(body.exp > nowSec) || body.iss !== `https://${env.ACCESS_TEAM}` || typeof body.email !== "string") return null;
  return body;
}

/* ---------- passwords ---------- */
export const COOKIE = "rv";
const DAYS = 90;
const keyFor = (env, role) => env.SESSION_SECRET + "\u0000" + (role === "admin" ? env.ADMIN_PASSWORD : env.REVIEW_PASSWORD);
export async function sessionCookie(env, role, nowMs = Date.now()) {
  const exp = Math.floor(nowMs / 1000) + DAYS * 86400, v = `${role}.${exp}`;
  return `${COOKIE}=${v}.${await hmac(keyFor(env, role), v)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
async function fromCookie(req, env, nowMs = Date.now()) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(admin|sheikh)\\.(\\d+)\\.([\\w-]+)`).exec(req.headers.get("cookie") || "");
  if (!m) return null;
  const [, role, exp, sig] = m;
  if (role === "admin" ? !env.ADMIN_PASSWORD : !env.REVIEW_PASSWORD) return null;
  if (+exp < nowMs / 1000 || !(await same(sig, await hmac(keyFor(env, role), `${role}.${exp}`)))) return null;
  return { who: "web:" + role, admin: role === "admin" };
}
/* the password typed on the login page -> "admin" | "sheikh" | "" */
export async function roleFor(password, env) {
  const p = String(password || "");
  if (!p) return "";
  if (env.ADMIN_PASSWORD && await same(p, env.ADMIN_PASSWORD)) return "admin";
  if (env.REVIEW_PASSWORD && await same(p, env.REVIEW_PASSWORD)) return "sheikh";
  return "";
}

export async function whoIs(req, env, fetcher = fetch) {
  const m = mode(env);
  if (m === "access") {
    const t = req.headers.get("cf-access-jwt-assertion") || (/(?:^|;\s*)CF_Authorization=([\w.-]+)/.exec(req.headers.get("cookie") || "") || [])[1];
    const p = await verifyAccess(t, env, fetcher).catch(() => null);
    if (!p) return null;
    const email = p.email.toLowerCase();
    return { who: "web:" + email, admin: emails(env).has(email) };
  }
  if (m === "password") return fromCookie(req, env);
  return null;
}
