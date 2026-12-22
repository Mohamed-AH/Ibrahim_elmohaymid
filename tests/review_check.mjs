// The tweet review system (review/) against an in-memory SQLite stand-in for D1 and fake Telegram / GitHub / Access servers:
// import, the queue, keep / hide / undo, the bot's buttons, both logins, publishing only kept posts.
//   Usage: node tests/review_check.mjs        (run with the export too: REVIEW_EXPORT=/path/own_posts.json node tests/review_check.mjs)
import fs from "node:fs";
import { d1 } from "./d1_shim.mjs";
import { toPost, upsertSql, cleanText, mediaOf, isoDate, smallPic, publicPost } from "../review/posts.js";
import { store } from "../review/db.js";
import { handleUpdate, webhookSecret, cardText } from "../review/bot.js";
import { handle, commitTweets } from "../review/worker.js";
import { verifyAccess } from "../review/auth.js";
import { SCRIPT_SOURCE } from "../review/page.js";

let ok = 0, bad = 0; const t = (n, c, info = "") => c ? ok++ : (bad++, console.log("  FAIL:", n, info));
const SCHEMA = new URL("../review/schema.sql", import.meta.url).pathname;

/* ---------- export rows -> posts ---------- */
const row = (id, extra = {}) => ({ id, createdAt: "Fri Apr 27 20:33:24 +0000 2012", fullText: "نص", likeCount: 3, isRetweet: false, isReply: false, ...extra });
t("X date format", isoDate("Fri Apr 27 20:33:24 +0000 2012") === "2012-04-27T20:33:24Z" && isoDate("2016-06-24T12:06:22.000Z") === "2016-06-24T12:06:22Z" && isoDate("x") === "");
t("t.co links expanded, picture link removed, entities decoded", cleanText({ fullText: "قال &amp; https://t.co/a صورة https://t.co/p", entities: { urls: [{ url: "https://t.co/a", expanded_url: "https://example.org/x" }] }, extendedEntities: { media: [{ url: "https://t.co/p" }] } }) === "قال & https://example.org/x صورة");
t("direction overrides stripped", cleanText({ fullText: "a\u202eb" }) === "ab");
t("reposts and replies left out", toPost(row("12345", { fullText: "RT @x: hi" })) === null && toPost(row("12346", { isRetweet: true })) === null && toPost(row("12347", { isReply: true })) === null);
t("bad id left out", toPost(row("abc")) === null);
const vid = toPost(row("22222", { fullText: "مقطع https://t.co/v", extendedEntities: { media: [{ type: "video", url: "https://t.co/v", media_url_https: "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg", original_info: { width: 640, height: 360 } }] },
  videos: [{ durationMillis: 140025, variants: [{ bitrate: 2176000, contentType: "video/mp4", url: "https://video.twimg.com/a/1280.mp4" }, { bitrate: 256000, contentType: "video/mp4", url: "https://video.twimg.com/a/320.mp4" }, { bitrate: 832000, contentType: "video/mp4", url: "https://video.twimg.com/a/640.mp4" }, { contentType: "application/x-mpegURL", url: "https://video.twimg.com/a/pl.m3u8" }] }] }));
t("video: site file ≤ 1.1 Mbit/s, smallest for slow connections, length", vid.kind === "video" && vid.media[0].src.endsWith("640.mp4") && vid.media[0].low.endsWith("320.mp4") && vid.media[0].dur === 140 && vid.text === "مقطع", JSON.stringify(vid));
const flat = toPost(row("33333", { fullText: "صورة https://t.co/z", media: ["https://pbs.twimg.com/media/C3G.jpg"] }));
t("older rows: flat media list, picture link removed", flat.kind === "photo" && flat.media[0].src === "https://pbs.twimg.com/media/C3G.jpg" && flat.text === "صورة");
t("media only from X's own hosts", mediaOf({ media: ["https://evil.example/x.jpg", "javascript:alert(1)"] }).length === 0);
t("small picture", smallPic("https://pbs.twimg.com/media/C3G.jpg") === "https://pbs.twimg.com/media/C3G.jpg?name=small");
t("Hijri year", toPost(row("44444")).year === 1433);

/* ---------- the database ---------- */
const DB = d1(SCHEMA), db = store(DB);
const posts = [
  { id: "10001", createdAt: "2024-03-01T10:00:00.000Z", fullText: "الأقدم O'Brien" },
  { id: "10002", createdAt: "2025-03-01T10:00:00.000Z", fullText: "الأوسط", media: ["https://pbs.twimg.com/media/A.jpg"] },
  { id: "10003", createdAt: "2026-03-01T10:00:00.000Z", fullText: "الأحدث" },
].map(p => toPost({ ...p, isRetweet: false }));
DB.exec(posts.map(upsertSql).join("\n"));
t("apostrophes survive the SQL", (await db.post("10001")).text === "الأقدم O'Brien");
let c = await db.counts(); t("all new", c.new === 3 && c.total === 3);
let n = await db.next(0, "", 2); t("newest first", n.map(p => p.id).join() === "10003,10002");
t("resume at a post (included)", (await db.next(0, posts[1].created, 1, true))[0].id === "10002");
n = await db.next(0, posts[1].created, 5); t("after the cursor, then round to the top", n.map(p => p.id).join() === "10001,10003,10002", n.map(p => p.id).join());
let r = await db.decide("10003", "kept", "tg:1"); t("keep", r.changed && r.prev === "new" && (await db.post("10003")).status === "kept");
r = await db.decide("10003", "kept", "tg:1"); t("same choice twice changes nothing", !r.changed);
await db.decide("10002", "hidden", "tg:1");
t("counts", JSON.stringify(await db.counts()) === JSON.stringify({ new: 1, kept: 1, hidden: 1, total: 3 }));
let u = await db.undo("tg:1"); t("undo the last choice", u.id === "10002" && u.status === "new");
u = await db.undo("tg:2"); t("nothing to undo for another reviewer", u === null);
DB.exec(upsertSql({ ...posts[0], text: "نص مصحح" }) + upsertSql({ ...posts[2], text: "الأحدث (معدّل)" }));
t("importing again keeps decisions and refreshes text", (await db.post("10003")).status === "kept" && (await db.post("10003")).text === "الأحدث (معدّل)" && (await db.post("10001")).text === "نص مصحح");
t("list by status and words", (await db.list({ status: "kept" })).total === 1 && (await db.list({ q: "مصحح" })).total === 1 && (await db.list({ q: "100%" })).total === 0);
t("years", (await db.years()).length === 3);

/* the real export, when given: every row must load */
if (process.env.REVIEW_EXPORT) {
  const big = d1(SCHEMA), rows = JSON.parse(fs.readFileSync(process.env.REVIEW_EXPORT, "utf8")).map(toPost).filter(Boolean);
  big.exec(rows.map(upsertSql).join("\n"));
  const bc = await store(big).counts();
  t("the whole export loads", bc.total === rows.length && rows.length > 1000, bc.total + " / " + rows.length);
  t("every card fits a Telegram caption", rows.every(p => cardText(p, 9999).length <= 1024));
}

/* ---------- the bot ---------- */
const TOKEN = "123:abc", SHEIKH = 777, STRANGER = 999;
const sent = [];
const tgFetch = async (url, o) => { const m = url.split("/").pop(), p = JSON.parse(o.body); sent.push({ m, p }); return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length } })); };
const env = { DB, REVIEW_BOT_TOKEN: TOKEN, REVIEWERS: `${SHEIKH}, 555` };
const msg = (from, text) => ({ message: { message_id: 1, from: { id: from }, chat: { id: from, type: "private" }, text } });
const press = (from, data, message_id = 50) => ({ callback_query: { id: "q", from: { id: from }, data, message: { message_id, chat: { id: from } } } });
await handleUpdate(msg(SHEIKH, "/start"), env, { fetcher: tgFetch });
t("welcome, then the first unreviewed post", sent[0].m === "sendMessage" && sent[0].p.text.includes("احتفظ") && sent[1].p.chat_id === SHEIKH, JSON.stringify(sent.map(s => s.m)));
const card = sent[sent.length - 1];
t("the newest unreviewed post (with its picture, small)", card.m === "sendPhoto" && card.p.photo === "https://pbs.twimg.com/media/A.jpg?name=small" && card.p.caption.startsWith("الأوسط"));
t("plain text: no parse_mode", sent.every(s => !s.p.parse_mode));
t("two big buttons first", JSON.stringify(card.p.reply_markup.inline_keyboard[0].map(b => b.callback_data)) === '["k:10002","h:10002"]');
sent.length = 0;
await handleUpdate(press(SHEIKH, "k:10002"), env, { fetcher: tgFetch });
t("keep: saved, card marked, next post sent", (await db.post("10002")).status === "kept" && sent.some(s => s.m === "editMessageReplyMarkup" && s.p.reply_markup.inline_keyboard[0][0].callback_data === "r:10002") && sent.some(s => s.m === "sendMessage" && s.p.text.startsWith("نص مصحح")), JSON.stringify(sent.map(s => s.m)));
sent.length = 0;
await handleUpdate(press(SHEIKH, "k:10002"), env, { fetcher: tgFetch });
t("a second tap on the same card sends no extra post", !sent.some(s => s.m === "sendMessage" || s.m === "sendPhoto"));
sent.length = 0;
await handleUpdate(press(SHEIKH, "h:10001"), env, { fetcher: tgFetch });
t("all done message", (await db.post("10001")).status === "hidden" && sent.some(s => s.m === "sendMessage" && s.p.text.includes("انتهت المراجعة")));
sent.length = 0;
await handleUpdate(press(SHEIKH, "u"), env, { fetcher: tgFetch });
t("undo: back to new and shown again", (await db.post("10001")).status === "new" && sent.some(s => s.m === "sendMessage" && s.p.text.startsWith("نص مصحح")));
sent.length = 0;
await handleUpdate(press(SHEIKH, "Y:1446"), env, { fetcher: tgFetch });
t("a year chosen: only its posts", (await db.me("tg:" + SHEIKH)).year === 1446 && sent.some(s => s.m === "sendMessage" && /انتهت تغريدات سنة/.test(s.p.text)), JSON.stringify(sent.map(s => s.p.text || s.p.caption)));
sent.length = 0;
await handleUpdate(press(STRANGER, "k:10001"), env, { fetcher: tgFetch });
t("a stranger cannot press", (await db.post("10001")).status === "new" && sent.some(s => s.m === "answerCallbackQuery" && s.p.show_alert));
sent.length = 0;
await handleUpdate(msg(STRANGER, "/start"), env, { fetcher: tgFetch });
t("a stranger is told their id, and sees no post", sent.length === 1 && sent[0].p.text.includes(String(STRANGER)));
let w = await handle(new Request("https://r/tg", { method: "POST", body: "{}" }), env);
t("webhook without Telegram's secret -> 403", w.status === 403);
w = await handle(new Request("https://r/tg", { method: "POST", body: JSON.stringify(msg(SHEIKH, "التالي")), headers: { "x-telegram-bot-api-secret-token": await webhookSecret(TOKEN) } }), { ...env, TELEGRAM_API: "http://127.0.0.1:9" });
t("webhook with the secret -> 200 (even when Telegram is unreachable)", w.status === 200);

/* ---------- password login ---------- */
const penv = { DB, SESSION_SECRET: "s".repeat(40), REVIEW_PASSWORD: "sheikh-pass", ADMIN_PASSWORD: "owner-pass" };
const login = (p, ip = "1.1.1.1") => handle(new Request("https://r/login", { method: "POST", body: new URLSearchParams({ p }), headers: { "cf-connecting-ip": ip } }), penv);
w = await handle(new Request("https://r/"), penv); t("not signed in -> login page", w.status === 303 && w.headers.get("location") === "/login");
w = await login("wrong"); t("wrong password", w.status === 401);
w = await login("sheikh-pass"); const ck = (w.headers.get("set-cookie") || "").split(";")[0];
t("right password -> 90-day cookie, HttpOnly, SameSite=Strict", w.status === 303 && /Max-Age=7776000/.test(w.headers.get("set-cookie")) && /HttpOnly/.test(w.headers.get("set-cookie")) && /SameSite=Strict/.test(w.headers.get("set-cookie")));
const as = (path, cookie, o = {}) => handle(new Request("https://r" + path, { ...o, headers: { cookie, ...(o.headers || {}) } }), penv);
w = await as("/api/state", ck); const st = await w.json(); t("the Sheikh sees the counts, is not the owner", w.status === 200 && st.counts.total === 3 && st.admin === false);
w = await as("/api/list", ck); t("the Sheikh cannot open the owner's list", w.status === 403);
w = await as("/api/decide", ck, { method: "POST", body: JSON.stringify({ id: "10001", status: "kept" }) }); t("POST without the page's header refused", w.status === 400);
w = await as("/api/decide", ck, { method: "POST", body: JSON.stringify({ id: "10001", status: "kept" }), headers: { "x-review": "1", "content-type": "application/json" } });
t("the page saves a choice", w.status === 200 && (await db.post("10001")).decided_by === "web:sheikh");
w = await as("/api/decide", ck, { method: "POST", body: JSON.stringify({ id: "10001", status: "deleted" }), headers: { "x-review": "1" } }); t("unknown status refused", w.status === 400);
w = await as("/api/state", ck.replace(/.$/, c => c === "A" ? "B" : "A")); t("a changed cookie is refused", w.status === 401);
w = await handle(new Request("https://r/api/state", { headers: { cookie: ck } }), { ...penv, REVIEW_PASSWORD: "new-pass" }); t("changing the password signs the Sheikh out", w.status === 401);
const pg = await as("/", ck), body = await pg.text(), nonce = /script-src 'nonce-([\w]+)'/.exec(pg.headers.get("content-security-policy"))[1];
t("page: CSP nonce on its script, no owner tabs for the Sheikh", body.includes(`<script nonce="${nonce}">`) && !body.includes('data-tab="all"') && !/ style="/.test(body));
t("page is small", Buffer.byteLength(body) < 40000, Buffer.byteLength(body));
let threw = null; try { new Function(SCRIPT_SOURCE); } catch (e) { threw = e; } t("page script parses", !threw, threw && threw.message);
t("page script avoids newer syntax (old phones)", !/\?\.|\?\?|=>/.test(SCRIPT_SOURCE));
const ack = (await login("owner-pass")).headers.get("set-cookie").split(";")[0];
w = await as("/api/list?status=kept", ack); t("the owner's list", w.status === 200 && (await w.json()).total === 3);
for (let i = 0; i < 10; i++) await login("guess" + i, "6.6.6.6");
w = await login("owner-pass", "6.6.6.6"); t("10 wrong passwords lock that address out", w.status === 429);
w = await login("owner-pass", "7.7.7.7"); t("other addresses still log in", w.status === 303);

/* ---------- Cloudflare Access ---------- */
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
const b64u = b => Buffer.from(b).toString("base64url");
const jwt = async payload => { const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1" })), p = b64u(JSON.stringify(payload)); return `${h}.${p}.${b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(h + "." + p)))}`; };
const aenv = { DB, ACCESS_TEAM: "team.cloudflareaccess.com", ACCESS_AUD: "aud1", ADMIN_EMAILS: "owner@example.org" };
const certs = async u => u === "https://team.cloudflareaccess.com/cdn-cgi/access/certs" ? new Response(JSON.stringify({ keys: [jwk] })) : new Response("", { status: 404 });
const good = { aud: ["aud1"], email: "Owner@example.org", exp: Date.now() / 1000 + 3600, iss: "https://team.cloudflareaccess.com" };
t("Access token accepted", (await verifyAccess(await jwt(good), aenv, certs)).email === "Owner@example.org");
t("wrong audience refused", (await verifyAccess(await jwt({ ...good, aud: ["other"] }), aenv, certs)) === null);
t("expired refused", (await verifyAccess(await jwt({ ...good, exp: 1 }), aenv, certs)) === null);
t("unsigned refused", (await verifyAccess((await jwt(good)).replace(/\.[^.]+$/, ".AAAA"), aenv, certs)) === null);
w = await handle(new Request("https://r/api/state", { headers: { "cf-access-jwt-assertion": await jwt(good) } }), aenv, { fetcher: certs });
t("owner by email through Access", w.status === 200 && (await w.json()).admin === true);
w = await handle(new Request("https://r/api/state", { headers: { "cf-access-jwt-assertion": await jwt({ ...good, email: "sheikh@example.org" }) } }), aenv, { fetcher: certs });
t("another Access user only reviews", w.status === 200 && (await w.json()).admin === false);
w = await handle(new Request("https://r/"), aenv, { fetcher: certs }); t("no Access token -> 403", w.status === 403);
w = await handle(new Request("https://r/"), { DB }); t("nothing configured -> 503", w.status === 503);

/* ---------- publishing ---------- */
await db.decide("10001", "hidden", "web:admin");
let gh = { sha: null, puts: [] };
const ghFetch = async (url, o = {}) => {
  if (!url.startsWith("https://api.github.com/repos/Mohamed-AH/ibrahim_elmohaymid/contents/site/data/tweets.json")) return new Response("", { status: 404 });
  if (!o.method || o.method === "GET") return gh.sha ? new Response(JSON.stringify({ sha: gh.sha })) : new Response("", { status: 404 });
  const b = JSON.parse(o.body); gh.puts.push(b);
  const text = Buffer.from(b.content, "base64").toString("utf8"), head = Buffer.from(`blob ${Buffer.byteLength(text)}\0`);
  gh.sha = (await import("node:crypto")).createHash("sha1").update(Buffer.concat([head, Buffer.from(text)])).digest("hex");
  return new Response("{}", { status: 201 });
};
w = await handle(new Request("https://r/api/publish", { method: "POST", body: "{}", headers: { cookie: ack, "x-review": "1" } }), { ...penv, GH_TOKEN: "g" }, { fetcher: ghFetch });
const pub = JSON.parse(Buffer.from(gh.puts[0].content, "base64").toString("utf8"));
t("publish commits only the kept posts, on main", w.status === 200 && gh.puts[0].branch === "main" && pub.tweets.map(x => x.id).join() === "10003,10002", JSON.stringify(pub));
t("hidden and unreviewed text never leaves", !JSON.stringify(pub).includes("نص مصحح") && !("status" in pub.tweets[0]) && !("decided_by" in pub.tweets[0]) && !("likes" in pub.tweets[0]));
w = await handle(new Request("https://r/api/publish", { method: "POST", body: "{}", headers: { cookie: ack, "x-review": "1" } }), { ...penv, GH_TOKEN: "g" }, { fetcher: ghFetch });
t("publishing the same posts again makes no commit", (await w.json()).changed === false && gh.puts.length === 1);
w = await handle(new Request("https://r/api/publish", { method: "POST", body: "{}", headers: { cookie: ck, "x-review": "1" } }), { ...penv, GH_TOKEN: "g" }, { fetcher: ghFetch });
t("the Sheikh's login cannot publish", w.status === 403);
t("public post shape", JSON.stringify(publicPost({ id: "1", created: "2020-01-01T00:00:00Z", text: "x", media: '[{"type":"video","src":"https://video.twimg.com/a.mp4","poster":"https://pbs.twimg.com/b.jpg","low":"https://video.twimg.com/l.mp4","dur":5}]', status: "kept" }))
  === '{"id":"1","at":"2020-01-01T00:00:00Z","text":"x","media":[{"type":"video","src":"https://video.twimg.com/a.mp4","poster":"https://pbs.twimg.com/b.jpg","dur":5,"w":0,"h":0}]}');

console.log(`review: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
