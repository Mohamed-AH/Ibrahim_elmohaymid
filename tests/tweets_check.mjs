// The site's tweets pages (/tweets/, /tweets/<Hijri year>/, /tweet/<id>/) built from a fixture tweets.json and media.json:
// only posts whose pictures and videos are hosted are published, text is escaped, links are https only, the CSP lets our pictures in.
//   Usage: node tests/tweets_check.mjs   (rebuilds dist/; run `node scripts/build.mjs` afterwards for a normal build)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), DIST = path.join(ROOT, "dist");
let ok = 0, bad = 0; const t = (n, c, info = "") => c ? ok++ : (bad++, console.log("  FAIL:", n, info));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tweets-"));
const tweets = { tweets: [
  { id: "2134763357903134866", at: "2026-12-20T21:30:21Z", text: "سطر أول <script>alert(1)</script>\nرابط: https://example.org/a?b=1، وhttp://insecure.example و javascript:alert(1)", media: [{ type: "video", src: "https://video.twimg.com/v/480.mp4", poster: "https://pbs.twimg.com/amplify_video_thumb/1/img/p.jpg", dur: 97, w: 0, h: 0 }] },
  { id: "1200000000000000001", at: "2020-02-01T08:00:00Z", text: "تغريدة بصورة", media: [{ type: "photo", src: "https://pbs.twimg.com/media/A.jpg", w: 1280, h: 720 }] },
  { id: "1200000000000000002", at: "2020-02-02T08:00:00Z", text: "صورتها لم تُنسخ بعد", media: [{ type: "photo", src: "https://pbs.twimg.com/media/NOT-HOSTED.jpg", w: 10, h: 10 }] },
  { id: "1100000000000000003", at: "2019-05-01T08:00:00Z", text: "نص فقط", quote: "https://x.com/i/status/1100000000000000000" },
  { id: "bad-id", at: "2019-05-01T08:00:00Z", text: "مرفوضة" },
] };
const media = {
  "https://video.twimg.com/v/480.mp4": { url: "https://media.mohaymid.com/tweets/aaaaaaaaaaaaaaaa.mp4" },
  "https://pbs.twimg.com/amplify_video_thumb/1/img/p.jpg": { url: "https://media.mohaymid.com/tweets/bbbbbbbbbbbbbbbb.jpg" },
  "https://pbs.twimg.com/media/A.jpg": { url: "https://media.mohaymid.com/tweets/cccccccccccccccc.jpg" },
};
fs.writeFileSync(path.join(dir, "tweets.json"), JSON.stringify(tweets));
fs.writeFileSync(path.join(dir, "media.json"), JSON.stringify(media));
const out = execFileSync("node", [path.join(ROOT, "scripts/build.mjs")], { env: { ...process.env, TWEETS_JSON: path.join(dir, "tweets.json"), MEDIA_JSON: path.join(dir, "media.json") }, encoding: "utf8" });
t("build reports published and waiting", /3 approved tweets published, 2 wait/.test(out), out);
const read = p => fs.existsSync(path.join(DIST, p)) ? fs.readFileSync(path.join(DIST, p), "utf8") : "";
const list = read("tweets/index.html"), one = read("tweet/2134763357903134866/index.html");
t("/tweets/ page", list.includes("تغريدات الشيخ") && list.includes("تغريدة بصورة") && list.includes("نص فقط"));
t("a post whose picture is not hosted waits", !list.includes("صورتها لم تُنسخ") && !fs.existsSync(path.join(DIST, "tweet/1200000000000000002/index.html")));
t("bad id left out", !list.includes("مرفوضة"));
t("text escaped", !/<script>alert/.test(list) && list.includes("&lt;script&gt;"));
t("https links linked, http and javascript: not", /<a href="https:\/\/example\.org\/a\?b=1"[^>]*rel="nofollow noopener noreferrer"/.test(one) && one.includes("</a>، وhttp://insecure.example") && !/href="javascript/.test(one), one.match(/<p>رابط.*?<\/p>/s)?.[0]);
t("our copies, not X's", one.includes("https://media.mohaymid.com/tweets/aaaaaaaaaaaaaaaa.mp4") && !/twimg\.com\/(v|media|amplify)/.test(list) && list.includes('preload="none"'));
t("year pages (Hijri)", fs.existsSync(path.join(DIST, "tweets/1448/index.html")) && fs.existsSync(path.join(DIST, "tweets/1441/index.html")) && fs.existsSync(path.join(DIST, "tweets/1440/index.html")) && list.includes('href="/tweets/1448/"'));
t("one post page: its own date, link to X, structured data", one.includes("https://x.com/njde8/status/2134763357903134866") && one.includes("SocialMediaPosting"));
t("quoted post linked", read("tweets/1440/index.html").includes("https://x.com/i/status/1100000000000000000"));
t("nav and footer link the tweets", read("index.html").includes('href="/tweets/"'));
t("in the sitemap", read("sitemap.xml").includes("/tweet/1200000000000000001/"));
t("tweets.json stays out of dist", !fs.existsSync(path.join(DIST, "data/tweets.json")));
const csp = read("_headers").match(/Content-Security-Policy: (.*)/)[1];
t("CSP: our media host for pictures and video", /img-src [^;]*https:\/\/media\.mohaymid\.com/.test(csp) && /media-src [^;]*https:\/\/media\.mohaymid\.com/.test(csp), csp);
t("the browser leaves the tweets pages to full page loads", fs.readFileSync(path.join(ROOT, "site/js/app.js"), "utf8").includes("SERVER_ONLY"));
console.log(`tweets: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
