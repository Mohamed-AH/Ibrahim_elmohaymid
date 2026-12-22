/* The Sheikh's X posts: pure helpers shared by the import tool (tools/import_tweets.mjs), the review Worker (review/worker.js)
   and its tests. No I/O here.

   A post as the review database keeps it (table posts, review/schema.sql):
     { id, created: ISO UTC, year: Hijri year, text, kind: "text" | "photo" | "video", media: [...], quote: "" | URL, likes }
   media items:
     { type: "photo", src: pbs.twimg.com URL, w, h }
     { type: "video", poster: pbs.twimg.com URL, src: the mp4 for the site, low: the smallest mp4 (slow connections), dur: seconds }
   Only https URLs on X's own media hosts are kept, so nothing in the export can point the bot or the page anywhere else. */

const MEDIA_HOST = /^https:\/\/(pbs|video)\.twimg\.com\/[\w\-./]+(\?[\w=&.-]*)?$/;
export const mediaUrl = u => (typeof u === "string" && MEDIA_HOST.test(u) ? u : "");
export const ID = /^\d{5,25}$/;

/* "Fri Apr 27 20:33:24 +0000 2012" or "2016-06-24T12:06:22.000Z" -> "2012-04-27T20:33:24Z" ("" when it is not a date) */
export function isoDate(s) {
  const t = Date.parse(String(s || "").replace(/^\w{3} (\w{3}) (\d\d) ([\d:]{8}) \+0000 (\d{4})$/, "$1 $2 $4 $3 UTC"));
  return Number.isFinite(t) ? new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z") : "";
}

/* Hijri (Umm al-Qura) year of an ISO date, in Riyadh time */
let hy;
export function hijriYear(iso) {
  try { hy = hy || new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "Asia/Riyadh", year: "numeric" }); }
  catch { return 0; }
  return parseInt(hy.format(new Date(iso)), 10) || 0;
}

const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
/* the text as people read it on X: t.co links replaced by where they lead, the link to the post's own picture or video
   removed, HTML entities decoded, no control or direction-override characters */
export function cleanText(p) {
  let s = String(p.fullText || p.text || "");
  const ents = p.entities && Array.isArray(p.entities.urls) ? p.entities.urls : [];
  for (const u of ents) if (u && typeof u.url === "string" && typeof u.expanded_url === "string") s = s.split(u.url).join(/^https?:\/\//.test(u.expanded_url) ? u.expanded_url : u.url);
  const em = p.extendedEntities && Array.isArray(p.extendedEntities.media) ? p.extendedEntities.media : [];
  for (const m of em) if (m && typeof m.url === "string") s = s.split(m.url).join("");
  if (!em.length && Array.isArray(p.media) && p.media.length) s = s.replace(/\s*https:\/\/t\.co\/\w+\s*$/, "");   // older rows: the picture's own link ends the text
  return s.replace(/&(amp|lt|gt|quot|#39);/g, e => ENT[e])
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const mp4s = v => (Array.isArray(v && v.variants) ? v.variants : []).filter(x => x && x.contentType === "video/mp4" && mediaUrl(x.url))
  .map(x => ({ url: x.url, bitrate: +x.bitrate || 0 })).sort((a, b) => a.bitrate - b.bitrate);

/* the pictures and videos of a post, in order (from extendedEntities, else the export's flat media/videos lists) */
export function mediaOf(p) {
  const out = [], em = p.extendedEntities && Array.isArray(p.extendedEntities.media) ? p.extendedEntities.media : [];
  let vi = 0;
  const vids = Array.isArray(p.videos) ? p.videos : [];
  for (const m of em) {
    const src = mediaUrl(m && m.media_url_https), size = (m && m.original_info) || {};
    if (!src) continue;
    if (m.type === "photo") out.push({ type: "photo", src, w: +size.width || 0, h: +size.height || 0 });
    else {   // video or animated_gif
      const v = m.video_info ? { variants: (m.video_info.variants || []).map(x => ({ ...x, contentType: x.content_type || x.contentType })) } : vids[vi];
      vi++;
      const list = mp4s(v);
      if (!list.length) { out.push({ type: "photo", src, w: +size.width || 0, h: +size.height || 0 }); continue; }   // no playable file: keep the still
      const site = list.filter(x => x.bitrate <= 1100000).pop() || list[0];
      const ms = (m.video_info && m.video_info.duration_millis) || (vids[vi - 1] && vids[vi - 1].durationMillis) || 0;
      out.push({ type: "video", poster: src, src: site.url, low: list[0].url, dur: Math.round(ms / 1000), w: +size.width || 0, h: +size.height || 0 });
    }
  }
  if (!out.length) {   // older export rows: media = [thumbnail URLs], videos = [{ variants }]
    const flat = (Array.isArray(p.media) ? p.media : []).map(mediaUrl).filter(Boolean);
    flat.forEach((src, i) => {
      const v = /video_thumb|tweet_video_thumb/.test(src) ? vids[i] || vids[0] : null, list = mp4s(v);
      if (list.length) out.push({ type: "video", poster: src, src: (list.filter(x => x.bitrate <= 1100000).pop() || list[0]).url, low: list[0].url, dur: Math.round((v.durationMillis || 0) / 1000), w: 0, h: 0 });
      else out.push({ type: "photo", src, w: 0, h: 0 });
    });
  }
  return out.slice(0, 4);
}

/* an export row -> a review post, or null for a repost, a reply, or a row without text or media */
export function toPost(p) {
  if (!p || typeof p !== "object" || !ID.test(String(p.id))) return null;
  const text = cleanText(p);
  if (p.isRetweet || p.isReply || /^RT @/.test(text)) return null;   // his own posts only (replies to others stay out)
  const created = isoDate(p.createdAt), media = mediaOf(p);
  if (!created || (!text && !media.length)) return null;
  const q = p.quote && ID.test(String(p.quote.id)) ? `https://x.com/i/status/${p.quote.id}` : "";
  return { id: String(p.id), created, year: hijriYear(created), text: text.slice(0, 5000),
    kind: media.some(m => m.type === "video") ? "video" : media.length ? "photo" : "text", media, quote: q, likes: Math.max(0, +p.likeCount || 0) };
}

/* the smaller version of an X picture, for previews on a slow connection ("small" is 680 px on its long side) */
export const smallPic = u => mediaUrl(u) && /^https:\/\/pbs\.twimg\.com\//.test(u) && !u.includes("?") ? u + "?name=small" : mediaUrl(u);

/* SQL for D1 (wrangler d1 execute --file): new posts are added as "new"; a post already there keeps its decision and only its
   text and media are refreshed. One statement per post, so a file can be run again safely. */
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
export const upsertSql = p => `INSERT INTO posts (id, created, year, text, kind, media, quote, likes) VALUES (${q(p.id)}, ${q(p.created)}, ${p.year | 0}, ${q(p.text)}, ${q(p.kind)}, ${q(JSON.stringify(p.media))}, ${q(p.quote)}, ${p.likes | 0})`
  + " ON CONFLICT(id) DO UPDATE SET created = excluded.created, year = excluded.year, text = excluded.text, kind = excluded.kind, media = excluded.media, quote = excluded.quote, likes = excluded.likes;";

/* What the public site receives for one approved post (site/data/tweets.json). Hidden and unreviewed posts never get here. */
export const publicPost = p => ({ id: p.id, at: p.created, text: p.text, ...(p.quote ? { quote: p.quote } : {}),
  media: (typeof p.media === "string" ? JSON.parse(p.media || "[]") : p.media || []).map(m => m.type === "video"
    ? { type: "video", src: m.src, poster: m.poster, dur: m.dur | 0, w: m.w | 0, h: m.h | 0 } : { type: "photo", src: m.src, w: m.w | 0, h: m.h | 0 }) });
