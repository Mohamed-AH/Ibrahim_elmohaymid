/* The tweets, read from this repo as on the sheikhmaher site: tweets/collected/<year>.json (tools/tweets_merge.py),
   tweets/scores.json (tools/tweets_score.py) and tweets/topics.json (tools/tweets_topics.py), on the branch BRANCH (default main).
   A new export only needs a commit, not a redeploy. Only tweets scored "featured" or "archive" are offered for review: short
   replies («آمين», «جزاك الله») and lesson announcements are left out, so the Sheikh reads fewer.
   Review order: the featured ones first, then the rest, newest first within each. */

import { X_FILE } from "../worker/xmedia.js";

export const REPO = "Mohamed-AH/ibrahim_elmohaymid";
const MEDIA_HOST = /^https:\/\/(pbs|video)\.twimg\.com\/[\w\-./]+(\?[\w=&.-]*)?$/;
const okUrl = u => (typeof u === "string" && MEDIA_HOST.test(u) ? u : "");

/* fetch one JSON file from the repo; a short cache keeps the page quick without hiding a new export for long */
export function repo(env, fetcher = fetch) {
  const base = env.TWEETS_BASE || `https://raw.githubusercontent.com/${REPO}/${env.BRANCH || "main"}/`;   // TWEETS_BASE: tests
  const memo = new Map();
  const get = path => {
    if (!memo.has(path)) memo.set(path, fetcher(base + path, { cf: { cacheTtl: 300, cacheEverything: true } }).then(async r => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }));
    return memo.get(path);
  };
  const api = {
    index: () => get("tweets/collected/index.json"),
    scores: () => get("tweets/scores.json"),
    topics: () => get("tweets/topics.json"),
    library: () => get("site/data/library.json"),   // lesson and series titles for «الإحصاءات»
    /* our copies of his X media in the private archive (tools/web_tweet_media.py); the page shows them through /x/ (review/worker.js),
       the bot uploads them to Telegram (review/bot.js). Missing file: X's own addresses, as before. */
    xmedia: () => get("tweets/xmedia.json").then(j => (j && j.m) || {}, () => ({})),
    /* the years that have tweets to review, newest first */
    async years() {
      const [idx, sc] = await Promise.all([api.index(), api.scores()]), n = {};
      for (const v of Object.values(sc)) if (v[0] === "featured" || v[0] === "archive") n[v[3]] = (n[v[3]] || 0) + 1;
      return idx.years.map(y => y.year).filter(y => n[y]).sort((a, b) => b - a).map(y => ({ year: y, count: n[y] }));
    },
    /* the tweets of one year offered for review, in review order, each with its suggested topics and flags */
    async year(y) {
      if (!Number.isInteger(y) || y < 2006 || y > 2100) return [];
      const [list, sc, tp, xm] = await Promise.all([get(`tweets/collected/${y}.json`), api.scores(), api.topics(), api.xmedia()]);
      return list.filter(t => sc[t.id] && (sc[t.id][0] === "featured" || sc[t.id][0] === "archive") && /^\d{5,25}$/.test(t.id))
        .map(t => tweet(t, sc[t.id], tp.tags[t.id], xm))
        .sort((a, b) => (b.feat - a.feat) || b.date.localeCompare(a.date));
    },
  };
  return api;
}

/* a path of the archive (tools/web_tweet_media.py) as the page asks for it: "/x/web/<post>/<name>.jpg", or "" */
export const xPath = p => (typeof p === "string" && X_FILE.test("/x/" + p) ? "/x/" + p : "");
const bytes = n => (Number.isInteger(n) && n > 0 ? n : 0);
/* our copy of one picture or video, from tweets/xmedia.json: sm the small picture (640 px), lg the large one; a video's src is the
   light copy when there is one (sb its size), hi the archived file (hb). Same choices as the site (scripts/build.mjs fromX). */
function ours(m, xm) {
  const x = xm && Object.prototype.hasOwnProperty.call(xm, m.url) ? xm[m.url] : null;
  if (!x || !xPath(x.l)) return {};
  const o = { sm: xPath(x.s) || xPath(x.l), lg: xPath(x.l) };
  if (m.type !== "video") return o;
  if (!xPath(x.v)) return {};
  const lt = xPath(x.lt) && bytes(x.lb) ? xPath(x.lt) : "";
  return { ...o, src: lt || xPath(x.v), sb: lt ? bytes(x.lb) : bytes(x.vb), hi: xPath(x.v), hb: bytes(x.vb) };
}

/* a tweet as the bot and the page get it: only what they show, media only from X's own hosts and our archive */
function tweet(t, s, sug, xm) {
  const media = (Array.isArray(t.media) ? t.media : []).map(m => m && m.type === "video" && okUrl(m.video)
    ? { type: "video", url: okUrl(m.url), video: okUrl(m.video), low: okUrl(m.low) || okUrl(m.video), dur: Number.isInteger(m.dur) ? m.dur : 0, ...ours(m, xm) }
    : m && okUrl(m.url) ? { type: "photo", url: okUrl(m.url), ...ours(m, xm) } : null).filter(Boolean);
  return { id: t.id, year: +t.date.slice(0, 4), date: t.date, text: String(t.text || ""), kind: t.kind, media,
    ...(t.replyTo ? { replyTo: String(t.replyTo) } : {}), ...(/^https:\/\/x\.com\/i\/status\/\d+$/.test(t.quote || "") ? { quote: t.quote } : {}),
    likes: +t.likes || 0, sug: Array.isArray(sug) ? sug : [], feat: s[0] === "featured" ? 1 : 0 };
}

/* X's small picture size (680 px), for previews on a slow connection */
export const smallPic = u => (okUrl(u) && /^https:\/\/pbs\.twimg\.com\//.test(u) && !u.includes("?") ? u + "?name=small" : okUrl(u));

/* Hijri years a Gregorian year spans, for labels: 2021 -> "١٤٤٢–١٤٤٣ هـ" */
export function hijriSpan(y) {
  try {
    const f = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { timeZone: "UTC", year: "numeric" });
    const a = f.format(new Date(Date.UTC(y, 0, 1))).replace(/\s*هـ$/, ""), b = f.format(new Date(Date.UTC(y, 11, 31))).replace(/\s*هـ$/, "");
    return (a === b ? a : `${a}–${b}`) + " هـ";
  } catch { return ""; }
}
