/* worker/contact.js (POST /contact, the contact form) against fake send_email + rate-limit bindings.   Usage: node tests/contact_check.mjs */
import w from "../worker/index.js";
import { contact, mime, validate } from "../worker/contact.js";
let bad = 0; const t = (n, c) => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", n); };
const sent = [];
class Message { constructor(from, to, raw) { Object.assign(this, { from, to, raw }); } }
const env = { CONTACT_TO: "owner@example.org", CONTACT: { send: async m => sent.push(m) }, ASSETS: { fetch: r => new Response("asset " + new URL(r.url).pathname) } };
const form = (o, h = {}) => new Request("https://yaljabri.com/contact", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://yaljabri.com", ...h }, body: new URLSearchParams(o) });
const good = { name: "عبد الله", email: "Visitor@Example.com", subject: "سؤال", message: "السلام عليكم، عندي سؤال عن درس الأمس.", t: String(Date.now() - 10000) };
const json = { accept: "application/json" };

let r = await contact(form(good, json), env, { Message }); t("valid -> 200 ok", r.status === 200 && (await r.json()).ok === true && sent.length === 1);
const m = sent[0], raw = m.raw;
t("from / to", m.from === "form@yaljabri.com" && m.to === "owner@example.org" && raw.includes("To: <owner@example.org>"));
t("reply-to the visitor (lower-cased)", /Reply-To: =\?UTF-8\?B\?[^?]+\?= <visitor@example.com>/.test(raw));
const body = new TextDecoder().decode(Uint8Array.from(atob(raw.split("\r\n\r\n")[1].replace(/\r\n/g, "")), c => c.charCodeAt(0)));
t("utf-8 body keeps the message", body.startsWith(good.message) && body.includes("الاسم: عبد الله"));
t("subject encoded", /Subject: =\?UTF-8\?B\?/.test(raw) && !/[؀-ۿ]/.test(raw.split("\r\n\r\n")[0]));

r = await contact(form(good), env, { Message }); t("no JS -> 303 /contact/sent/", r.status === 303 && r.headers.get("location") === "/contact/sent/");
r = await contact(form({ ...good, email: "x@y" }), env, { Message }); t("bad email -> /contact/error/?e=email", r.headers.get("location") === "/contact/error/?e=email");
r = await contact(form({ ...good, email: "a@b.com\r\nBcc: z@z.com" }, json), env, { Message }); t("header injection refused", (await r.json()).error === "email");
r = await contact(form({ ...good, name: "  " }, json), env, { Message }); t("empty name", (await r.json()).error === "name");
r = await contact(form({ ...good, message: "قصير" }, json), env, { Message }); t("short message", (await r.json()).error === "message");
const n = sent.length;
r = await contact(form({ ...good, website: "http://spam" }, json), env, { Message }); t("honeypot: ok but not sent", (await r.json()).ok && sent.length === n);
r = await contact(form({ ...good, t: String(Date.now() - 500) }, json), env, { Message }); t("too fast: ok but not sent", (await r.json()).ok && sent.length === n);
r = await contact(form(good, { ...json, origin: "https://evil.example" }), env, { Message }); t("other origin -> 403", r.status === 403 && sent.length === n);
r = await contact(form(good, json), { ...env, CONTACT_TO: "" }, { Message }); t("not set up -> fail, nothing sent", r.status === 400 && (await r.json()).error === "off");
r = await contact(form(good, json), { ...env, CONTACT_RL: { limit: async () => ({ success: false }) } }, { Message }); t("rate limited -> 429 busy", r.status === 429 && (await r.json()).error === "busy");
r = await contact(form(good, json), { ...env, CONTACT: { send: async () => { throw new Error("x"); } } }, { Message }); t("send error -> fail", (await r.json()).error === "send");
r = await contact(new Request("https://yaljabri.com/contact"), env); t("GET -> 405", r.status === 405);
r = await w.fetch(new Request("https://yaljabri.com/contact"), env); t("GET via index -> assets", (await r.text()) === "asset /contact");
const v = validate({ name: "أ‮ب\r\nس", email: "a@b.co", message: "x".repeat(6000) }).v;
t("cleans name, caps message", v.name === "أب س" && v.message.length === 5000);
t("long lines wrapped", mime({ v, to: "o@e.org" }).split("\r\n").every(l => l.length <= 998));
console.log(bad ? `${bad} FAILED` : "all contact checks passed"); process.exit(bad ? 1 : 0);
