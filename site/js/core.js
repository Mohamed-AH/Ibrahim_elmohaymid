/* Shared by the browser app and the Node pre-renderer: constants, helpers, data model. No DOM access here. */
import { ICONS, BRANDS } from "./icons.js";

/* Absolute base for link previews (og:image/og:url), canonical links and the sitemap: the site's domain (bought 2026-10-05).
   SITE_URL in the build environment overrides it. */
export const SITE = ((typeof process !== "undefined" && process.env && process.env.SITE_URL) || "https://mohaymid.com").replace(/\/$/, "");
export const NAME = "الشيخ د. إبراهيم بن صالح المحيميد";
export const NAME_FULL = `${NAME} حفظه الله`;
export const OFFICIAL_PRE = "الموقع الرسمي لفضيلة الشيخ الدكتور";   // the owner, 2026-12-04
export const FULL_NAME = "إبراهيم بن صالح المحيميد";
export const ROLE = "";   // the team's wording for his posts, when supplied
export const OFFICIAL_NAME = `${OFFICIAL_PRE} ${FULL_NAME}`;
export const SHORT_NAME = "المحيميد";   // the name under the home-screen icon (manifest short_name, apple-mobile-web-app-title in shell.html)
export const YT_CHANNEL = "https://www.youtube.com/channel/UCfrMyVMyuIGMiGBzs98rYRw";
export const TG_CHANNEL = "https://t.me/mohaymid";
export const TG_CHANNEL_2 = "https://t.me/alnfjeizpzofcj";
export const TG_CHANNEL_3 = "https://t.me/Ibrahim_elmohaymid_cours";
/* The Sheikh's accounts, as the official channel lists them in its posts. k = icon (BRANDS in icons.js, or a Lucide name), s = short label. */
export const LINKS = [
  { t: "قناة الشيخ الرسمية على تيليجرام", s: "تيليجرام", k: "telegram", h: TG_CHANNEL },
  { t: "قناة تسجيلات الدروس", s: "التسجيلات", k: "telegram", h: TG_CHANNEL_2 },
  { t: "القناة الثانية لتسجيلات الدروس", s: "التسجيلات ٢", k: "telegram", h: TG_CHANNEL_3 },
  { t: "قناة يوتيوب", s: "يوتيوب", k: "youtube", h: YT_CHANNEL },
  { t: "حساب الشيخ على إكس (تويتر)", s: "إكس", k: "x-twitter", h: "https://x.com/njde8" },   // the owner, 2026-12-04
  { t: "حساب الشيخ على تيك توك", s: "تيك توك", k: "tiktok", h: "https://www.tiktok.com/@njde8388nt3" },   // «هذا حساب الشيخ» (official channel, 2026-10)
  { t: "حساب الشيخ على إنستغرام", s: "إنستغرام", k: "instagram", h: "https://www.instagram.com/ibrrahimmohaymid" },   // «حساب الشيخ الجديد» (2023-12)
  { t: "قناة الشيخ على واتساب", s: "واتساب", k: "whatsapp", h: "https://whatsapp.com/channel/0029VbBhjfi3WHTbGhVJGr2j" },   // (2025-11)
];
/* «تواصل معنا»: the form at /contact/ posts to the Worker (worker/contact.js), which mails it to the team. Its answers, by error code. */
export const CONTACT_MSG = {
  sent: "وصلت رسالتك، جزاك الله خيرًا. سيصلك الرد على بريدك إن شاء الله.",
  name: "اكتب اسمك.", email: "اكتب بريدًا إلكترونيًا صحيحًا ليصلك الرد عليه.", message: "الرسالة قصيرة جدًا، اكتب سؤالك أو ملاحظتك.",
  busy: "أرسلت عدة رسائل في وقت قصير، حاول بعد دقيقة.", net: "تعذّر الاتصال، تحقق من الإنترنت ثم أعد المحاولة.",
  fail: "تعذّر إرسال الرسالة الآن، حاول لاحقًا.",
};

/* ───────── Site structure ─────────  Every series belongs to one section (series.sec). Books are their own collection. */
export const SECTIONS = [
  { id: "tafsir",   title: "التفسير",          icon: "book-marked",  desc: "مجالس التفسير الموضوعي لآيات الذكر الحكيم ودروس في التفسير." },
  { id: "hadith",   title: "الحديث",           icon: "library-big",  desc: "التعليق على كتب الحديث: مختصر صحيح البخاري ومسند العشرة المبشرين بالجنة وعمدة الأحكام واللؤلؤ والمرجان ورياض الصالحين وغيرها." },
  { id: "aqeedah",  title: "العقيدة",          icon: "book-open",    desc: "التعليق على كتب العقيدة: رسائل الإمام محمد بن عبد الوهاب وأصول اعتقاد أهل السنة للالكائي وغيرها، والرد على الخوارج." },
  { id: "fiqh",     title: "الفقه",            icon: "file-text",    desc: "دروس في الفقه وأحكامه." },
  { id: "sira",     title: "السيرة",           icon: "compass",      desc: "دروس السيرة النبوية." },
  { id: "africa",   title: "دروس أفريقيا",     icon: "globe",        desc: "دروس الشيخ ومحاضراته في أفريقيا ولطلاب العلم فيها: مركز المهاجرين والأنصار بمدغشقر، والسنغال، وموريتانيا، وغينيا، ودروس مترجمة إلى الفرنسية." },
  { id: "khutab",   title: "الخطب",            icon: "scroll-text",  desc: "خطب الجمعة والمناسبات." },
  { id: "lectures", title: "المحاضرات",        icon: "mic-vocal",    desc: "محاضرات وكلمات وفوائد وتوجيهات، والدورات العلمية." },
  { id: "duroos",   title: "الدروس المرئية",   icon: "video",        desc: "الدروس المرئية من قناة الشيخ على يوتيوب." },
  { id: "books",    title: "الكتب",            icon: "book-open",    desc: "مؤلفات الشيخ ورسائله وتفريغات دروسه، للقراءة والتحميل." },
];
const UNIT = {};   // numbered-lesson label per series
/* a series' own description on its page (else its section's) */
const SERIES_DESC = {
  madagascar: "دروس الشيخ لطلاب مركز المهاجرين والأنصار بمدغشقر، مع الترجمة إلى اللغة الملغاشية.",
  "juz-amma": "مجالس التفسير الموضوعي لجزء عم لطلاب مركز المهاجرين والأنصار بمدغشقر، مع الترجمة إلى اللغة الملغاشية.",
  fr: "دروس الشيخ مع الترجمة إلى اللغة الفرنسية.",
  "af-lectures": "محاضرات الشيخ وكلماته في أفريقيا ولأهلها: موريتانيا وغينيا والجزائر وغيرها، ومشاهداته في الدعوة إلى التوحيد هناك.",
  "af-qawaid-4": "التعليق على القواعد الأربع بمسجد الإمام مالك في داكار، مع الترجمة إلى اللغة الولوفية.",   // «Traduction par le frère Majid Abou Al-Qassim» in each post
  "bulugh-es": "مجالس كتاب النكاح من بلوغ المرام، مع الترجمة إلى اللغة الإسبانية.",
};
/* Series covers: a fixed colour per series (COVER) or one from the palette by position. All pass AA with white text. */
export const COVER = {};
export const COVER_PALETTE = ["#1e2d5c", "#a63f17", "#1f6b4a", "#7a4a12", "#3b2a63", "#8c2f39", "#0f4c5c", "#5a3d1e", "#2d4a7a"];   // indigo, terracotta, palm green, ochre
export const PAGE = 60;

/* ───────── Data (filled by init) ─────────  lookup tables have no prototype: "__proto__" is not an id */
export const state = { DB: null, bio: null, ann: [], articles: [], tweets: [], tweetTopics: [], tweetSubjects: [] };
export const byId = Object.create(null), seriesById = Object.create(null), secById = Object.create(null);

/* Make our own R2 copy (tools/mirror_media.py -> data/media.json) the primary link and keep the original as src_alt / url_alt.
   The build applies this once and writes the merged library to dist/, so browsers never download the (large) manifest. */
export function applyMedia(lib = {}, media = null) {
  const mm = media && typeof media === "object" ? media : null;
  if (!mm) return lib;
  const mine = u => { const m = Object.prototype.hasOwnProperty.call(mm, u) ? mm[u] : null; return m && typeof m.url === "string" && m.url.startsWith("https://") ? m.url : ""; };
  return { ...lib,
    lessons: (lib.lessons || []).map(l => {
      if (l.src) return mine(l.src) ? { ...l, src: mine(l.src), src_alt: l.src } : l;
      const k = l.tg || (safeYt(l.yt) ? "https://www.youtube.com/watch?v=" + l.yt : "");   // Telegram post, or the video the audio came from
      const u = k && mine(k); if (!u) return l;   // audio fetched by tools/fetch_audio.py / fetch_video_audio.py: play ours, keep the source link
      const d = mm[k].duration; return { ...l, src: u, duration: l.duration || (Number.isInteger(d) && d > 0 ? d : 0) };
    }),
    books: (lib.books || []).map(b => ({ ...b, files: b.files.map(f => mine(f.url) ? { ...f, url: mine(f.url), url_alt: f.url } : f) })) };
}

/* Library files that add to library.json (lessons imported from other sources, e.g. data/makkah.json). */
export const mergeLibraries = (...libs) => libs.filter(Boolean).reduce((a, b) => ({ ...a, ...b, series: [...(a.series || []), ...(b.series || [])], lessons: [...(a.lessons || []), ...(b.lessons || [])], books: [...(a.books || []), ...(b.books || [])] }), {});

export function init(cat, lib = {}, bio = null, media = null, articles = null) {
  lib = applyMedia(lib, media);
  SECTIONS.forEach(s => secById[s.id] = s);
  const DB = {
    series: [...cat.series, ...(lib.series || [])].map(s => ({ ...s, sec: s.sec || "duroos", unit: s.unit || UNIT[s.id], description: s.description || SERIES_DESC[s.id] })),
    lessons: [...cat.lessons, ...(lib.lessons || [])].map((l, o) => ({ ...l, kind: l.kind || "video", date: l.date || "", duration: l.duration || 0, o })),
    books: lib.books || [], bookGroups: Array.isArray(lib.bookGroups) ? lib.bookGroups : [], updated: cat.updated,
  };
  DB.series.forEach(s => seriesById[s.id] = s);
  DB.lessons = DB.lessons.filter(l => seriesById[l.series]).sort((a, b) => b.date.localeCompare(a.date) || a.o - b.o);   // dated newest-first, undated last
  DB.lessons.forEach(l => byId[l.id] = l);
  /* a video that is the same session as an audio lesson (build_catalogue.py "audio"): each lesson page links to the other */
  DB.lessons.forEach(l => {
    if (l.kind !== "video") return;
    const a = typeof l.audio === "string" ? byId[l.audio] : null;
    if (a && a.kind === "audio") { if (!safeYt(a.yt)) a.yt = l.id; } else delete l.audio;   // its audio lesson is not published
  });
  /* the same title more than once in a series («مجلس من دروس مركز المهاجرين والأنصار بمدغشقر» ×100): tell them apart by their
     number, else their date (not a re-post's date), and by their order (oldest first) among those still alike */
  const groups = new Map();
  DB.lessons.forEach(l => { const k = l.series + "\u0000" + dg(l.title); groups.set(k, [...(groups.get(k) || []), l]); });
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.forEach(l => l.dis = l.n != null ? `${seriesById[l.series].unit || "الدرس"} ${fmtNum(l.n)}` : l.pd ? "" : dayOf(l));
    const seen = new Map(), same = new Map();
    g.forEach(l => same.set(l.dis, (same.get(l.dis) || 0) + 1));
    g.slice().reverse().forEach(l => { if (same.get(l.dis) < 2) return; const k = (seen.get(l.dis) || 0) + 1; seen.set(l.dis, k);
      l.dis2 = (l.dis ? l.dis + "، " : "") + "التسجيل " + fmtNum(k); });
    g.forEach(l => { if (l.dis2) l.dis = l.dis2; delete l.dis2; });
  }
  DB.series.forEach(s => {   // uniform per-series stats, whatever the source
    const ls = DB.lessons.filter(l => l.series === s.id), ds = ls.map(l => l.date).filter(Boolean).sort();
    s.count = ls.length; s.seconds = ls.every(l => l.duration) ? ls.reduce((a, l) => a + l.duration, 0) : 0; s.first = ds[0] || ""; s.last = ds[ds.length - 1] || "";
  });
  DB.series = DB.series.filter(s => s.count > 0);
  state.DB = DB;
  state.articles = cleanArticles(articles); for (const k of Object.keys(articleById)) delete articleById[k]; state.articles.forEach(a => articleById[a.id] = a);   // the Sheikh's articles (data/articles.json)
  state.bio = bio && typeof bio === "object" && (bio.summary || (Array.isArray(bio.sections) && bio.sections.length)) ? bio : null;   // optional: supplied by the Sheikh's team
  return DB;
}

/* ───────── Helpers ───────── */
export const ic = (n, s = 20, cls = "") => `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[n] || ""}</svg>`;
/* An account's icon: a filled brand mark, or a Lucide icon for the rest. */
export const brand = (n, s = 22) => BRANDS[n] ? `<svg class="ic brand" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="${BRANDS[n]}"/></svg>` : ic(n, s);
/* The accounts as round icon links (footer, drawer). The full name is the accessible name and the tooltip. */
export const socials = (cls = "") => `<ul class="soc ${cls}" role="list">${LINKS.map(x => `<li><a href="${x.h}" target="_blank" rel="noopener" aria-label="${x.t.includes(x.s) ? x.t : x.s + ": " + x.t}" title="${x.t}" data-k="${x.k}"><span class="soc-i">${brand(x.k, 21)}</span><span class="soc-t">${x.s}</span></a></li>`).join("")}</ul>`;
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Arabic-insensitive search: drop tashkeel/tatweel, unify alef/ya/ta-marbuta, Arabic digits -> latin
export const norm = s => String(s || "").toLowerCase()
  .replace(/[ً-ٰٟـ]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/داوود/g, "داود")
  .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
const nf = new Intl.NumberFormat("ar-EG", { useGrouping: false });
export const fmtNum = n => nf.format(n);
/* A counted noun in correct Arabic: «درس واحد», «درسان», «٣ دروس», «١١ درسًا», «١٠٠ درس» (by the number's last two digits). */
export const NOUNS = {
  lesson: ["درس واحد", "درسان", "دروس", "درسًا", "درس"], series: ["سلسلة واحدة", "سلسلتان", "سلاسل", "سلسلة", "سلسلة"],
  result: ["نتيجة واحدة", "نتيجتان", "نتائج", "نتيجة", "نتيجة"], hour: ["ساعة واحدة", "ساعتان", "ساعات", "ساعة", "ساعة"],
  item: ["مادة واحدة", "مادتان", "مواد", "مادة", "مادة"], book: ["كتاب واحد", "كتابان", "كتب", "كتابًا", "كتاب"],
  article: ["مقال واحد", "مقالان", "مقالات", "مقالًا", "مقال"], file: ["ملف واحد", "ملفان", "ملفات", "ملفًا", "ملف"],
  tweet: ["تغريدة واحدة", "تغريدتان", "تغريدات", "تغريدةً", "تغريدة"],
};
export const counted = (n, noun) => {
  const [one, two, few, many, sing] = NOUNS[noun], r = n % 100;
  if (n === 1) return one; if (n === 2) return two;
  return `${fmtNum(n)} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : sing}`;
};
// Dates are shown in the Hijri (Umm al-Qura) calendar only. Input: YYYY-MM-DD.
const HIJRI = "ar-SA-u-ca-islamic-umalqura-nu-arab";
const hijriFull = new Intl.DateTimeFormat(HIJRI, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const hijriYear = new Intl.DateTimeFormat(HIJRI, { year: "numeric", timeZone: "UTC" });
const at = d => new Date(d + "T12:00:00Z");
export const fmtDate = d => d ? hijriFull.format(at(d)) : "";
export const HM = ["محرم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"];
// `hd` = Hijri date taken from the source ("1433-3-2", "1427-3" or just "1426"); otherwise convert the Gregorian `date`.
const fmtHijri = hd => { const [y, m, d] = hd.split("-").map(Number); return [d ? fmtNum(d) : "", m ? HM[m - 1] : "", fmtNum(y), "هـ"].filter(Boolean).join(" "); };
export const ldate = l => l.hd ? fmtHijri(l.hd) : l.date ? (l.pd ? "تاريخ النشر: " : "") + fmtDate(l.date) : "";   // pd: a re-post, the date is the post's (owner 2026-12-17)
const dayOf = l => l.hd ? fmtHijri(l.hd) : l.date ? fmtDate(l.date) : "";
export const fmtYear = d => d ? hijriYear.format(at(d)).replace(/\s*هـ$/, "") : "";
export const dur = s => { if (!s) return ""; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
export const isoDur = s => s ? `PT${Math.floor(s / 3600)}H${Math.floor(s % 3600 / 60)}M${s % 60}S` : "";
export const hours = s => { const h = Math.round(s / 3600); return h ? counted(h, "hour") : ""; };
export const dg = s => String(s ?? "").replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);   // Arabic-Indic digits for titles from any source

/* ───────── Input sanitising ─────────  Everything that comes from the user (search boxes, URL) or from data files goes through these. */
export const MAXQ = 100, MAXTOKENS = 8;
// strip invisible/bidi-control characters (RLO tricks etc.) and control chars; keep ZWNJ/ZWJ used in Persian/Urdu
export const cleanQuery = s => String(s ?? "").normalize("NFC")
  .replace(/[­؜​‎‏‪-‮⁠-⁯﻿]/g, "")
  .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim()
  .slice(0, MAXQ).split(" ").slice(0, MAXTOKENS).join(" ");
export const safeDecode = s => { try { return decodeURIComponent(s); } catch { return ""; } };   // malformed %-sequences must not crash routing
export const oneOf = (v, allowed, dflt = "") => allowed.includes(v) ? v : dflt;                   // whitelist URL parameters
export const safeUrl = u => { try { const x = new URL(String(u)); return x.protocol === "https:" ? x.href : "#"; } catch { return "#"; } };   // https only: no javascript:/data:
export const safeYt = id => /^[\w-]{11}$/.test(String(id)) ? String(id) : "";                       // YouTube ids are exactly 11 chars
export const safeLang = l => /^[a-z]{2,3}$/.test(String(l)) ? String(l) : "";
export const jsonLd = o => JSON.stringify(o).replace(/</g, "\\u003c");                              // safe inside <script type="application/ld+json">

/* ───────── Model helpers ───────── */
export const kindIcon = l => l.kind === "audio" ? "headphones" : "video";
export const useLabel = l => l.kind === "video" && l.n != null && l.series !== "misc";   // YouTube titles are long; show "المجلس N" instead
export const label = l => `${seriesById[l.series].unit || "الدرس"} ${fmtNum(l.n)}`;
const tagged = l => l.dis ? `${dg(l.title)} (${l.dis})` : dg(l.title);   // a title repeated in its series carries its number or date
export const mainTitle = (l, withBook = true) => useLabel(l) ? `${label(l)}${withBook && l.section ? " — " + l.section : ""}` : tagged(l);
export const fullTitle = l => { const s = seriesById[l.series]; return useLabel(l) ? `${label(l)} — ${s.title}` : s.ordered ? `${tagged(l)} — ${s.title}` : tagged(l); };
export const secOfSeries = s => secById[s.sec] || secById.duroos;
export const secOfLesson = l => secOfSeries(seriesById[l.series]);
export const seriesOrder = (a, b) => (a.n ?? 1e9) - (b.n ?? 1e9) || (a.o - b.o);
export const lang = () => "";
export const thumb = id => `https://i.ytimg.com/vi/${safeYt(id)}/mqdefault.jpg`;
/* the mark: an arch of the arcade (riwaq) with a smaller arch inside and a star at its keystone. Kept under its old name. */
export const STAR = `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M7 37V18a13 13 0 0 1 26 0v19"/><path d="M13 37V20a7 7 0 0 1 14 0v17"/><path d="M4 37h32"/></g><path d="M20 3l1.6 3.4L25 8l-3.4 1.6L20 13l-1.6-3.4L15 8l3.4-1.6z" fill="currentColor"/></svg>`;

export function match(l, q) {
  if (!q) return true;
  const s = seriesById[l.series];
  const hay = l._h || (l._h = norm(`${l.title} ${s.title} ${secOfSeries(s).title} ${l.section || ""} ${l.n != null ? "المجلس الدرس " + l.n : ""} ${fmtYear(l.date)}`));
  return norm(q).split(/\s+/).filter(Boolean).every(t => hay.includes(t));
}

const seriesIn = id => state.DB.series.filter(s => s.sec === id);
export const sectionCount = id => id === "books" ? state.DB.books.length : state.DB.lessons.filter(l => secOfLesson(l).id === id).length;
export const visible = () => SECTIONS.filter(s => sectionCount(s.id) > 0);
export const isFlat = secId => seriesIn(secId).length === 1;   // a section with one series has no page of its own: it links to that series

/* ───────── URLs (real paths, root-relative) ───────── */
export const href = {
  tweets: () => "/tweets/", tweetYear: y => `/tweets/${encodeURIComponent(y)}/`, tweetTopic: k => `/tweets/${encodeURIComponent(k)}/`, tweet: id => `/tweet/${encodeURIComponent(id)}/`,
  schedule: () => "/schedule/", home: () => "/", library: () => "/library/", books: () => "/books/", articles: () => "/articles/", article: id => `/article/${encodeURIComponent(id)}/`, about: () => "/about/", announcements: () => "/announcements/", documents: () => "/tazkiyat/", contact: () => "/contact/",
  series: id => `/series/${encodeURIComponent(id)}/`,
  lesson: id => `/lesson/${encodeURIComponent(id)}/`,
  search: (qs = "") => "/search/" + qs,
  section: sec => sec.id === "books" ? "/books/" : isFlat(sec.id) ? href.series(seriesIn(sec.id)[0].id) : `/section/${encodeURIComponent(sec.id)}/`,
};
export { seriesIn };

/* The weekly lesson schedule (from the team's «جدول…» poster, when there is one). day: 0 = Saturday … 6 = Friday, -1 = daily;
   series: the series on the site; match: picks one mosque's lessons inside a shared series. Empty: no schedule page. */
export const SCHEDULE = { title: "", year: "", from: "", items: [] };

/* ───────── The Sheikh's articles ─────────  data/articles.json (tools/import_writings.py, from his signed posts in the official channel)
   -> { articles: [{ id, title, body, date, tg?, source? }] }, newest first. Everything is whitelisted and length-capped; the body is
   plain text, one line = one paragraph (parseBody). Nothing here is HTML. */
export const articleById = Object.create(null);
const CLIP = (v, n) => String(v ?? "").normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
  .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
export function cleanArticles(raw) {
  const given = raw && typeof raw === "object" && Array.isArray(raw.articles) ? raw.articles : [], seen = new Set(), out = [];
  for (const x of given) {
    if (!x || typeof x !== "object" || !/^[a-z0-9][a-z0-9-]{1,59}$/.test(String(x.id)) || seen.has(x.id)) continue;
    const title = CLIP(x.title, 200).replace(/\n/g, " "), body = CLIP(x.body, 20000);
    if (!title || !body) continue;
    seen.add(x.id);
    const source = CLIP(x.source, 300).replace(/\n/g, " "), tg = /^https:\/\/t\.me\/[A-Za-z0-9_]{4,32}\/\d+$/.test(String(x.tg)) ? String(x.tg) : "";
    out.push({ id: x.id, title, body, ...(/^\d{4}-\d\d-\d\d$/.test(String(x.date)) ? { date: String(x.date) } : {}), ...(source ? { source } : {}), ...(tg ? { tg } : {}) });
  }
  return out;
}
/* body text -> paragraphs (blank lines ignored) */
export const parseBody = text => String(text ?? "").split("\n").map(l => l.trim()).filter(Boolean);

/* ───────── The Sheikh's X tweets that he approved ─────────  scripts/build.mjs reads them from tweets/ (as on the sheikhmaher
   site: tweets/collected/<year>.json, and tweets/approved.json written by the review Worker) and passes { tweets: [{ id, at, text, topics,
   feat, quote?, media: [{ type: "photo", src, sm?, w?, h? } | { type: "video", src, poster, dur, sm?, hi?, hb?, mb?, w?, h? } | { type, x: true }
   (not copied yet: link to X)] }]. src/poster: 1200 px picture (or the light video), sm: 640 px, hi: the archived video when src
   is its light copy, mb/hb: their bytes, w/h: the picture's own size (for its shape before it loads).
   topics: [{ key, t }] }. Everything is whitelisted again here; the text is plain (one line = one paragraph). */
export const tweetById = Object.create(null);
const hijriYMD = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
/* [Hijri year, month 1-12, day] of a YYYY-MM-DD day (Umm al-Qura) */
export const hijriParts = day => { const p = Object.fromEntries(hijriYMD.formatToParts(new Date(day + "T12:00:00Z")).map(x => [x.type, x.value])); return [parseInt(p.year, 10) || 0, parseInt(p.month, 10) || 0, parseInt(p.day, 10) || 0]; };
/* a day number (days since 1970 in Riyadh): «فائدة اليوم» changes with it, the same for every visitor that day */
export const dayNo = (day = todayRiyadh()) => Math.floor(Date.parse(day + "T00:00:00Z") / 86400e3);
/* tweets search: norm() plus the common prefixes (و ف ب ك ل، ال) taken off each word, so «والصلاة» finds «الصلاة» and «صلاة» */
export const twStem = w => { w = norm(w); for (const p of ["وال", "فال", "بال", "كال", "لل", "ال"]) if (w.startsWith(p) && w.length - p.length >= 2) return w.slice(p.length); return /^[وفبل]/.test(w) && w.length > 3 ? w.slice(1) : w; };
export const twTerms = q => cleanQuery(q).split(/\s+/).map(twStem).filter(w => w.length > 1).slice(0, 8);
export const riyadhDay = iso => new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 10);
/* Subject pages (tweets/subjects.json, for search engines and readers: «الصلاة», «رمضان والصيام», «الدعوة في غينيا» …): a tweet
   is on a subject's page when one of its words, stemmed as the search does (twStem), is one of the subject's words. "صوف*" is a
   word that starts so; "يوم عرفه" two words in a row. Used by scripts/build.mjs; the browser gets the result (subj) in the data. */
export function twSubjects(text, subjects) {
  const raw = norm(String(text || "").replace(/https?:\/\/\S+|@\w+/g, " ")).split(/[^\u0621-\u064Aa-z0-9]+/).filter(Boolean), st = raw.map(twStem), st2 = st.map(x => /^[وف]/.test(x) ? x : twStem(x));   // st2: «وبمدغشقر»
  const lines = [" " + raw.join(" ") + " ", " " + st.join(" ") + " "], has = w => raw.includes(w) || st.includes(w) || st2.includes(w);
  const hit = w0 => { const w = norm(w0); return w.endsWith("*") ? [raw, st, st2].some(l => l.some(x => x.startsWith(w.slice(0, -1))))
    : w.includes(" ") ? lines[0].includes(" " + w + " ") || lines[1].includes(" " + w.split(" ").map(twStem).join(" ") + " ") : has(w); };
  return subjects.filter(sb => sb.w.some(hit)).map(sb => sb.key);
}
export const TW_SUBJECT_MIN = 8;   // a subject with fewer tweets gets no page
/* our copies of his X media, served by the Worker from the private archive bucket (worker/xmedia.js; tools/web_tweet_media.py) */
export const X_PATH = /^\/x\/(?:media|web)\/\d{1,25}\/[A-Za-z0-9_-]{1,80}\.(?:jpg|jpeg|png|webp|gif|mp4)$/;
export function cleanTweets(raw, mediaOk = /^https:\/\/media\.mohaymid\.com\//) {
  const given = raw && typeof raw === "object" && Array.isArray(raw.tweets) ? raw.tweets : [], seen = new Set(), out = [];
  const topics = (raw && Array.isArray(raw.topics) ? raw.topics : []).filter(x => x && /^[a-z]{2,20}$/.test(x.key) && typeof x.t === "string").map(x => ({ key: x.key, t: CLIP(x.t, 60) }));
  const keys = new Set(topics.map(x => x.key));
  const subjects = (raw && Array.isArray(raw.subjects) ? raw.subjects : []).filter(x => x && /^[a-z]{2,20}$/.test(x.key) && !keys.has(x.key) && typeof x.t === "string")
    .map(x => ({ key: x.key, t: CLIP(x.t, 60), ...(typeof x.intro === "string" && x.intro ? { intro: CLIP(x.intro, 400) } : {}), series: (Array.isArray(x.series) ? x.series : []).filter(k => typeof k === "string" && /^[a-z0-9-]{1,40}$/.test(k)).slice(0, 8) }));
  const skeys = new Set(subjects.map(x => x.key));
  const url = u => typeof u === "string" && (mediaOk.test(u) || X_PATH.test(u)) && !/["'<>\s]/.test(u) ? u : "";
  const int = (v, max) => Number.isInteger(v) && v > 0 && v <= max ? v : 0, wh = m => int(m.w, 20000) && int(m.h, 20000) ? { w: m.w, h: m.h } : {};
  for (const x of given) {
    if (!x || typeof x !== "object" || !/^\d{5,25}$/.test(String(x.id)) || seen.has(String(x.id)) || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(x.at))) continue;
    const media = (Array.isArray(x.media) ? x.media : []).slice(0, 4).map(m => !m || (m.type !== "video" && m.type !== "photo") ? null : m.x === true ? { type: m.type, x: true }
      : m.type === "video" ? (url(m.src) && url(m.poster) ? { type: "video", src: url(m.src), poster: url(m.poster), dur: Number.isInteger(m.dur) && m.dur > 0 ? m.dur : 0,
          ...(url(m.sm) ? { sm: url(m.sm) } : {}), ...(url(m.hi) && m.hi !== m.src ? { hi: url(m.hi), ...(int(m.hb, 1e10) ? { hb: m.hb } : {}) } : {}), ...(int(m.mb, 1e10) ? { mb: m.mb } : {}), ...wh(m) } : { type: "video", x: true })
      : url(m.src) ? { type: "photo", src: url(m.src), ...(url(m.sm) ? { sm: url(m.sm) } : {}), ...wh(m) } : { type: "photo", x: true }).filter(Boolean);
    const text = CLIP(x.text, 5000);
    if (!text && !media.length) continue;
    seen.add(String(x.id));
    const day = riyadhDay(x.at), quote = /^https:\/\/x\.com\/i\/status\/\d{5,25}$/.test(String(x.quote)) ? String(x.quote) : "";
    const [hy, hm, hd] = hijriParts(day);
    out.push({ id: String(x.id), at: String(x.at), date: day, hy, hm, hd, text, media,
      topics: (Array.isArray(x.topics) ? x.topics : []).filter(k => keys.has(k)).slice(0, 3), subj: (Array.isArray(x.subj) ? x.subj : []).filter(k => skeys.has(k)).slice(0, 6), feat: x.feat === true, ...(x.daily === true ? { daily: true } : {}), ...(quote ? { quote } : {}) });
  }
  return { topics: topics.filter(k => out.some(t => t.topics.includes(k.key))), subjects: subjects.filter(k => out.filter(t => t.subj.includes(k.key)).length >= (Number.isInteger(raw.subjectMin) && raw.subjectMin > 0 ? raw.subjectMin : TW_SUBJECT_MIN)),
    tweets: out.sort((a, b) => b.at.localeCompare(a.at)) };
}
export function setTweets(raw, mediaOk) { const c = cleanTweets(raw, mediaOk); state.tweets = c.tweets; state.tweetTopics = c.topics; state.tweetSubjects = c.subjects; for (const k of Object.keys(tweetById)) delete tweetById[k]; state.tweets.forEach(t => tweetById[t.id] = t); return state.tweets; }
export const tweetYears = () => [...new Set(state.tweets.map(t => t.hy))].filter(Boolean).sort((a, b) => b - a);

/* Scholars' recommendations and written advice (files in site/docs/), when the team supplies them. Empty: no page. */
export const DOCS = { tazkiyat: [], wasaya: [] };
export const hasDocs = () => DOCS.tazkiyat.length + DOCS.wasaya.length > 0;
/* The contact form needs Email Routing on the site's own domain (docs/contact-form.md): off until there is one. */
export const CONTACT = false;

/* Announcement posters (site/data/announcements.json, written by tools/announce_bot.mjs). Only well-formed entries whose
   end date has not passed (Riyadh date) are kept, in the file's order (the bot moves them), drafts left out; the image must be
   one of ours under /ann/. */
export const todayRiyadh = (now = new Date()) => new Date(now.getTime() + 3 * 3600e3).toISOString().slice(0, 10);
export function setAnnouncements(list, day = todayRiyadh()) {
  state.ann = (Array.isArray(list) ? list : []).filter(a => a && typeof a.title === "string" && /^\/ann\/[0-9a-f]{16}\.(jpg|png|webp)$/.test(a.image)
    && a.draft !== true && (!a.until || (/^\d{4}-\d\d-\d\d$/.test(a.until) && a.until >= day)))   // in the file's order (set in the bot)
    .map(a => ({ id: String(a.id || "").replace(/[^0-9a-f]/g, "").slice(0, 16), title: a.title.slice(0, 160), image: a.image, until: a.until || "", pin: a.pin === true,
      thumb: a.image.replace(/^\/ann\/(\w+)\.\w+$/, "/ann/thumb/$1.webp"), w: Number.isInteger(a.w) && a.w > 0 ? a.w : 1131, h: Number.isInteger(a.h) && a.h > 0 ? a.h : 1600 }));
  return state.ann;
}

/* old hash URLs (#/watch/ID …) -> new paths, used to keep shared links alive */
export function hashToPath(hash) {
  const [path, qs] = String(hash).replace(/^#/, "").split("?");
  const [, a, b0] = path.split("/"), b = b0 ? safeDecode(b0).slice(0, 80) : "";
  if (!a) return "/";
  if (a === "series" && b) return href.series(b);
  if (a === "watch" && b) return href.lesson(b);
  if (a === "section" && b) return secById[b] ? href.section(secById[b]) : "/library/";
  if (a === "books" || a === "library") return `/${a}/`;
  if (a === "search" || a === "lessons") return "/search/" + (qs ? "?" + qs : "");
  return "/";
}
