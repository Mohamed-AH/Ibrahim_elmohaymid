// The tweet review Worker (review/) against an in-memory SQLite stand-in for D1, a fake copy of the repo's tweets/ files and fake
// Telegram / GitHub / Access servers: the queue, keep / leave out / later / undo, the bot's buttons, both logins, the owner's edits,
// and «تحديث الموقع» committing only the choices.        Usage: node tests/review_check.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { d1 } from "./d1_shim.mjs";
import { store, nextPending, ensureSchema } from "../review/db.js";
import { repo, smallPic, hijriSpan } from "../review/data.js";
import { handleUpdate, webhookSecret, cardText } from "../review/bot.js";
import { handle, choiceFiles, _resetX } from "../review/worker.js";
import { verifyAccess } from "../review/auth.js";
import { SCRIPT_SOURCE, DESK_SOURCE, FIND_SOURCE } from "../review/page.js";
import { parseRef, idYear, findTweets } from "../review/find.js";

let ok = 0, bad = 0; const t = (n, c, info = "") => c ? ok++ : (bad++, console.log("  FAIL:", n, info));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ---------- a small copy of tweets/ ---------- */
const tw = (id, date, text, extra = {}) => ({ id, date, text, kind: "original", url: "https://x.com/njde8/status/" + id, likes: 1, retweets: 0, replies: 0, ...extra });
const FILES = {
  "tweets/collected/index.json": { account: "njde8", years: [{ year: 2025, count: 3 }, { year: 2026, count: 3 }] },
  "tweets/collected/2025.json": [tw("20250000001", "2025-01-01T10:00:00Z", "قديمة عادية"), tw("20250000002", "2025-02-01T10:00:00Z", "آمين"), tw("20250000003", "2025-03-01T10:00:00Z", "مختارة 2025 O'Brien")],
  "tweets/collected/2026.json": [tw("20260000001", "2026-01-01T10:00:00Z", "أولى", { media: [{ type: "photo", url: "https://pbs.twimg.com/media/A.jpg" }, { type: "photo", url: "https://evil.example/x.jpg" }] }),
    tw("20260000002", "2026-02-01T10:00:00Z", "ثانية", { media: [{ type: "video", url: "https://pbs.twimg.com/t.jpg", video: "https://video.twimg.com/v640.mp4", low: "https://video.twimg.com/v320.mp4", dur: 75 }] }),
    tw("20260000003", "2026-03-01T10:00:00Z", "ثالثة مختارة")],
  "tweets/scores.json": { "20250000001": ["archive", 1, 0, 2025], "20250000002": ["reply", 0, 0, 2025], "20250000003": ["featured", 5, 1, 2025],
    "20260000001": ["archive", 2, 0, 2026], "20260000002": ["archive", 1, 0, 2026], "20260000003": ["featured", 6, 0, 2026] },
  "site/fonts/reem-kufi-arabic-700-normal.woff2": "font bytes",
  "tweets/topics.json": { topics: [{ key: "aqeedah", t: "العقيدة والتوحيد" }, { key: "fiqh", t: "الفقه والأحكام" }], tags: { "20260000003": ["aqeedah"] } },
};
const BASE = "https://raw.test/";
const sent = [], gh = { puts: [], tree: "T0", head: "C0" };
let TG_FAIL = null;
let ACCESS_JWK;
const fetcher = async (url, o = {}) => {
  if (url.startsWith(BASE)) { const f = FILES[url.slice(BASE.length)]; return f ? new Response(JSON.stringify(f)) : new Response("", { status: 404 }); }
  if (url.startsWith("https://api.telegram.org/")) {
    const m = url.split("/").pop(), multi = /^multipart\/form-data/.test((o.headers || {})["content-type"] || "");
    const p = multi ? { raw: Buffer.from(o.body).toString("latin1"), length: +(o.headers["content-length"]) } : JSON.parse(o.body);
    if (multi) p.ok = p.raw.length === p.length && p.raw.endsWith("--\r\n");
    sent.push({ m, p, multi });
    if (TG_FAIL && TG_FAIL(m, p)) return new Response(JSON.stringify({ ok: false, description: "Bad Request: wrong file" }));
    return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length, photo: [{ file_id: "small" }, { file_id: "PH" + sent.length }], video: { file_id: "VD" + sent.length } } }));
  }
  if (url.startsWith("https://api.github.com/repos/Mohamed-AH/ibrahim_elmohaymid/")) {
    const p = url.split("/repos/Mohamed-AH/ibrahim_elmohaymid/")[1], b = o.body ? JSON.parse(o.body) : null;
    const cm = p.match(/^contents\/((?:tweets|data|site\/data)\/[a-z_]+\.json)\?ref=main$/);   // «أخفِها الآن» reads these two from main
    if (cm) { gh.reads = (gh.reads || 0) + 1; return gh.main && cm[1] in gh.main ? new Response(gh.main[cm[1]]) : new Response("", { status: 404 }); }
    if (p === "git/ref/heads/main") return new Response(JSON.stringify({ object: { sha: gh.head } }));
    if (p === "git/commits/" + gh.head) return new Response(JSON.stringify({ tree: { sha: gh.tree } }));
    if (p === "git/trees") { gh.puts.push(b); const sha = "T:" + JSON.stringify(b.tree); return new Response(JSON.stringify({ sha })); }
    if (p === "git/commits" && o.method === "POST") { gh.commit = { sha: "C" + gh.puts.length, tree: b.tree }; return new Response(JSON.stringify({ sha: gh.commit.sha })); }
    if (p === "git/refs/heads/main") { gh.head = b.sha; gh.tree = gh.commit.tree; return new Response("{}"); }
  }
  if (url === "https://team.cloudflareaccess.com/cdn-cgi/access/certs") return new Response(JSON.stringify({ keys: [ACCESS_JWK] }));
  return new Response("", { status: 404 });
};

/* ---------- the tweets, from the repo ---------- */
const DB = d1(), db = store(DB), data = repo({ TWEETS_BASE: BASE }, fetcher);
await ensureSchema(DB);
t("years with tweets to review, newest first", JSON.stringify(await data.years()) === '[{"year":2026,"count":3},{"year":2025,"count":2}]');
const y26 = await data.year(2026);
t("review order: featured first, then newest", y26.map(x => x.id).join() === "20260000003,20260000002,20260000001");
t("short replies left out", !(await data.year(2025)).some(x => x.id === "20250000002"));
t("media only from X's hosts", y26.find(x => x.id === "20260000001").media.length === 1 && y26.find(x => x.id === "20260000002").media[0].low.endsWith("v320.mp4"));
t("suggested topics and flags", JSON.stringify(y26[0].sug) === '["aqeedah"]' && y26[0].feat === 1 && !("sens" in (await data.year(2025))[0]));
t("small picture", smallPic("https://pbs.twimg.com/media/A.jpg") === "https://pbs.twimg.com/media/A.jpg?name=small" && smallPic("https://evil.example/a.jpg") === "");
t("Hijri span label", /١٤٤٧/.test(hijriSpan(2026)));
t("schema file matches the Worker's", fs.readFileSync(path.join(ROOT, "review/schema.sql"), "utf8").includes("CREATE TABLE IF NOT EXISTS reviews"));

/* ---------- the queue and the choices ---------- */
let q = await nextPending(data, db, 0, "", 5);
t("year 0 = newest year with tweets left", q.year === 2026 && q.list[0].id === "20260000003" && q.left === 3);
let r = await db.decide("20260000003", 2026, "approved", "tg:1"); t("keep", r.changed && (await db.reviews(2026))["20260000003"].status === "approved");
r = await db.decide("20260000003", 2026, "approved", "tg:1"); t("the same choice twice changes nothing", !r.changed);
q = await nextPending(data, db, 2026, "20260000002", 5); t("after a tweet, wrapping round («لاحقًا» comes back last)", q.list.map(x => x.id).join() === "20260000001,20260000002", q.list.map(x => x.id).join());
q = await nextPending(data, db, 2026, "20260000002", 5, true); t("resume at a tweet", q.list[0].id === "20260000002");
await db.decide("20260000002", 2026, "skipped", "tg:1"); await db.decide("20260000001", 2026, "skipped", "tg:1");
q = await nextPending(data, db, 0, "", 5); t("2026 done: moves on to 2025", q.year === 2025 && q.list[0].id === "20250000003");
const u = await db.undo("tg:1"); t("undo the last choice", u.id === "20260000001" && (await db.reviews(2026))["20260000001"].status === "pending");
t("nothing to undo for someone else", (await db.undo("tg:2")) === null);
await db.decide("20260000003", 2026, "approved", "web:admin", { text: "نص معدّل", topics: ["fiqh"] });
await db.decide("20260000003", 2026, "approved", "web:sheikh");
t("a status change keeps the owner's wording and topics", (await db.reviews(2026))["20260000003"].text === "نص معدّل" && JSON.stringify((await db.reviews(2026))["20260000003"].topics) === '["fiqh"]');
t("decided counts per year", JSON.stringify(await db.counts()) === '{"2026":{"approved":1,"skipped":1}}', JSON.stringify(await db.counts()));

/* ---------- the bot ---------- */
for (const k of ["20260000001", "20260000002", "20260000003"]) await db.decide(k, 2026, "pending", "reset");
const TOKEN = "123:abc", SHEIKH = 777, STRANGER = 999;
const env = { DB, REVIEW_BOT_TOKEN: TOKEN, REVIEWERS: `${SHEIKH}, 555`, TWEETS_BASE: BASE };
const msg = (from, text) => ({ message: { message_id: 1, from: { id: from }, chat: { id: from, type: "private" }, text } });
const press = (from, d, message_id = 50) => ({ callback_query: { id: "q", from: { id: from }, data: d, message: { message_id, chat: { id: from } } } });
const go = x => handleUpdate(x, env, { fetcher });
await go(msg(SHEIKH, "/start"));
t("welcome, then the first tweet (featured first)", sent[0].m === "sendMessage" && sent[0].p.text.includes("احتفظ") && (sent[1].p.text || "").startsWith("ثالثة مختارة"), JSON.stringify(sent.map(s => s.m)));
t("the card names its topic and that it is featured", sent[1].p.text.includes("العقيدة والتوحيد") && sent[1].p.text.includes("المختارة"));
t("plain text: no parse_mode", sent.every(s => !s.p.parse_mode));
t("two big buttons first", JSON.stringify(sent[1].p.reply_markup.inline_keyboard[0].map(b => b.callback_data)) === '["k:2026:20260000003","h:2026:20260000003"]');
sent.length = 0; await go(press(SHEIKH, "k:2026:20260000003"));
t("keep: saved, card marked, next tweet (a video: its still, small)", (await db.reviews(2026))["20260000003"].status === "approved" && sent.some(s => s.m === "editMessageReplyMarkup" && s.p.reply_markup.inline_keyboard[0][0].callback_data === "r:2026:20260000003")
  && sent.some(s => s.m === "sendPhoto" && s.p.photo === "https://pbs.twimg.com/t.jpg?name=small" && s.p.caption.startsWith("ثانية")), JSON.stringify(sent.map(s => s.m)));
sent.length = 0; await go(press(SHEIKH, "k:2026:20260000003"));
t("a second tap on the same card sends no extra tweet", !sent.some(s => s.m === "sendMessage" || s.m === "sendPhoto"));
sent.length = 0; await go(press(SHEIKH, "v:2026:20260000002"));
t("video only on request, the smallest file", sent.some(s => s.m === "sendVideo" && s.p.video === "https://video.twimg.com/v320.mp4"));
sent.length = 0; await go(press(SHEIKH, "s:2026:20260000002"));
t("later: next tweet", sent.some(s => s.m === "sendPhoto" && s.p.caption.startsWith("أولى")), JSON.stringify(sent.map(s => s.m)));
sent.length = 0; await go(press(SHEIKH, "h:2026:20260000001"));
t("leave out: saved, the postponed one comes back", (await db.reviews(2026))["20260000001"].status === "skipped" && sent.some(s => s.m === "sendPhoto" && s.p.caption.startsWith("ثانية")));
sent.length = 0; await go(press(SHEIKH, "u"));
t("undo: back to pending and shown again", (await db.reviews(2026))["20260000001"].status === "pending" && sent.some(s => s.m === "sendPhoto" && s.p.caption.startsWith("أولى")));
sent.length = 0; await go(press(SHEIKH, "Y:2025"));
t("a year chosen", (await db.me("tg:" + SHEIKH)).year === 2025 && sent.some(s => s.m === "sendMessage" && s.p.text.startsWith("مختارة 2025")), JSON.stringify(sent.map(s => s.p.text || s.p.caption)));
sent.length = 0; await go(press(SHEIKH, "y"));
t("the years list", sent.some(s => s.m === "sendMessage" && s.p.reply_markup.inline_keyboard.length === 3));
sent.length = 0; await go(press(STRANGER, "k:2025:20250000001"));
t("a stranger cannot press", !(await db.reviews(2025))["20250000001"] && sent.some(s => s.m === "answerCallbackQuery" && s.p.show_alert));
sent.length = 0; await go(msg(STRANGER, "/start"));
t("a stranger is told their id, and sees no tweet", sent.length === 1 && sent[0].p.text.includes(String(STRANGER)));
t("the stranger is listed for the owner", (await db.knocks()).some(k => k.tg === String(STRANGER)));
await db.addPerson(STRANGER, "طالب علم", "web:admin");
t("added on the owner's page: no longer asking", !(await db.knocks()).some(k => k.tg === String(STRANGER)));
sent.length = 0; await go(msg(STRANGER, "/start"));
t("added on the owner's page: the bot lets them review", sent.some(s => s.m === "sendPhoto" || (s.m === "sendMessage" && s.p.reply_markup)));
await db.removePerson(STRANGER);
sent.length = 0; await go(press(STRANGER, "k:2025:20250000001"));
t("removed: can no longer press", !(await db.reviews(2025))["20250000001"] && sent.some(s => s.m === "answerCallbackQuery" && s.p.show_alert));
for (let i = 0; i < 25; i++) await db.knock(5000 + i, "x" + i);
t("only the 20 latest requests are kept", (await db.knocks()).length === 20);
sent.length = 0; await go(press(SHEIKH, "k:2025:99999999999"));
t("an id not in the repo is refused", sent.some(s => s.m === "answerCallbackQuery" && s.p.show_alert));

/* ---------- «🔎 إخفاء تغريدة»: find one tweet fast and take it off the site (review/find.js) ---------- */
t("a link on X, on twitter.com, on the site, or the bare id", parseRef("https://x.com/njde8/status/20260000002?s=20") === "20260000002" && parseRef("twitter.com/njde8/status/20260000002") === "20260000002"
  && parseRef("https://mohaymid.com/tweet/20260000002/") === "20260000002" && parseRef(" 20260000002 ") === "20260000002" && parseRef("ابحث عن الصلاة") === "" && parseRef("https://x.com/njde8") === "");
t("an X id gives its year", idYear("1600000000000000000") === 2022);
let fr = await findTweets(data, db, "https://x.com/njde8/status/20260000002");
t("found by its link, with its status", fr.byLink && fr.list.length === 1 && fr.list[0].id === "20260000002" && fr.list[0].year === 2026 && fr.list[0].status, JSON.stringify(fr));
fr = await findTweets(data, db, "مختاره");   // ة/ه and the other spellings unified
t("found by words, newest first, over every year", !fr.byLink && fr.list.map(x => x.id).join() === "20260000003,20250000003", JSON.stringify(fr.list.map(x => x.id)));
t("a short reply is never offered, so not found", (await findTweets(data, db, "https://x.com/a/status/20250000002")).list.length === 0);
sent.length = 0; await go(msg(SHEIKH, "https://x.com/njde8/status/20260000001"));
const fc = sent.find(s => s.m === "sendMessage" && s.p.reply_markup);
t("bot: a pasted link shows the tweet with «🚫 أخفِها من الموقع الآن»", fc && fc.p.text.startsWith("أولى") && fc.p.reply_markup.inline_keyboard[0][0].callback_data === "x:2026:20260000001", JSON.stringify(sent));
sent.length = 0; await go(msg(SHEIKH, "ابحث ثانية"));
t("bot: «ابحث» and words", sent.some(s => s.m === "sendMessage" && (s.p.text || "").startsWith("ثانية") && s.p.reply_markup));
sent.length = 0; await go(msg(SHEIKH, "ابحث كلمةغيرموجودة"));
t("bot: nothing found is said plainly", sent.length === 1 && sent[0].p.text.includes("لم أجد"));
sent.length = 0; await go(press(SHEIKH, "x:2026:20260000001"));
t("bot: hide now -> «مستبعدة» (no GH_TOKEN here: it leaves at the next update)", (await db.reviews(2026))["20260000001"].status === "skipped" && sent.some(s => s.m === "sendMessage" && s.p.text.includes("تحديثه القادم")), JSON.stringify(sent.map(s => s.p.text)));
sent.length = 0; await go(press(STRANGER, "x:2026:20260000002"));
t("bot: a stranger cannot hide", (await db.reviews(2026))["20260000002"].status !== "skipped" && sent.some(s => s.m === "answerCallbackQuery" && s.p.show_alert));
await db.decide("20260000001", 2026, "pending", "reset");
let w = await handle(new Request("https://r/tg", { method: "POST", body: "{}" }), env, { fetcher });
t("webhook without Telegram's secret -> 403", w.status === 403);
w = await handle(new Request("https://r/tg", { method: "POST", body: JSON.stringify(msg(SHEIKH, "التالي")), headers: { "x-telegram-bot-api-secret-token": await webhookSecret(TOKEN) } }), env, { fetcher });
t("webhook with the secret -> 200", w.status === 200);
t("every card fits a Telegram caption", y26.every(x => cardText({ ...x, text: "ن".repeat(5000) }, 9999).length <= 1024));

/* ---------- password login, the simple page and the owner's desk ---------- */
const penv = { DB, SESSION_SECRET: "s".repeat(40), REVIEW_PASSWORD: "sheikh-pass", ADMIN_PASSWORD: "owner-pass", TWEETS_BASE: BASE };
const H = (req, e = penv) => handle(req, e, { fetcher });
const login = (p, ip = "1.1.1.1") => H(new Request("https://r/login", { method: "POST", body: new URLSearchParams({ p }), headers: { "cf-connecting-ip": ip } }));
w = await H(new Request("https://r/")); t("not signed in -> login page", w.status === 303 && w.headers.get("location") === "/login");
w = await login("wrong"); t("wrong password", w.status === 401);
w = await login("sheikh-pass"); const ck = (w.headers.get("set-cookie") || "").split(";")[0];
t("right password -> 90-day cookie, HttpOnly, SameSite=Strict", w.status === 303 && /Max-Age=7776000/.test(w.headers.get("set-cookie")) && /HttpOnly/.test(w.headers.get("set-cookie")) && /SameSite=Strict/.test(w.headers.get("set-cookie")));
const as = (p, cookie, o = {}) => H(new Request("https://r" + p, { ...o, headers: { cookie, ...(o.headers || {}) } }));
const put = (cookie, id, b) => as("/api/reviews/" + id, cookie, { method: "PUT", body: JSON.stringify(b), headers: { "x-review": "1", "content-type": "application/json" } });
w = await as("/api/state", ck); const st = await w.json();
t("state: years with counts and topics, the Sheikh is not the owner", w.status === 200 && st.admin === false && st.years[0].year === 2026 && st.years[0].approved === 1 && st.topics.length === 2, JSON.stringify(st.years));
w = await as("/api/next?year=2026&n=5", ck); t("the simple page's queue", (await w.json()).list.length === 2);
w = await as("/api/reviews/20260000001", ck, { method: "PUT", body: JSON.stringify({ year: 2026, status: "approved" }) }); t("a write without the page's header is refused", w.status === 400);
w = await put(ck, "20260000001", { year: 2026, status: "approved", text: "تعديل من الشيخ" });
t("the Sheikh can keep a tweet, but not reword it", w.status === 200 && (await db.reviews(2026))["20260000001"].status === "approved" && !(await db.reviews(2026))["20260000001"].text && (await db.reviews(2026))["20260000001"].by === "web:sheikh");
w = await put(ck, "20260000001", { year: 2026, status: "deleted" }); t("unknown status refused", w.status === 400);
w = await put(ck, "11111111111", { year: 2026, status: "approved" }); t("an id not in that year is refused", w.status === 404);
w = await as("/api/tweets?year=2026", ck); t("the Sheikh cannot open the owner's desk", w.status === 403);
w = await as("/api/state", ck.replace(/.$/, c => c === "A" ? "B" : "A")); t("a changed cookie is refused", w.status === 401);
w = await H(new Request("https://r/api/state", { headers: { cookie: ck } }), { ...penv, REVIEW_PASSWORD: "new-pass" }); t("changing the password signs the Sheikh out", w.status === 401);
const pg = await as("/", ck), body = await pg.text(), nonce = /script-src 'nonce-([\w]+)'/.exec(pg.headers.get("content-security-policy"))[1];
t("page: CSP nonce on its script, no owner's desk for the Sheikh", body.includes(`<script nonce="${nonce}">`) && !body.includes('data-tab="all"') && !body.includes("loadYear") && !/ style="/.test(body));
t("the Sheikh's page is small", Buffer.byteLength(body) < 26500, Buffer.byteLength(body));   // 26 KB until our own media (2026-12-29); 25 KB until the «🔎 إخفاء تغريدة» box (2026-12-24); its own script loads only when opened
for (const [n, src] of [["simple", SCRIPT_SOURCE], ["desk", DESK_SOURCE]]) { let e = null; try { new Function(src); } catch (x) { e = x; } t(n + " script parses", !e, e && e.message); }
t("page: the fonts come from this Worker only", /font-src 'self'/.test(pg.headers.get("content-security-policy")) && body.includes('href="/fonts/naskh.woff2"') && !/fonts\.googleapis|https:\/\/[^"']*\.woff2/.test(body));
w = await H(new Request("https://r/fonts/kufi.woff2"));
t("a font is served before login, cached a year", w.status === 200 && w.headers.get("content-type") === "font/woff2" && /immutable/.test(w.headers.get("cache-control")) && (await w.text()).includes("font bytes"));
w = await H(new Request("https://r/fonts/naskh.woff2")); t("a font missing upstream -> 502, not cached", w.status === 502 && w.headers.get("cache-control") === "no-store");
w = await H(new Request("https://r/fonts/..%2Fwrangler.jsonc")); t("only the two fonts", w.status === 404);
w = await H(new Request("https://r/fonts/constructor")); t("no prototype names", w.status === 404);
t("the Sheikh's script avoids newer syntax (old phones)", !/\?\.|\?\?|=>|\blet\b|\bconst\b/.test(SCRIPT_SOURCE));
const ack = (await login("owner-pass")).headers.get("set-cookie").split(";")[0];
w = await as("/", ack); t("the owner's page has the desk", (await w.text()).includes('data-tab="all"'));
w = await as("/api/tweets?year=2026", ack); t("the owner's desk: a whole year", w.status === 200 && (await w.json()).length === 3);
w = await put(ack, "20260000002", { year: 2026, status: "approved", text: "  نص أوضح  ", topics: ["fiqh", "nope", "fiqh"] });
const r2 = (await db.reviews(2026))["20260000002"];
t("the owner rewords and re-topics (unknown topics dropped)", w.status === 200 && r2.text === "نص أوضح" && JSON.stringify(r2.topics) === '["fiqh"]');
/* ---------- «الدروس الجديدة»: the Telegram lessons that wait (tools/tg_gate.py) ---------- */
{ const { LESSONS_SOURCE } = await import("../review/lessons_page.js"), { applyDecisions } = await import("../review/lessons.js");
  let e = null; try { new Function(LESSONS_SOURCE); } catch (x) { e = x; } t("lessons script parses", !e, e && e.message);
  t("the workflow starts on what the review page commits", ["data/telegram_overrides.json", "data/telegram_settings.json"].every(f => fs.readFileSync(path.join(ROOT, ".github/workflows/telegram-sync.yml"), "utf8").includes(f)));
  const items = [{ id: "m1", why: "many", title: "درس", series: "s1" }, { id: "m2", why: "untitled", title: "", series: "" }, { id: "m3", why: "changed", key: "abc", title: "قديم", series: "s1", now: { title: "جديد" } },
    { id: "m4", why: "replaced", key: "gone", to: "m5", title: "قديم", series: "s1" }, { id: "m6", why: "replaced", key: "gone", to: "m7", to_live: 1, title: "قديم", series: "s1" }, { id: "m8", why: "gone", key: "gone", title: "قديم", series: "s1" }];
  const series = [{ id: "s1", title: "س" }, { id: "af-s1", title: "س في أفريقيا" }], D1 = (list, ov = {}) => applyDecisions(items, ov, series, list, "2026-12-31").overrides, bad = (...a) => { try { D1(...a); return false; } catch (x) { return !!x.bad; } };
  let o = D1([{ id: "m1", act: "yes", title: "درس", series: "s1" }], { z: { publish: false } });
  t("accept as it is: only publish; other overrides kept", o.m1.publish === true && !("title" in o.m1) && !("series" in o.m1) && o.z.publish === false);
  o = D1([{ id: "m2", act: "yes", title: " عنوان\u202e  جديد ", series: "s1" }]); t("title and series given by hand", o.m2.title === "عنوان جديد" && o.m2.series === "s1" && o.m2.africa === false);
  o = D1([{ id: "m2", act: "yes", title: "عنوان", series: "af-s1" }]); t("an Africa series picked by hand", o.m2.series === "af-s1" && !("africa" in o.m2));
  t("refused: no title, no series, unknown series, unknown lesson, unknown act", bad([{ id: "m2", act: "yes", series: "s1" }]) && bad([{ id: "m2", act: "yes", title: "عنوان" }]) && bad([{ id: "m2", act: "yes", title: "عنوان", series: "zz" }]) && bad([{ id: "__proto__", act: "yes" }]) && bad([{ id: "m1", act: "x" }]));
  o = D1([{ id: "m3", act: "no" }], { m3: { series: "s1" } }); t("a change refused, by its key", o.m3.change.abc === "no" && o.m3.series === "s1" && !("publish" in o.m3));
  o = D1([{ id: "m4", act: "yes" }]); t("replaced: the old link leads to the new lesson", o.m4.publish === false && o.m4.same_as === "m5" && o.m5.publish === true);
  o = D1([{ id: "m4", act: "no" }]); t("not replaced: the copy is hidden", o.m4.change.gone === "no" && o.m5.publish === false && o.m5.same_as === "m4");
  o = D1([{ id: "m6", act: "no" }]); t("not replaced: a lesson already on the site is not hidden", o.m6.change.gone === "no" && !o.m7);
  gh.main = { "data/telegram_review.json": JSON.stringify({ updated: "2026-12-31T00:00:00Z", items }), "data/telegram_overrides.json": JSON.stringify({ m1: { publish: true } }), "site/data/library.json": JSON.stringify({ series, lessons: [] }) };
  const genv = { ...penv, GH_TOKEN: "t" }, L = (p, ck2, o2 = {}) => H(new Request("https://r" + p, { ...o2, headers: { cookie: ck2, "x-review": "1", "content-type": "application/json" } }), genv);
  w = await L("/api/lessons", ck); t("lessons: owner only", w.status === 403);
  w = await L("/lessons.js", ck); t("the lessons script: owner only", w.status === 404);
  w = await L("/lessons.js", ack); t("the lessons script is served", w.status === 200 && (await w.text()).includes("/api/lessons"));
  w = await L("/api/lessons", ack); let j = await w.json(); t("the list, with what is already sent", w.status === 200 && j.mode === "auto" && j.items.length === 6 && j.items[0].sent === "yes" && j.items[1].sent === "" && j.series.length === 2, JSON.stringify(j).slice(0, 300));
  const before = gh.puts.length;
  w = await L("/api/lessons", ack, { method: "POST", body: JSON.stringify({ list: [{ id: "m2", act: "yes" }] }) }); t("a lesson without a title is refused, nothing committed", w.status === 400 && gh.puts.length === before);
  w = await L("/api/lessons", ack, { method: "POST", body: "null" }); t("an empty batch is refused", w.status === 400);
  w = await L("/api/lessons", ack, { method: "POST", body: JSON.stringify({ list: [{ id: "m2", act: "no" }, { id: "m3", act: "yes" }] }) }); j = await w.json();
  const put = gh.puts[gh.puts.length - 1].tree, f = JSON.parse(put[0].content);
  t("one commit, the overrides only", w.status === 200 && j.yes === 1 && j.no === 1 && gh.puts.length === before + 1 && put.length === 1 && put[0].path === "data/telegram_overrides.json" && f.m1.publish === true && f.m2.publish === false && f.m3.change.abc === "ok");
  w = await L("/api/lessons-mode", ack, { method: "POST", body: JSON.stringify({ mode: "review" }) }); t("the switch", w.status === 200 && gh.puts[gh.puts.length - 1].tree[0].path === "data/telegram_settings.json" && gh.puts[gh.puts.length - 1].tree[0].content.includes("review"));
  w = await L("/api/lessons-mode", ack, { method: "POST", body: JSON.stringify({ mode: "x" }) }); t("unknown mode refused", w.status === 400);
  delete gh.main; gh.puts.length = 0; gh.head = "C0"; gh.tree = "T0";
}
/* ---------- the owner's «التقدم» and «المراجعون» ---------- */
w = await as("/api/progress", ck); t("progress: owner only", w.status === 403);
{ /* «الإحصاءات»: the site's /e (worker/stats.js) writes counts to this database; the owner reads them */
  const { collect, parse } = await import("../worker/stats.js");
  const ev = e => new Request("https://mohaymid.com/e", { method: "POST", headers: { origin: "https://mohaymid.com" }, body: JSON.stringify({ e }) });
  const sid = (await data.year(2026).catch(() => []))[0]?.id || "2134763357903134866";
  await collect(ev([["visit", "new"], ["from", "wa"], ["page", "tweets"], ["open", sid], ["open", sid], ["share", "wa"], ["shared", sid], ["search", "صيام عاشوراء"], ["search0", "كلمة لا توجد"], ["evil", "x"], ["page", "../etc"], ["open", "not-an-id"]]), { STATS: DB });
  await collect(ev([["open", sid]]), { STATS: DB });
  await collect(ev([["page", "home"], ["page", "sec-hadith"], ["page", "lesson"], ["play", "mohaymid-153"], ["play", "Ibrahim_elmohaymid_cours-12"], ["done", "mohaymid-153"], ["dl", "mohaymid-153"], ["vplay", "mohaymid-153"],
    ["live", "open"], ["ssearch", "رياض الصالحين"], ["ssearch0", "لا شيء"], ["play", "<b>"], ["page", "lesson/x"]]), { STATS: DB });
  await collect(new Request("https://mohaymid.com/e", { method: "POST", headers: { origin: "https://evil.example" }, body: JSON.stringify({ e: [["open", sid]] }) }), { STATS: DB });
  t("/e: only known kinds and keys", !parse(JSON.stringify({ e: [["evil", "x"], ["page", "<script>"]] })) && parse(JSON.stringify({ e: Array(9).fill(["open", sid]) })).get("open\u0001" + sid) === 5);
  w = await as("/api/stats", ck); t("stats: owner only", w.status === 403);
  w = await as("/api/stats?days=7", ack); const sj = await w.json();
  t("stats: totals, sources, top tweets with their words, searches", w.status === 200 && sj.days === 7 && sj.total.open === 3 && sj.total.visit === 1 && sj.from[0][0] === "wa" && sj.open[0][0] === sid && sj.open[0][1] === 3
    && typeof sj.text === "object" && sj.search[0][0] === "صيام عاشوراء" && sj.search0.length === 1 && !sj.total.evil && sj.daily.some(r => r.kind === "visit"), JSON.stringify(sj).slice(0, 400));
  t("stats for the whole site: pages, lessons (ids keep their case), library searches, names of sections", sj.total.page === 4 && sj.total.play === 2 && sj.play.some(([k]) => k === "Ibrahim_elmohaymid_cours-12")
    && sj.done[0][0] === "mohaymid-153" && sj.dl.length === 1 && sj.vplay.length === 1 && sj.total.live === 1 && sj.ssearch[0][0] === "رياض الصالحين" && sj.ssearch0.length === 1
    && sj.names["sec-hadith"] === "الحديث" && typeof sj.lessons === "object" && Array.isArray(sj.series), JSON.stringify(sj).slice(0, 300));
}
w = await as("/api/progress", ack); const pj = await w.json();
t("progress: per year, per reviewer, two weeks, latest choices", w.status === 200 && pj.years.length === 2 && pj.reviewers.some(r => r.by === "tg:" + SHEIKH && r.approved >= 1 && r.last)
  && pj.days.length >= 1 && pj.recent.length >= 1 && pj.recent.every(r => typeof r.text === "string") && /^\d{4}-\d\d-\d\d$/.test(pj.since), JSON.stringify(pj).slice(0, 400));
const ppl = (cookie, method, path, body) => H(new Request("https://r" + path, { method, headers: { cookie, "x-review": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }));
w = await ppl(ck, "POST", "/api/people", { tg: "4242", name: "x" }); t("reviewers: the Sheikh's login cannot add", w.status === 403);
w = await ppl(ack, "POST", "/api/people", { tg: "42a", name: "x" }); t("reviewers: a bad id is refused", w.status === 400);
w = await ppl(ack, "POST", "/api/people", { tg: "4242", name: "  أبو عبد الله\u0007  " }); t("reviewers: added", w.status === 200);
w = await as("/api/people", ack); let pe = await w.json();
t("reviewers: listed with the secret's ids and the requests", pe.people.some(x => x.tg === "4242" && x.name === "أبو عبد الله") && Array.isArray(pe.fixed) && pe.knocks.length === 20);
w = await ppl(ack, "DELETE", "/api/people/4242"); pe = await (await as("/api/people", ack)).json();
t("reviewers: removed", w.status === 200 && !pe.people.some(x => x.tg === "4242"));
w = await H(new Request("https://r/api/people/4242", { method: "DELETE", headers: { cookie: ack } })); t("reviewers: a delete needs the page's header", w.status === 400);
for (let i = 0; i < 10; i++) await login("guess" + i, "6.6.6.6");
w = await login("owner-pass", "6.6.6.6"); t("10 wrong passwords lock that address out", w.status === 429);
w = await login("owner-pass", "7.7.7.7"); t("other addresses still log in", w.status === 303);

/* ---------- Cloudflare Access ---------- */
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
ACCESS_JWK = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
const b64u = b => Buffer.from(b).toString("base64url");
const jwt = async payload => { const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1" })), p = b64u(JSON.stringify(payload)); return `${h}.${p}.${b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(h + "." + p)))}`; };
const aenv = { DB, ACCESS_TEAM: "team.cloudflareaccess.com", ACCESS_AUD: "aud1", ADMIN_EMAILS: "owner@example.org", TWEETS_BASE: BASE };
const good = { aud: ["aud1"], email: "Owner@example.org", exp: Date.now() / 1000 + 3600, iss: "https://team.cloudflareaccess.com" };
t("Access token accepted", (await verifyAccess(await jwt(good), aenv, fetcher)).email === "Owner@example.org");
t("wrong audience refused", (await verifyAccess(await jwt({ ...good, aud: ["other"] }), aenv, fetcher)) === null);
t("expired refused", (await verifyAccess(await jwt({ ...good, exp: 1 }), aenv, fetcher)) === null);
t("unsigned refused", (await verifyAccess((await jwt(good)).replace(/\.[^.]+$/, ".AAAA"), aenv, fetcher)) === null);
w = await H(new Request("https://r/api/state", { headers: { "cf-access-jwt-assertion": await jwt(good) } }), aenv); t("owner by email through Access", w.status === 200 && (await w.json()).admin === true);
w = await H(new Request("https://r/api/state", { headers: { "cf-access-jwt-assertion": await jwt({ ...good, email: "sheikh@example.org" }) } }), aenv); t("another Access user only reviews", w.status === 200 && (await w.json()).admin === false);
w = await H(new Request("https://r/"), aenv); t("no Access token -> 403", w.status === 403);
w = await handle(new Request("https://r/"), { DB }, { fetcher }); t("no login configured -> 503", w.status === 503);

/* ---------- «تحديث الموقع» ---------- */
await db.decide("20250000003", 2025, "skipped", "web:admin");
const c = choiceFiles(await db.all());
t("choice files: approved ids, wording and topics of approved ones only", JSON.parse(c.files["tweets/approved.json"]).join() === "20260000001,20260000002,20260000003"
  && JSON.parse(c.files["tweets/edits.json"])["20260000002"] === "نص أوضح" && !("20250000003" in JSON.parse(c.files["tweets/topic_edits.json"])), JSON.stringify(c));
w = await as("/api/publish", ack, { method: "POST", body: "{}", headers: { "x-review": "1" } });
t("publish without GH_TOKEN -> 503", w.status === 503);
const genv = { ...penv, GH_TOKEN: "g" };
const pub = cookie => H(new Request("https://r/api/publish", { method: "POST", body: "{}", headers: { cookie, "x-review": "1" } }), genv);
w = await pub(ack); let j = await w.json();
t("publish: one commit with the three files on main", w.status === 200 && j.changed && gh.puts.length === 1 && gh.puts[0].tree.map(x => x.path).sort().join() === "tweets/approved.json,tweets/edits.json,tweets/hidden.json,tweets/settings.json,tweets/topic_edits.json" && gh.head === "C1", JSON.stringify(j));
w = await pub(ack); j = await w.json();
t("publishing the same choices again makes no commit", j.changed === false && gh.head === "C1", JSON.stringify(j));
w = await pub(ck); t("the Sheikh's login cannot publish", w.status === 403);
w = await as("/api/publish", ack); t("publish info", (await w.json()).last.count === 3);
{ /* the other way: every tweet offered for review shows, except the ones left out */
  t("choice files: hidden ids, and the way chosen", JSON.parse(c.files["tweets/hidden.json"]).join() === "20250000003" && JSON.parse(c.files["tweets/settings.json"]).mode === "approve"
    && JSON.parse(choiceFiles(await db.all(), "hide").files["tweets/settings.json"]).mode === "hide");
  const mode = (m, ck_ = ack) => H(new Request("https://r/api/mode", { method: "POST", body: JSON.stringify({ mode: m }), headers: { cookie: ck_, "x-review": "1" } }), genv);
  w = await mode("hide", ck); t("only the owner changes the way", w.status === 403);
  w = await mode("everything"); t("an unknown way is refused", w.status === 400);
  w = await mode("hide"); const pi = await (await as("/api/publish", ack)).json();
  t("«الكل إلا المستبعد»: shown = offered - hidden", w.status === 200 && pi.mode === "hide" && pi.hidden === 1 && pi.shown === pi.offered - 1 && pi.offered > 3, JSON.stringify(pi));
  w = await pub(ack); j = await w.json();
  t("publishing after a change of way commits settings.json", j.changed && j.mode === "hide" && JSON.parse(gh.puts.at(-1).tree.find(x => x.path === "tweets/settings.json").content).mode === "hide", JSON.stringify(j));
  await mode("approve");
}
{ /* «🔎 إخفاء تغريدة» on the page: every logged-in reviewer finds; hiding commits only approved.json and hidden.json */
  const find = (q, c_ = ck) => H(new Request("https://r/api/find?q=" + encodeURIComponent(q), { headers: { cookie: c_ } }), genv);
  const hide = (b, c_ = ck, e = genv) => H(new Request("https://r/api/hide-now", { method: "POST", body: JSON.stringify(b), headers: { cookie: c_, "x-review": "1" } }), e);
  w = await find("https://mohaymid.com/tweet/20260000002/"); j = await w.json();
  t("page: the Sheikh finds a tweet by its site link", w.status === 200 && j.list[0].id === "20260000002" && j.list[0].status === "approved", JSON.stringify(j));
  w = await H(new Request("https://r/api/find?q=x"), genv); t("page: no login, no search", w.status === 401);
  w = await hide({ id: "20260000002", year: 2026 }, "", genv); t("page: no login, no hiding", w.status === 401);
  w = await H(new Request("https://r/api/hide-now", { method: "POST", body: JSON.stringify({ id: "20260000002", year: 2026 }), headers: { cookie: ck } }), genv); t("page: hiding only from the page's own script", w.status === 400);
  w = await hide({ id: "99999999999", year: 2026 }); t("page: an unknown tweet is refused", w.status === 404);
  gh.main = { "tweets/approved.json": JSON.stringify(["20250000001", "20260000002", "20260000003"]), "tweets/hidden.json": JSON.stringify(["20250000003"]) };
  const before = gh.puts.length, head0 = gh.head;
  w = await hide({ id: "20260000002", year: 2026 }); j = await w.json();
  const tr = gh.puts.at(-1).tree;
  t("page: hide now -> one commit with only approved.json and hidden.json", w.status === 200 && j.committed && j.changed && gh.puts.length === before + 1 && gh.head !== head0
    && tr.map(x => x.path).sort().join() === "tweets/approved.json,tweets/hidden.json", JSON.stringify(j));
  t("page: out of approved.json, into hidden.json; nothing else on main changes", JSON.parse(tr.find(x => x.path === "tweets/approved.json").content).join() === "20250000001,20260000003"
    && JSON.parse(tr.find(x => x.path === "tweets/hidden.json").content).join() === "20250000003,20260000002" && (await db.reviews(2026))["20260000002"].status === "skipped");
  w = await hide({ id: "20260000002", year: 2026 }, ck, { ...genv, GH_TOKEN: "" }); j = await w.json();
  t("page: without GH_TOKEN it is still left out (leaves at the next update)", w.status === 200 && j.committed === false && (await db.reviews(2026))["20260000002"].status === "skipped");
  t("page: the box's script parses and is served", (() => { try { new Function(FIND_SOURCE); return true; } catch { return false; } })() && (await H(new Request("https://r/find.js", { headers: { cookie: ck } }), genv)).status === 200);
  await db.decide("20260000002", 2026, "approved", "reset");
}

/* ---------- his media from our private archive (tweets/xmedia.json, binding XMEDIA): the page and the bot ---------- */
{
  const XM = { "https://pbs.twimg.com/media/A.jpg": { s: "web/20260000001/A-640.jpg", l: "media/20260000001/A.jpg", w: 1200, h: 800 },
    "https://pbs.twimg.com/t.jpg": { s: "web/20260000002/V-thumb-640.jpg", l: "media/20260000002/V-thumb.jpg", w: 720, h: 1280, v: "media/20260000002/V.mp4", vb: 90e6, d: 75, lt: "web/20260000002/V-light.mp4", lb: 3000 },
    "https://evil.example/x.jpg": { s: "../../manifest.json", l: "media/1/x.jpg" } };
  FILES["tweets/xmedia.json"] = { m: XM }; _resetX();
  const BYTES = { "archive/x/web/20260000001/A-640.jpg": "PIC-A-small", "archive/x/media/20260000001/A.jpg": "PIC-A-large", "archive/x/web/20260000002/V-thumb-640.jpg": "POSTER",
    "archive/x/web/20260000002/V-light.mp4": "0123456789".repeat(300), "archive/x/manifest.json": "{}" };
  const reads = [];
  const obj = (k, b, range) => { const all = Buffer.from(b), part = range ? all.subarray(range.offset, range.offset + range.length) : all;
    return { size: all.length, httpEtag: '"e"', body: new Response(part).body, arrayBuffer: async () => part.buffer.slice(part.byteOffset, part.byteOffset + part.length) }; };
  const XMEDIA = { head: async k => (k in BYTES ? { size: Buffer.byteLength(BYTES[k]), httpEtag: '"e"' } : null),
    get: async (k, o = {}) => { reads.push(k); return k in BYTES ? obj(k, BYTES[k], o.range) : null; } };
  const d26 = await repo({ TWEETS_BASE: BASE }, fetcher).year(2026), a = d26.find(x => x.id === "20260000001").media[0], v = d26.find(x => x.id === "20260000002").media[0];
  t("data: our small and large copies of a picture", a.sm === "/x/web/20260000001/A-640.jpg" && a.lg === "/x/media/20260000001/A.jpg" && a.url === "https://pbs.twimg.com/media/A.jpg", JSON.stringify(a));
  t("data: a video plays our light copy, the archived file kept as hi", v.src === "/x/web/20260000002/V-light.mp4" && v.sb === 3000 && v.hi === "/x/media/20260000002/V.mp4" && v.sm === "/x/web/20260000002/V-thumb-640.jpg", JSON.stringify(v));
  t("data: without xmedia.json, X's addresses as before", !("sm" in y26.find(x => x.id === "20260000001").media[0]));

  const xenv = { ...penv, XMEDIA };
  const X = (p, cookie = ck, h = {}) => H(new Request("https://r" + p, { headers: { ...(cookie ? { cookie } : {}), ...h } }), xenv);
  w = await X("/x/web/20260000001/A-640.jpg", "");
  t("/x/ before login: nothing", w.status === 303 || w.status === 401 || w.status === 403, w.status);
  w = await X("/x/web/20260000001/A-640.jpg");
  t("/x/ after login: the picture, private to the browser", w.status === 200 && w.headers.get("content-type") === "image/jpeg" && /^private/.test(w.headers.get("cache-control")) && (await w.text()) === "PIC-A-small", w.status);
  w = await X("/x/web/20260000002/V-light.mp4", ck, { range: "bytes=10-19" });
  t("/x/ video: Range answered 206 with the right piece", w.status === 206 && w.headers.get("content-range") === "bytes 10-19/3000" && (await w.text()) === "0123456789");
  w = await X("/x/media/20260000009/Z.jpg"); t("/x/ a file not in xmedia.json: 404, the bucket is not read", w.status === 404 && !reads.includes("archive/x/media/20260000009/Z.jpg"));
  w = await X("/x/../manifest.json"); t("/x/ only archive paths", w.status === 404 && !reads.includes("archive/x/manifest.json"));
  w = await X("/x/web/20260000001/A-640.jpg", ck); const csp = (await X("/", ck)).headers.get("content-security-policy");
  t("page CSP: pictures and videos from this Worker", /img-src 'self'/.test(csp) && /media-src 'self'/.test(csp));
  w = await H(new Request("https://r/x/web/20260000001/A-640.jpg", { headers: { cookie: ck } }), penv);
  t("/x/ without the bucket bound: says so", w.status === 503);
  t("page script: our copies first, X's on error", SCRIPT_SOURCE.includes("m.sm ||") && SCRIPT_SOURCE.includes("m.src ||") && DESK_SOURCE.includes("RV.media("));

  /* the bot: Telegram cannot open the review page, so the Worker uploads the file, then reuses Telegram's id */
  const benv = { ...env, XMEDIA }, bgo = x => handleUpdate(x, benv, { fetcher });
  for (const k of ["20260000001", "20260000002", "20260000003"]) await db.decide(k, 2026, "pending", "reset");
  await db.setMe("tg:" + SHEIKH, { year: 2026, cursor: "" });
  await db.decide("20260000003", 2026, "approved", "tg:" + SHEIKH);
  sent.length = 0; await bgo(msg(SHEIKH, "التالي"));
  let up = sent.find(s => s.m === "sendPhoto");
  t("bot: the card's picture is our copy, uploaded", up && up.multi && up.p.ok && up.p.raw.includes("POSTER") && up.p.raw.includes('name="caption"') && up.p.raw.includes('name="reply_markup"'), JSON.stringify(sent.map(s => [s.m, s.multi])));
  t("bot: Telegram's id kept for next time", (await db.getMeta("tgf:/x/web/20260000002/V-thumb-640.jpg")) === "PH" + (sent.indexOf(up) + 1));
  sent.length = 0; await bgo(press(SHEIKH, "o:2026:20260000002"));
  up = sent.find(s => s.m === "sendPhoto");
  t("bot: shown again: by Telegram's id, no upload", up && !up.multi && /^PH\d+$/.test(up.p.photo), JSON.stringify(up));
  sent.length = 0; await bgo(press(SHEIKH, "v:2026:20260000002"));
  up = sent.find(s => s.m === "sendVideo");
  t("bot: the video is our light copy, uploaded and streamable", up && up.multi && up.p.ok && up.p.raw.includes("0123456789".repeat(300)) && /name="supports_streaming"\r\n\r\ntrue/.test(up.p.raw), JSON.stringify(sent.map(s => s.m)));
  t("bot: the video's id kept too", /^VD\d+$/.test(await db.getMeta("tgf:/x/web/20260000002/V-light.mp4")));
  TG_FAIL = (m, p) => m === "sendPhoto" && "raw" in p; sent.length = 0; await db.setMeta("tgf:/x/web/20260000001/A-640.jpg", "");
  await bgo(press(SHEIKH, "o:2026:20260000001"));
  t("bot: when Telegram refuses our copy, X's picture as before", sent.filter(s => s.m === "sendPhoto").some(s => s.multi) && sent.filter(s => s.m === "sendPhoto").some(s => !s.multi && s.p.photo === "https://pbs.twimg.com/media/A.jpg?name=small"), JSON.stringify(sent.map(s => [s.m, s.multi])));
  TG_FAIL = null;
  const big = { ...XM["https://pbs.twimg.com/t.jpg"], lt: undefined, lb: undefined }; FILES["tweets/xmedia.json"] = { m: { ...XM, "https://pbs.twimg.com/t.jpg": big } };
  sent.length = 0; await bgo(press(SHEIKH, "v:2026:20260000002"));
  t("bot: a video over Telegram's 50 MB with no light copy: X's address, nothing read from the bucket", sent.some(s => s.m === "sendVideo" && !s.multi && s.p.video === "https://video.twimg.com/v320.mp4") && !reads.includes("archive/x/media/20260000002/V.mp4"));
  delete FILES["tweets/xmedia.json"]; _resetX();
  for (const k of ["20260000001", "20260000002"]) await db.decide(k, 2026, "pending", "reset");
  await db.decide("20260000003", 2026, "approved", "reset");
}

/* ---------- the real tweets/ folder ---------- */
const real = repo({ TWEETS_BASE: "file:///" }, async u => new Response(fs.readFileSync(path.join(ROOT, u.slice(8)))));
const ys = await real.years(), all = (await Promise.all(ys.map(y => real.year(y.year)))).flat();
t("the repo's tweets load: every year, ids unique, media only from X", ys.length >= 10 && all.length === ys.reduce((n, y) => n + y.count, 0) && new Set(all.map(x => x.id)).size === all.length
  && all.every(x => x.media.every(m => /^https:\/\/(pbs|video)\.twimg\.com\//.test(m.url))), `${ys.length} years, ${all.length}`);
const allm = all.flatMap(x => x.media), mine = allm.filter(m => m.sm);
t("the real xmedia.json: our copy for every picture and video under review, every video under Telegram's 50 MB", mine.length === allm.length
  && allm.filter(m => m.type === "video").every(m => m.src && m.sb > 0 && m.sb <= 50 * 1024 * 1024), `${mine.length} of ${allm.length}`);
t("every real card fits a Telegram caption", all.every(x => cardText(x, 9999).length <= 1024));

console.log(`review: ${ok} passed, ${bad} failed (${all.length} real tweets to review in ${ys.length} years)`);
process.exit(bad ? 1 : 0);
