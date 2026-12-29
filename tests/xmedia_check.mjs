/* worker/xmedia.js: /x/ (the tweets' media from the private archive bucket) and /api/tws (tweets in the library search), against
   fake ASSETS and R2 bindings.   Usage: node tests/xmedia_check.mjs
   Checks: only files listed in data/xallow.json are served (a hidden tweet's are not, nor a made-up or ../ path); videos answer
   Range requests with 206 and the right Content-Range; HEAD; no bucket -> 503; POST -> 405; the search finds every word with its
   prefix stemmed, ranks the chosen and the closest first, says how many match, and returns at most n cards. */
import w from "../worker/index.js";
import { _reset, rank } from "../worker/xmedia.js";

let bad = 0; const t = (n, c, info = "") => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", n, c ? "" : info); };
const VIDEO = new Uint8Array(1000).map((_, i) => i % 251), PIC = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const objs = { "archive/x/media/200/7.mp4": VIDEO, "archive/x/web/100/BIG-640.jpg": PIC, "archive/x/media/900/hidden.jpg": PIC };
const parseRange = h => { if (h && !h.get) return h; const v = h && h.get && h.get("range"); const m = v && /^bytes=(\d*)-(\d*)$/.exec(v); if (!m) return null;
  if (m[1] === "") return { suffix: +m[2] }; return m[2] === "" ? { offset: +m[1] } : { offset: +m[1], length: +m[2] - +m[1] + 1 }; };
const XMEDIA = {
  get: async (k, o = {}) => { const b = objs[k]; if (!b) return null; const r = parseRange(o.range);
    if (r && r.offset >= b.length) throw new Error("range not satisfiable");
    const part = !r ? b : r.suffix != null ? b.slice(b.length - r.suffix) : b.slice(r.offset, r.length != null ? r.offset + r.length : undefined);
    return { size: b.length, httpEtag: '"e1"', range: r || undefined, body: new Blob([part]).stream() }; },
  head: async k => objs[k] ? { size: objs[k].length, httpEtag: '"e1"' } : null };
const tws = ["#" + JSON.stringify({ topics: [{ key: "fiqh", t: "الفقه" }] }),
  ["1000000000000000001", "الصلاه عماد الدين", { id: "1000000000000000001", at: "2020-01-01T00:00:00Z", text: "الصلاة عماد الدين", topics: ["fiqh"] }],
  ["1000000000000000002", "فضل الصلاه في المسجد والصلاه جماعه", { id: "1000000000000000002", at: "2021-01-01T00:00:00Z", text: "فضل الصلاة في المسجد والصلاة جماعة", topics: [] }],
  ["1000000000000000003", "صلاه الليل", { id: "1000000000000000003", at: "2022-01-01T00:00:00Z", text: "صلاة الليل", topics: [], feat: true }],
  ["1000000000000000004", "الصيام جنه", { id: "1000000000000000004", at: "2023-01-01T00:00:00Z", text: "الصيام جنة", topics: [] }],
].map(x => typeof x === "string" ? x : `${x[0]}\t${x[1]}\t${JSON.stringify(x[2])}`).join("\n") + "\n";
const files = { "/data/xallow.json": JSON.stringify(["media/200/7.mp4", "web/100/BIG-640.jpg"]), "/data/tws.txt": tws };
const env = { XMEDIA, ASSETS: { fetch: async r => { const p = new URL(r.url).pathname; return files[p] != null ? new Response(files[p]) : new Response("asset " + p, { status: p.startsWith("/data/") ? 404 : 200 }); } } };
const get = (p, h = {}, e = env, method = "GET") => w.fetch(new Request("https://mohaymid.com" + p, { method, headers: h }), e, { waitUntil() {} });

let r = await get("/x/web/100/BIG-640.jpg");
t("a published picture: 200, JPEG, cached", r.status === 200 && r.headers.get("content-type") === "image/jpeg" && r.headers.get("content-length") === "6" && /max-age=\d+/.test(r.headers.get("cache-control")) && (await r.arrayBuffer()).byteLength === 6);
r = await get("/x/media/900/hidden.jpg"); t("a file not on the list (hidden tweet): 404", r.status === 404);
r = await get("/x/media/200/../900/hidden.jpg"); t("../ path: not served", r.status !== 200);
r = await get("/x/manifest.json"); t("the archive's list: 404", r.status === 404);
r = await get("/x/posts/merged_all.json"); t("the post files: 404", r.status === 404);
r = await get("/x/media/200/7.mp4", { range: "bytes=100-199" });
t("video Range: 206 + Content-Range", r.status === 206 && r.headers.get("content-range") === "bytes 100-199/1000" && r.headers.get("content-length") === "100" && r.headers.get("accept-ranges") === "bytes", [r.status, r.headers.get("content-range")]);
const part = new Uint8Array(await r.arrayBuffer()); t("video Range: the right bytes", part.length === 100 && part[0] === VIDEO[100] && part[99] === VIDEO[199]);
r = await get("/x/media/200/7.mp4", { range: "bytes=900-" }); t("open-ended range", r.status === 206 && r.headers.get("content-range") === "bytes 900-999/1000");
r = await get("/x/media/200/7.mp4", { range: "bytes=-10" }); t("suffix range", r.status === 206 && r.headers.get("content-range") === "bytes 990-999/1000");
r = await get("/x/media/200/7.mp4", { range: "bytes=5000-" }); t("range past the end: 416", r.status === 416);
r = await get("/x/media/200/7.mp4"); t("whole video: 200 video/mp4", r.status === 200 && r.headers.get("content-type") === "video/mp4" && r.headers.get("content-length") === "1000");
r = await get("/x/media/200/7.mp4", {}, env, "HEAD"); t("HEAD: size, no body", r.status === 200 && r.headers.get("content-length") === "1000" && (await r.text()) === "");
r = await get("/x/media/200/7.mp4", {}, env, "POST"); t("POST: 405", r.status === 405);
_reset(); r = await get("/x/media/200/7.mp4", {}, { ASSETS: env.ASSETS }); t("no bucket bound: 503", r.status === 503);
_reset(); r = await get("/x/media/200/7.mp4", {}, { ...env, ASSETS: { fetch: async () => new Response("", { status: 404 }) } }); t("no list (build without media): 404", r.status === 404);
_reset();

r = await get("/api/tws?q=" + encodeURIComponent("والصلاة"));
let j = await r.json();
t("search: stemmed word, count", r.status === 200 && j.n === 3 && j.tweets.length === 3, j);
t("search: chosen first, then the closest", j.tweets[0].id === "1000000000000000003" && j.tweets[1].id === "1000000000000000002", j.tweets.map(x => x.id));
t("search: topics for the cards", j.topics[0].key === "fiqh");
r = await get("/api/tws?q=" + encodeURIComponent("الصلاة المسجد")); j = await r.json(); t("search: every word must be there", j.n === 1 && j.tweets[0].id === "1000000000000000002");
r = await get("/api/tws?q=" + encodeURIComponent("صلاة") + "&n=1"); j = await r.json(); t("search: n limits the cards, not the count", j.n === 3 && j.tweets.length === 1);
r = await get("/api/tws?q=" + encodeURIComponent("كلمةغائبة")); j = await r.json(); t("search: nothing", j.n === 0 && j.tweets.length === 0);
r = await get("/api/tws?q="); j = await r.json(); t("search: no words", j.n === 0 && r.headers.get("content-type").startsWith("application/json"));
r = await get("/api/tws?q=x", {}, env, "POST"); t("search: POST 405", r.status === 405);
t("rank ties: newer first", rank([{ id: "11", nt: "اب", line: "" }, { id: "12", nt: "اب", line: "" }], ["اب"])[0].r.id === "12");
const fs = await import("node:fs"), wr = fs.readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
t("wrangler: XMEDIA bound to the archive bucket, routes run in the Worker", /"binding": "XMEDIA", "bucket_name": "almuhaymid-x-archive"/.test(wr) && wr.includes('"/x/*"') && wr.includes('"/api/tws"'));
console.log(bad ? `\n${bad} FAILED` : "\nall passed");
process.exit(bad ? 1 : 0);
