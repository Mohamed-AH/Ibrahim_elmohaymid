// The site's tweets pages (/tweets/, /tweets/<topic>/, /tweets/<Hijri year>/, /tweet/<id>/) built from a fixture tweets/ folder and
// media.json: only approved tweets, with the owner's wording and topics; text escaped, https links only; media from our host or a link to X.
//   Usage: node tests/tweets_check.mjs   (rebuilds dist/; run `node scripts/build.mjs` afterwards for a normal build)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), DIST = path.join(ROOT, "dist");
let ok = 0, bad = 0; const t = (n, c, info = "") => c ? ok++ : (bad++, console.log("  FAIL:", n, info));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tweets-"));
fs.mkdirSync(path.join(dir, "collected"));
const tw = (id, date, text, extra = {}) => ({ id, date, text, kind: "original", url: "https://x.com/njde8/status/" + id, likes: 1, retweets: 0, replies: 0, ...extra });
fs.writeFileSync(path.join(dir, "collected", "2026.json"), JSON.stringify([
  tw("2134763357903134866", "2026-12-20T21:30:21Z", "سطر أول <script>alert(1)</script>\nرابط: https://example.org/a?b=1، وhttp://insecure.example و javascript:alert(1)", { media: [{ type: "video", url: "https://pbs.twimg.com/amplify_video_thumb/1/img/p.jpg", video: "https://video.twimg.com/v/480.mp4", low: "https://video.twimg.com/v/320.mp4", dur: 97 }] }),
  tw("2134763357903134867", "2026-12-21T08:00:00Z", "لم تُعتمد بعد"),
  tw("2134763357903134868", "2026-12-21T09:00:00Z", "نص أصلي", { media: [{ type: "photo", url: "https://pbs.twimg.com/media/NOT-HOSTED.jpg" }] })]));
fs.writeFileSync(path.join(dir, "collected", "2020.json"), JSON.stringify([tw("1200000000000000001", "2020-02-01T08:00:00Z", "تغريدة بصورة", { media: [{ type: "photo", url: "https://pbs.twimg.com/media/A.jpg" }] })]));
fs.writeFileSync(path.join(dir, "collected", "2019.json"), JSON.stringify([tw("1100000000000000003", "2019-05-01T08:00:00Z", "نص فقط", { kind: "quote", quote: "https://x.com/i/status/1100000000000000000" })]));
fs.writeFileSync(path.join(dir, "approved.json"), JSON.stringify(["2134763357903134866", "2134763357903134868", "1200000000000000001", "1100000000000000003", "bad-id"]));
fs.writeFileSync(path.join(dir, "edits.json"), JSON.stringify({ "2134763357903134868": "نص بعد التعديل" }));
fs.writeFileSync(path.join(dir, "topic_edits.json"), JSON.stringify({ "1200000000000000001": ["fiqh", "../evil"] }));
fs.writeFileSync(path.join(dir, "topics.json"), JSON.stringify({ topics: [{ key: "aqeedah", t: "العقيدة والتوحيد" }, { key: "fiqh", t: "الفقه والأحكام" }], tags: { "1100000000000000003": ["aqeedah"], "1200000000000000001": ["aqeedah"] } }));
fs.writeFileSync(path.join(dir, "scores.json"), JSON.stringify({ "2134763357903134866": ["featured", 5, 0, 2026] }));
fs.writeFileSync(path.join(dir, "subjects.json"), JSON.stringify({ min: 1, subjects: [{ key: "links", t: "الروابط", w: ["رابط", "روابط"], series: ["kitab-ilm"] }, { key: "pics", t: "الصور", w: ["صور*"] }, { key: "aqeedah", t: "يتعارض مع موضوع", w: ["نص"] }, { key: "none", t: "لا شيء", w: ["كلمةغائبة"] }] }));
const media = {
  "https://video.twimg.com/v/480.mp4": { url: "https://media.mohaymid.com/tweets/aaaaaaaaaaaaaaaa.mp4" },
  "https://pbs.twimg.com/amplify_video_thumb/1/img/p.jpg": { url: "https://media.mohaymid.com/tweets/bbbbbbbbbbbbbbbb.jpg" },
  "https://pbs.twimg.com/media/A.jpg": { url: "https://media.mohaymid.com/tweets/cccccccccccccccc.jpg" },
};
fs.writeFileSync(path.join(dir, "media.json"), JSON.stringify(media));
const out = execFileSync("node", [path.join(ROOT, "scripts/build.mjs")], { env: { ...process.env, TWEETS_DIR: dir, MEDIA_JSON: path.join(dir, "media.json") }, encoding: "utf8" });
t("build reports what it published", /4 approved tweets published \(1 pictures or videos still link to X/.test(out), out);
const read = p => fs.existsSync(path.join(DIST, p)) ? fs.readFileSync(path.join(DIST, p), "utf8") : "";
const list = read("tweets/index.html"), one = read("tweet/2134763357903134866/index.html");
t("/tweets/ page: approved only", list.includes("تغريدات الشيخ") && list.includes("تغريدة بصورة") && list.includes("نص فقط") && !list.includes("لم تُعتمد بعد"));
t("the owner's wording is used", list.includes("نص بعد التعديل") && !list.includes("نص أصلي"));
t("a picture not copied yet links to X", read("tweet/2134763357903134868/index.html").includes("الصورة على إكس") && !/pbs\.twimg\.com/.test(list));
t("bad id left out", !fs.existsSync(path.join(DIST, "tweet/bad-id/index.html")));
t("text escaped", !/<script>alert/.test(list) && list.includes("&lt;script&gt;"));
t("https links linked, http and javascript: not", /<a href="https:\/\/example\.org\/a\?b=1"[^>]*rel="nofollow noopener noreferrer"/.test(one) && one.includes("</a>، وhttp://insecure.example") && !/href="javascript/.test(one), one.match(/<p>رابط.*?<\/p>/s)?.[0]);
t("our copies of the video", one.includes("https://media.mohaymid.com/tweets/aaaaaaaaaaaaaaaa.mp4") && one.includes('preload="none"'));
t("year pages (Hijri) and topic pages", ["tweets/1448/", "tweets/1441/", "tweets/1440/", "tweets/aqeedah/", "tweets/fiqh/"].every(p => fs.existsSync(path.join(DIST, p, "index.html"))) && list.includes('href="/tweets/fiqh/"'));
t("topic edits win over suggestions, unknown keys dropped", read("tweets/fiqh/index.html").includes("تغريدة بصورة") && !read("tweets/aqeedah/index.html").includes("تغريدة بصورة") && !fs.existsSync(path.join(DIST, "tweets/../evil")));
t("featured ones marked", /class="tw pick"/.test(list) && !/class="tw feat"/.test(list));
t("one tweet page: link to X, structured data", one.includes("https://x.com/njde8/status/2134763357903134866") && one.includes("SocialMediaPosting"));
t("quoted tweet linked", read("tweets/1440/index.html").includes("https://x.com/i/status/1100000000000000000"));
t("nav and footer link the tweets", read("index.html").includes('href="/tweets/"'));
t("in the tweets sitemap, with its date", read("sitemap-tweets.xml").includes("<loc>https://mohaymid.com/tweet/2134763357903134866/</loc><lastmod>2026-12-21</lastmod>") && read("sitemap.xml").includes("<sitemapindex") && read("sitemap.xml").includes("/sitemap-tweets.xml"), read("sitemap-tweets.xml").slice(0, 600));
t("short tweets not chosen: a page, out of the index", fs.existsSync(path.join(DIST, "tweet/1200000000000000001/index.html")) && !read("sitemap-tweets.xml").includes("/tweet/1200000000000000001/") && read("tweet/1200000000000000001/index.html").includes("noindex"));
const src = (list.match(/data-src="(\/data\/tw\.[0-9a-f]{10}\.json)"/) || [])[1] || "", data = src ? JSON.parse(read(src.slice(1)) || "{}") : {};
t("the browser's data file: the published cards only", data.tweets && data.tweets.length === 4 && !JSON.stringify(data).includes("لم تُعتمد بعد") && JSON.stringify(data).includes("نص بعد التعديل"), src);
t("tabs, search and «فائدة اليوم»", list.includes('class="tw-tabs"') && list.includes('id="tw-q"') && /class="tw-today" data-day="\d{4}-\d\d-\d\d"/.test(list));
t("a topic page has its filters", read("tweets/aqeedah/index.html").includes('id="tw-fy"') && read("tweets/aqeedah/index.html").includes('id="tw-fm"'));
t("a year page goes month by month", /class="tw-month" data-month="\d+"/.test(read("tweets/1441/index.html")));
t("a tweet page: newer or older, copy and share", /class="tw-pn"/.test(one) && one.includes("data-twshare") && one.includes("data-twcopy"));
t("the pages send their counts to /e", list.includes('<meta name="stats" content="/e">'));
t("the tweets folder stays out of dist", !fs.existsSync(path.join(DIST, "tweets/collected")) && !fs.existsSync(path.join(DIST, "data/tweets.json")));
const csp = read("_headers").match(/Content-Security-Policy: (.*)/)[1];
t("CSP: our media host for pictures and video", /img-src [^;]*https:\/\/media\.mohaymid\.com/.test(csp) && /media-src [^;]*https:\/\/media\.mohaymid\.com/.test(csp), csp);
{ /* the home page names the tweets (owner 2026-12-24: «the tweets page is not mentioned in the home page»): a chip, the count, the day's card */
  const home = read("index.html"), m = home.match(/<meta name="tw" content="(\/data\/twdays\.[0-9a-f]{10}\.json)" data-n="(\d+)"/);
  t("home: «تغريدات الشيخ» chip and the count in the hero, both to /tweets/", home.includes('<span>تغريدات الشيخ</span><small>٤</small>') && home.includes('<li><a href="/tweets/"><b>٤</b>تغريدة</a></li>'));
  t("home: «من تغريدات الشيخ» with the day's tweet, no copy/share buttons", /<h2>من تغريدات الشيخ<\/h2>/.test(home) && /<div id="home-tw" data-src="\/data\/twdays\.[0-9a-f]{10}\.json" data-day="\d{4}-\d\d-\d\d"><section class="tw-today"/.test(home)
    && !home.slice(home.indexOf('id="home-tw"'), home.indexOf("أحدث الدروس")).includes("data-twshare"));
  const days = m && JSON.parse(fs.readFileSync(path.join(DIST, m[1].slice(1)), "utf8")).days;
  t("home: the next 45 days' cards for the browser", m && m[2] === "4" && Object.keys(days).length === 45 && Object.values(days).every(h => h.startsWith('<section class="tw-today"') && !h.includes("<script")), m && m[0]);
}
{ /* search engines (owner 2026-12-24: «use the tweets for enhancing seo»): subject pages, one profile, tweets and lessons both ways */
  const sp = read("tweets/links/index.html");
  t("subject page: its tweets, an opening line, its lessons, a list for search engines", sp.includes("<title>الروابط: تغريدات الشيخ") && sp.includes("تغريدة واحدة كتبها") && sp.includes('data-subj="1"') && sp.includes("/series/kitab-ilm/")
    && sp.includes('"@type":"CollectionPage"') && sp.includes('"url":"https://mohaymid.com/tweet/2134763357903134866/"'), sp.match(/class="lede">[^<]*/));
  t("subject pages: a subject's key can't take a topic's, and an empty one gets no page", !fs.existsSync(path.join(DIST, "tweets/none/index.html")) && !read("tweets/aqeedah/index.html").includes("يتعارض مع موضوع"));
  t("subjects listed on /tweets/ and in the tweets sitemap", read("tweets/index.html").includes("تصفّح حسب المسألة") && read("tweets/index.html").includes('href="/tweets/links/"') && read("sitemap-tweets.xml").includes("/tweets/links/"));
  const tp = read("tweet/2134763357903134866/index.html");
  t("tweet page: one profile of the Sheikh, its subjects, the lessons", tp.includes('"author":{"@type":"Person","@id":"https://mohaymid.com/about/#person"') && tp.includes('"about":["الروابط"]') && tp.includes("مواضيع هذه التغريدة") && tp.includes("من دروس الشيخ في هذا الباب"));
  t("the same profile on the home page", read("index.html").includes('"@id":"https://mohaymid.com/about/#person"'));
  const sr = read("series/kitab-ilm/index.html"), meta = read("index.html").match(/data-ser="(\/data\/twser\.[0-9a-f]{10}\.json)"/);
  t("series page: «من تغريدات الشيخ في هذا الباب», and the same for the browser", sr.includes("من تغريدات الشيخ في هذا الباب") && sr.includes('href="/tweet/2134763357903134866/"') && meta
    && JSON.parse(fs.readFileSync(path.join(DIST, meta[1].slice(1)), "utf8"))["kitab-ilm"].includes("/tweets/links/"));
  t("the data file carries the subjects for the filters", (() => { const f = read("tweets/links/index.html").match(/data-src="(\/data\/tw\.[0-9a-f]{10}\.json)"/); const d = f && JSON.parse(fs.readFileSync(path.join(DIST, f[1].slice(1)), "utf8")); return d && d.subjects.some(x => x.key === "links") && d.tweets.some(x => (x.subj || []).includes("links")); })());
}
t("the browser leaves the tweets pages to full page loads", fs.readFileSync(path.join(ROOT, "site/js/app.js"), "utf8").includes("SERVER_ONLY"));
/* the other way («الكل إلا المستبعد»): every tweet offered for review shows, except the hidden ones; approved.json doesn't matter */
fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ mode: "hide" }));
fs.writeFileSync(path.join(dir, "hidden.json"), JSON.stringify(["1100000000000000003"]));
fs.writeFileSync(path.join(dir, "approved.json"), JSON.stringify([]));
fs.writeFileSync(path.join(dir, "scores.json"), JSON.stringify({ "2134763357903134866": ["featured", 5, 0, 2026], "2134763357903134867": ["archive", 1, 0, 2026], "1100000000000000003": ["featured", 3, 0, 2019], "1200000000000000001": ["reply", 0, 0, 2020] }));
const out2 = execFileSync("node", [path.join(ROOT, "scripts/build.mjs")], { env: { ...process.env, TWEETS_DIR: dir, MEDIA_JSON: path.join(dir, "media.json") }, encoding: "utf8" });
const list2 = read("tweets/index.html");
t("«الكل إلا المستبعد»: all offered but the hidden", /2 tweets published \(all but the hidden\)/.test(out2) && list2.includes("لم تُعتمد بعد") && !fs.existsSync(path.join(DIST, "tweet/1100000000000000003/index.html"))
  && !fs.existsSync(path.join(DIST, "tweet/1200000000000000001/index.html")), out2);

/* the media from the archive of his X media (tools/web_tweet_media.py -> tweets/xmedia.json, served at /x/ by worker/xmedia.js) */
{
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), "tweets-x-")); fs.mkdirSync(path.join(d2, "collected"));
  const P = u => "https://pbs.twimg.com/media/" + u;
  fs.writeFileSync(path.join(d2, "collected", "2024.json"), JSON.stringify([
    tw("1300000000000000001", "2024-01-01T08:00:00Z", "تغريدة فيها صورة من الأرشيف، نص طويل بما يكفي ليكون لها صفحة في الفهرس ونتائج البحث كذلك", { media: [{ type: "photo", url: P("P1.jpg") }] }),
    tw("1300000000000000002", "2024-01-02T08:00:00Z", "تغريدة فيها مقطع", { media: [{ type: "video", url: "https://pbs.twimg.com/ext_tw_video_thumb/7/pu/img/a.jpg", video: "https://video.twimg.com/ext_tw_video/7/pu/vid/640x360/mid.mp4", dur: 75 }] }),
    tw("1300000000000000003", "2024-01-03T08:00:00Z", "تغريدة مستبعدة فيها صورة", { media: [{ type: "photo", url: P("P2.jpg") }] }),
    tw("1300000000000000004", "2024-01-04T08:00:00Z", "تغريدة صورتها ليست في الأرشيف", { media: [{ type: "photo", url: P("P3.jpg") }] })]));
  fs.writeFileSync(path.join(d2, "settings.json"), JSON.stringify({ mode: "hide" }));
  fs.writeFileSync(path.join(d2, "hidden.json"), JSON.stringify(["1300000000000000003"]));
  fs.writeFileSync(path.join(d2, "scores.json"), JSON.stringify(Object.fromEntries(["1", "2", "3", "4"].map(n => ["130000000000000000" + n, ["featured", 5, 0, 2024]]))));
  fs.writeFileSync(path.join(d2, "topics.json"), JSON.stringify({ topics: [], tags: {} }));
  fs.writeFileSync(path.join(d2, "xmedia.json"), JSON.stringify({ m: {
    [P("P1.jpg")]: { s: "web/1300000000000000001/P1-640.jpg", l: "web/1300000000000000001/P1-1200.jpg", w: 2000, h: 1000 },
    "https://pbs.twimg.com/ext_tw_video_thumb/7/pu/img/a.jpg": { s: "web/1300000000000000002/7-thumb-640.jpg", l: "web/1300000000000000002/7-thumb-1200.jpg", w: 1280, h: 720,
      v: "media/1300000000000000002/7.mp4", vb: 20400000, lt: "web/1300000000000000002/7-light.mp4", lb: 8200000, d: 75 },
    [P("P2.jpg")]: { s: "web/1300000000000000003/P2-640.jpg", l: "web/1300000000000000003/P2-1200.jpg", w: 10, h: 10 },
    [P("P3.jpg")]: { s: "web/1/x\"><script>.jpg", l: "../../secret.jpg", w: 1, h: 1 } } }));
  const out3 = execFileSync("node", [path.join(ROOT, "scripts/build.mjs")], { env: { ...process.env, TWEETS_DIR: d2, MEDIA_JSON: path.join(dir, "media.json") }, encoding: "utf8" });
  t("archive media: build reports the files it serves", /3 tweets published.*1 pictures or videos still link to X.*6 files served from the archive/.test(out3), out3);
  const l3 = read("tweets/index.html"), p1 = read("tweet/1300000000000000001/index.html"), p2 = read("tweet/1300000000000000002/index.html");
  t("card: the 640 px picture with its shape", l3.includes('src="/x/web/1300000000000000001/P1-640.jpg" width="2000" height="1000"'), l3.match(/<img[^>]*P1[^>]*>/));
  t("card: video is its still picture + play, nothing loads", /<a class="tw-v" href="\/x\/web\/1300000000000000002\/7-light\.mp4" data-twv="\/x\/web\/1300000000000000002\/7-light\.mp4" data-poster="\/x\/web\/1300000000000000002\/7-thumb-1200\.jpg"/.test(l3) && l3.includes("7-thumb-640.jpg") && !/<video[^>]*7-light/.test(l3));
  t("tweet page: the 1200 px picture, og:image on the site", p1.includes('src="/x/web/1300000000000000001/P1-1200.jpg"') && p1.includes('property="og:image" content="https://mohaymid.com/x/web/1300000000000000001/P1-1200.jpg"'), p1.match(/og:image" content="[^"]*"/));
  t("tweet page: player plays the light copy, link to the better one with sizes", /<video controls preload="none" playsinline poster="\/x\/web\/1300000000000000002\/7-thumb-1200\.jpg" src="\/x\/web\/1300000000000000002\/7-light\.mp4" width="1280" height="720"/.test(p2)
    && p2.includes('href="/x/media/1300000000000000002/7.mp4"') && p2.includes("جودة أعلى") && p2.includes("ميغابايت") && /<figcaption>[\s\S]*?<\/svg> [^<]*·[^<]*ميغابايت/.test(p2), p2.match(/<figcaption>[\s\S]*?<\/figcaption>/));
  t("tweet page: VideoObject with the archived file, poster as og:image", p2.includes('"@type":"VideoObject"') && p2.includes('"contentUrl":"https://mohaymid.com/x/media/1300000000000000002/7.mp4"') && p2.includes('content="https://mohaymid.com/x/web/1300000000000000002/7-thumb-1200.jpg"'));
  const allow = JSON.parse(read("data/xallow.json"));
  t("xallow: the published tweets' files only", allow.length === 6 && allow.includes("web/1300000000000000002/7-light.mp4") && allow.includes("media/1300000000000000002/7.mp4") && !allow.some(x => x.includes("1300000000000000003")) && !allow.some(x => /secret|script/.test(x)), allow);
  t("bad paths in xmedia.json are not used: links to X", read("tweet/1300000000000000004/index.html").includes("الصورة على إكس") && !read("tweet/1300000000000000004/index.html").includes("secret"));
  const lines = read("data/tws.txt").trim().split("\n");
  t("tws.txt: topics line, then the published tweets only", lines[0].startsWith("#{") && lines.length === 4 && !lines.some(l => l.startsWith("1300000000000000003")) && lines.every((l, i) => !i || l.split("\t").length === 3));
  const { cleanTweets } = await import("../site/js/core.js");
  const twf = fs.readdirSync(path.join(DIST, "data")).find(f => /^tw\.[0-9a-f]{10}\.json$/.test(f)), c = cleanTweets(JSON.parse(read("data/" + twf)), /^(?!)/);
  const v = c.tweets.find(x => x.id === "1300000000000000002").media[0];
  t("the browser's data keeps the /x/ copies", v.src.endsWith("7-light.mp4") && v.hi.endsWith("/7.mp4") && v.sm.endsWith("7-thumb-640.jpg") && v.w === 1280 && v.mb === 8200000, v);
  t("cleanTweets refuses other paths", cleanTweets({ tweets: [{ id: "1300000000000000009", at: "2024-01-01T00:00:00Z", text: "x", media: [{ type: "photo", src: "/x/../a.jpg" }, { type: "photo", src: "/y/media/1/a.jpg" }] }] }, /^(?!)/).tweets[0].media.every(m => m.x));
  execFileSync("node", [path.join(ROOT, "scripts/build.mjs")], { encoding: "utf8" });   // leave dist/ as the real build
}
console.log(`tweets: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
