/* Pure page renderers: every page is a function returning { html, title, description, path, jsonld, ... }.
   Used by scripts/build.mjs (pre-rendering to real static HTML) and by js/app.js (client-side navigation). */
import {
  SITE, NAME, NAME_FULL, OFFICIAL_PRE, FULL_NAME, ROLE, OFFICIAL_NAME, YT_CHANNEL, TG_CHANNEL, LINKS, CONTACT_MSG, socials, SECTIONS, COVER, COVER_PALETTE, PAGE, MAXQ,
  state, byId, seriesById, secById, ic, esc, fmtNum, counted, fmtYear, ldate, dur, isoDur, hours, dg, cleanQuery, oneOf, safeUrl, safeYt, safeLang, safeDecode, jsonLd,
  DOCS, hasDocs, CONTACT, SCHEDULE, articleById, tweetById, parseBody, brand, todayRiyadh, kindIcon, useLabel, label, mainTitle, fullTitle, secOfSeries, secOfLesson, seriesOrder, lang, thumb, STAR, match, sectionCount, visible, isFlat, seriesIn, href, fmtDate,
} from "./core.js";

const OG_DEFAULT = SITE + "/og/default.png";
const clip = (s, n) => { s = String(s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s\S*$/, "") + "…" : s; };

/* ───────── Components ───────── */
export const searchBox = (ph, v = "", id = "q", asForm = false) => {
  const inner = `<label class="sr-only" for="${id}">${esc(ph)}</label>${ic("search", 20)}<input id="${id}" name="q" type="search" placeholder="${esc(ph)}" value="${esc(v)}" autocomplete="off" enterkeyhint="search" maxlength="${MAXQ}" spellcheck="false">`;
  return asForm ? `<form class="search" role="search" action="/search/" method="get">${inner}</form>` : `<div class="search" role="search">${inner}</div>`;
};

/* A series' artwork: its colour, the star, its title and size. "mini" = colour and pattern only (beside a lesson title). */
export const coverColor = s => COVER[s.id] || COVER_PALETTE[Math.max(0, state.DB.series.indexOf(s)) % COVER_PALETTE.length];
export const art = (s, cls = "") => `<span class="art${cls ? " " + cls : ""}" style="--c:${coverColor(s)}" aria-hidden="true">${/\bmini\b/.test(cls) ? ""
  : `${STAR.replace("<svg", '<svg class="art-s"')}<span class="art-t">${esc(s.title)}</span><span class="art-n">${counted(s.count, "lesson")}</span>`}</span>`;

/* Our R2 copies download through the site's /dl/ route (worker/index.js), which saves them under the lesson title;
   anything else keeps the plain link. */
const dlLink = (src, title) => {
  const m = /\/audio\/([0-9a-f]{16})\.m4a$/.exec(String(src || ""));
  return m ? `<a class="btn" href="/dl/${m[1]}?n=${esc(encodeURIComponent(title))}" download>${ic("download", 17)} تحميل</a>`
           : `<a class="btn" href="${esc(safeUrl(src))}" download target="_blank" rel="noopener">${ic("download", 17)} تحميل</a>`;
};

export function seriesTile(s, i = 0) {
  return `<a class="stile" href="${href.series(s.id)}" style="--i:${i}" aria-label="${esc(s.title)}، ${counted(s.count, "lesson")}، ${secOfSeries(s).title}${hours(s.seconds) ? "، " + hours(s.seconds) : ""}">${art(s)}
    <span class="stile-m" aria-hidden="true"><span>${secOfSeries(s).title}</span>${hours(s.seconds) ? `<span>${hours(s.seconds)}</span>` : ""}</span></a>`;
}
export const tiles = (list, cls = "") => `<div class="stiles${cls ? " " + cls : ""}">${list.map(seriesTile).join("")}</div>`;

/* a lesson in a list of recent lessons: series artwork, title, series + date, length */
export function lessonCard(l, i = 0) {
  const s = seriesById[l.series];
  const heading = useLabel(l) ? `${s.title} — ${label(l)}${l.section ? "، " + l.section : ""}` : fullTitle(l);
  return `<a class="ep" href="${href.lesson(l.id)}" style="--i:${i}"${lang(l)}>${art(s, "mini")}
    <span class="tt"><span class="t">${esc(heading)}</span><span class="s">${esc(s.title)}${ldate(l) ? "، " + ldate(l) : ""}</span></span>
    ${l.duration ? `<span class="d">${dur(l.duration)}</span>` : ""}<span class="pb" aria-hidden="true">${ic(kindIcon(l) === "video" ? "video" : "play", 18)}</span></a>`;
}
export const eps = list => `<div class="eps">${list.map(lessonCard).join("")}</div>`;

export function row(l, opts = {}) {
  const s = seriesById[l.series];
  const sub = (opts.showSeries ? `${esc(s.title)}` : "") + (opts.showSeries && ldate(l) ? "، " : "") + ldate(l);
  const pg = opts.prog;   // this browser's listening progress {done, p} (series lists in the browser only)
  return `<a class="row${opts.now ? " now" : ""}${pg?.done ? " done" : ""}" href="${href.lesson(l.id)}" style="--i:${Math.min(opts.i || 0, 24)}"${opts.now ? ' aria-current="page"' : ""}${lang(l)}>
    <span class="no">${l.n != null ? fmtNum(l.n) : ic(opts.now ? "headphones" : kindIcon(l) === "video" ? "video" : "play", 17)}</span>
    <span class="tt"><span class="t">${esc(mainTitle(l, !opts.noSection))}</span><span class="s">${sub}${pg?.done ? `<span class="mk">${ic("circle-check", 14)} تم الاستماع</span>` : ""}</span></span>
    ${l.duration ? `<span class="d">${dur(l.duration)}</span>` : ""}${pg && !pg.done && pg.p > 0 ? `<span class="pgb" style="--p:${Math.round(Math.min(1, pg.p) * 100)}%" title="استمعت إلى جزء منه"></span>` : ""}</a>`;
}
const chip = (s, n, i = 0) => `<a class="chip" style="--i:${i}" href="${s.id === "articles" ? href.articles() : s.id === "tweets" ? href.tweets() : href.section(s)}">${ic(s.icon, 18)}<span>${s.title}</span><small>${fmtNum(n)}</small></a>`;
const tile = (s, n) => `<a class="tile" href="${href.section(s)}"><span class="tile-ic">${ic(s.icon, 24)}</span>
    <span class="tile-b"><strong>${s.title}</strong><span>${s.desc}</span></span><span class="tile-n">${fmtNum(n)}</span></a>`;
/* announcement posters: a strip on the home page, a grid on /announcements/ */
const poster = (a, i = 0, big = false) => `<figure class="poster" id="a-${a.id}" style="--i:${i}">
    <a class="poster-img" href="${big ? a.image : href.announcements() + "#a-" + a.id}"${big ? ' target="_blank" rel="noopener"' : ""}><img src="${big ? a.image : a.thumb}" alt="${esc(a.title)}" width="${a.w}" height="${a.h}" loading="lazy" decoding="async"></a>
    <figcaption><span class="t">${esc(a.title)}</span>${a.until ? `<span class="s">${ic("calendar", 14)} حتى ${fmtDate(a.until)}</span>` : ""}
    ${big ? `<a class="btn sm" href="${a.image}" download>${ic("download", 15)} تحميل الإعلان</a>` : ""}</figcaption></figure>`;
const head2 = (t, link) => `<div class="sec"><h2>${t}</h2>${link || ""}</div>`;
const more = (h, t) => `<a href="${h}">${t} ${ic("chevron-left", 15)}</a>`;

/* crumbs -> { html, ld } ; items: [{t, h?}] (last one has no href) */
function crumbs(items) {
  const all = [{ t: "الرئيسية", h: "/" }, ...items];
  const html = `<nav class="crumb" aria-label="مسار الصفحة">${all.map((x, i) => x.h && i < all.length - 1 ? `<a href="${x.h}">${esc(x.t)}</a>` : `<span${i === all.length - 1 ? ' aria-current="page"' : ""}>${esc(x.t)}</span>`).join(" / ")}</nav>`;
  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: all.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.t, ...(x.h && i < all.length - 1 ? { item: SITE + x.h } : {}) })) };
  return { html, ld };
}
/* a page = an optional full-width dark band (o.band) + the content in the page column (o.html) */
const mkPage = o => ({ status: 200, noindex: false, jsonld: [], image: OG_DEFAULT, ogType: "website", nav: "", wire: { t: "none" }, ...o,
  html: `${o.band ? `<div class="band${o.bandCls ? " " + o.bandCls : ""}">${o.band}</div>` : ""}<div class="wrap page">${o.html}</div>` });
const band = (inner, cls = "") => `<div class="wrap band-in${cls ? " " + cls : ""}">${inner}</div>`;
const SITE_SUFFIX = ` | الموقع الرسمي للشيخ ${NAME.replace(/^الشيخ /, "")}`;
const withSite = t => t + SITE_SUFFIX;
/* link previews (WhatsApp, Telegram, X): the page's own title; the site name comes from og:site_name */
export const ogTitle = p => p.title.endsWith(SITE_SUFFIX) ? p.title.slice(0, -SITE_SUFFIX.length) : p.title;

/* ───────── Pages ───────── */
function home() {
  const DB = state.DB, vis = visible();
  const top = DB.series.slice().sort((a, b) => b.count - a.count).slice(0, 8);
  const latest = DB.lessons.filter(l => l.date).slice(0, 8), f = latest[0], fs = f && seriesById[f.series];
  const bio = state.bio;
  const hours_ = Math.floor(DB.lessons.reduce((a, l) => a + (l.duration || 0), 0) / 36e4) * 100;
  const feat = f ? `<a class="feat" href="${href.lesson(f.id)}">${art(fs)}<span class="feat-b"><span class="k">أحدث درس${ldate(f) ? "، " + ldate(f) : ""}</span>
      <span class="ft">${esc(fullTitle(f))}</span>${f.duration ? `<span class="m">${ic("clock", 14)} ${dur(f.duration)}</span>` : ""}<span class="go">${ic("play", 17)} استمع الآن</span></span></a>` : "";
  const bandHtml = band(`<div class="hero-t">
      <h1 class="hero-h"><span class="pre">${OFFICIAL_PRE}</span> <span class="nm">${FULL_NAME}</span> <span class="hf">حفظه الله ورعاه</span></h1>
      ${ROLE ? `<p class="role">${ROLE}</p>` : ""}
      <p class="hero-p">مجالس الشيخ في التفسير والحديث والعقيدة، ومحاضراته وكلماته، ودروسه لطلاب العلم في أفريقيا، مرتّبة في سلاسل للاستماع والتحميل.</p>
      ${searchBox("ابحث عن درس أو كتاب أو باب…", "", "q", true)}
      <ul class="stats"><li><b>${fmtNum(DB.lessons.length)}</b>مادة صوتية</li><li><b>${fmtNum(DB.series.length)}</b>سلسلة علمية</li>${hours_ ? `<li><b>${fmtNum(hours_)}</b>ساعة وأكثر</li>` : ""}${DB.books.length ? `<li><b>${fmtNum(DB.books.length)}</b>${DB.books.length > 10 ? "كتابًا ورسالة" : "كتب ورسائل"}</li>` : ""}</ul></div>
    ${feat}`, "hero");
  const html = `
    <div id="dj-live"></div>
    <nav class="chips" aria-label="أقسام المكتبة">${vis.map((s, i) => chip(s, sectionCount(s.id), i)).join("")}${state.articles.length ? chip({ id: "articles", title: "مقالات الشيخ", icon: "file-text" }, state.articles.length, vis.length) : ""}${state.tweets.length ? chip({ id: "tweets", title: "تغريدات الشيخ", icon: "message-square-quote" }, state.tweets.length, vis.length + 1) : ""}</nav>
    ${SCHEDULE.items.length ? `${head2("جدول الدروس الأسبوعي", more(href.schedule(), "الجدول وإعلانه"))}${scheduleTable()}` : ""}
    ${state.ann.length ? `${head2("إعلانات الدروس", more(href.announcements(), "كل الإعلانات"))}<div class="posters strip">${state.ann.slice(0, 6).map((a, i) => poster(a, i)).join("")}</div>` : ""}
    ${hasDocs() ? `${head2("التزكيات والوصايا", more(href.documents(), "عرض الكل"))}<div class="posters strip">${docsHome()}</div>` : ""}
    ${bio ? `<section class="about-teaser" aria-labelledby="ab-h"><h2 id="ab-h">عن الشيخ</h2>${bio.summary ? `<p>${esc(bio.summary)}</p>` : ""}<a class="btn" href="${href.about()}">اقرأ المزيد ${ic("chevron-left", 16)}</a></section>` : ""}
    ${head2("السلاسل", more(href.library(), "كل الأقسام"))}${tiles(top)}
    ${state.articles.length ? `${head2("من مقالات الشيخ", more(href.articles(), "كل المقالات"))}<div class="acards">${state.articles.slice(0, 3).map((a, i) => articleCard(a, i)).join("")}</div>` : ""}
    ${state.tweets.length ? `${head2("من تغريدات الشيخ", more(href.tweets(), "كل التغريدات"))}<div class="tweets strip">${state.tweets.slice(0, 3).map((t, i) => tweetCard(t, i, 220)).join("")}</div>` : ""}
    ${head2("أحدث الدروس", more(href.search(), "الكل"))}${eps(latest)}`;
  return mkPage({
    nav: "home", path: "/", band: bandHtml, bandCls: "band-hero", html, wire: { t: "home" },
    title: `${OFFICIAL_NAME} حفظه الله — دروس ومحاضرات وكلمات`,
    description: `${OFFICIAL_NAME} حفظه الله: مجالسه في التفسير الموضوعي، والتعليق على مختصر صحيح البخاري ومسند الإمام أحمد وعمدة الأحكام ورسائل الإمام محمد بن عبد الوهاب، ومحاضراته وكلماته، للاستماع والتحميل.`,
    jsonld: [
      { "@context": "https://schema.org", "@type": "WebSite", name: OFFICIAL_NAME, alternateName: ["دروس الشيخ إبراهيم المحيميد", NAME_FULL], url: SITE + "/", inLanguage: "ar",
        potentialAction: { "@type": "SearchAction", target: `${SITE}/search/?q={search_term_string}`, "query-input": "required name=search_term_string" } },
      { "@context": "https://schema.org", "@type": "Person", name: FULL_NAME, alternateName: ["إبراهيم المحيميد", "الشيخ إبراهيم المحيميد", "الشيخ د. إبراهيم بن صالح المحيميد"], honorificPrefix: "الشيخ", url: SITE + "/", sameAs: LINKS.map(x => x.h) },
    ],
  });
}

const pageBand = (c, icon, title, lede, extra = "") => band(`${icon}<div class="pb-t">${c.html}<h1 class="page-h">${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ""}${extra}</div>`, "page-band");
const secIcon = sec => `<span class="sec-ic" aria-hidden="true">${ic(sec.icon, 34)}</span>`;

function library() {
  const c = crumbs([{ t: "الأقسام" }]);
  return mkPage({
    nav: "library", path: "/library/", wire: { t: "none" },
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("layout-grid", 34)}</span>`, "المكتبة", "اختر قسمًا لتصفّح سلاسله ودروسه."),
    html: `<div class="tiles">${visible().map(s => tile(s, sectionCount(s.id))).join("")}</div>`,
    title: withSite("المكتبة — أقسام الدروس والمحاضرات"), description: `أقسام موقع ${NAME_FULL}: ${visible().filter(s => s.id !== "books").map(s => s.title).join("، ")}.`, jsonld: [c.ld],
  });
}

function sectionPage(id) {
  const sec = secById[id], ser = sec ? seriesIn(id) : [];
  if (!sec || id === "books" || ser.length < 2) return null;     // flat sections link straight to their only series
  const items = state.DB.lessons.filter(l => secOfLesson(l).id === id), latest = items.filter(l => l.date).slice(0, 8);
  const c = crumbs([{ t: sec.title }]);
  return mkPage({
    nav: id, path: `/section/${id}/`,
    band: pageBand(c, secIcon(sec), sec.title, `${sec.desc} — ${counted(ser.length, "series")}، ${counted(items.length, "item")}`),
    html: `${head2("السلاسل")}${tiles(ser.slice().sort((a, b) => b.count - a.count), "grid")}
      ${latest.length ? `${head2("أحدث الدروس", more(href.search(`?sec=${id}`), "الكل"))}${eps(latest)}` : ""}`,
    title: withSite(`${sec.title} — ${counted(ser.length, "series")}`), description: clip(`${sec.desc} ${counted(ser.length, "series")} و${counted(items.length, "item")} من ${NAME_FULL}.`, 160),
    jsonld: [c.ld],
  });
}

/* series info (memoised) + list renderer shared by the static page and the client-side filters */
const _info = new Map();
export function seriesInfo(id) {
  if (_info.has(id)) return _info.get(id);
  const s = seriesById[id]; if (!s) return null;
  const all = state.DB.lessons.filter(l => l.series === id);
  const ordered = !!s.ordered || all.some(l => l.n != null);
  const when = l => l.date || String(l.o).padStart(8, "0"), first = {};
  all.forEach(l => { if (l.section && (!first[l.section] || when(l) < first[l.section])) first[l.section] = when(l); });
  const sections = Object.keys(first).sort((x, y) => first[x].localeCompare(first[y]));   // chronological: by when each book was first taught
  const o = { s, sec: secOfSeries(s), flat: isFlat(s.sec), all, ordered, sections, sib: all.slice().sort(ordered ? seriesOrder : (a, b) => (b.date || "").localeCompare(a.date || "") || a.o - b.o) };
  _info.set(id, o); return o;
}
/* the order a series is listened in: by lesson number when it has them, otherwise oldest first */
export const listenOrder = info => info.ordered ? info.sib : info.sib.slice().reverse();
export const SERIES_PAGE = 50;
const DIGITS = s => String(s).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
/* a query that is only a number ("١١١", "111") finds that lesson by its own number: the lesson's n, or a number written in its title
   as a whole (so ١١ does not find ١١١); never by its position in the list */
const numQuery = q => { const m = /^\s*(\d{1,4})\s*$/.exec(DIGITS(q || "")); return m ? +m[1] : null; };
const DATES = /\d{1,4}\s*[/\-.ا]\s*\d{1,2}\s*[/\-.ا]\s*\d{1,4}|\d{1,2}\s+\d{1,2}\s+1[34]\d\d|1[34]\d\d/g;   // ٥/٨/١٤٤٦, ت ٢٥ ٥ ١٤٤٨, years
const hasNum = (l, n) => l.n === n || (DIGITS(l.title).replace(DATES, " ").match(/\d+/g) || []).some(x => +x === n);
/* st: { q, sec, sort: new|old|num, only: ""|new|part, shown, prog: id -> {done, p} | undefined } -> the matching lessons and the first st.shown rows */
export function seriesList(info, st) {
  const n = numQuery(st.q), prog = st.prog || (() => undefined);
  let r = info.all.filter(l => (!st.sec || l.section === st.sec) && (n != null ? hasNum(l, n) : match(l, st.q)));
  if (st.only === "new") r = r.filter(l => { const p = prog(l.id); return !p || (!p.done && !p.p); });
  else if (st.only === "part") r = r.filter(l => { const p = prog(l.id); return p && !p.done && p.p > 0; });
  r = st.sort === "num" ? r.slice().sort(seriesOrder) : st.sort === "old" ? r.slice().reverse() : r;
  const shown = r.slice(0, st.shown || SERIES_PAGE);
  let html = "", last, k = 0;
  for (const l of shown) {
    if (st.sort === "num" && !st.sec && info.sections.length > 1 && l.section !== last) { last = l.section; html += `<h2 class="sect">${esc(l.section || "أخرى")}</h2>`; }
    html += row(l, { noSection: true, i: k++, prog: prog(l.id) });
  }
  return { count: r.length, items: r, more: r.length > shown.length,
    html: r.length ? `<div class="list cols">${html}</div>` : `<p class="empty">${st.only ? "لا توجد دروس بهذا الوصف." : "لا توجد نتائج."}</p>` };
}
export const moreBtn = (left) => `<button type="button" class="more" id="more">عرض المزيد (${fmtNum(left)})</button>`;

function seriesPage(id) {
  const info = seriesInfo(id); if (!info) return null;
  const { s, sec, flat, ordered, sections } = info;
  const st = { q: "", sec: "", sort: ordered ? "num" : "new" };
  const list = seriesList(info, st);
  const c = crumbs(flat ? [{ t: sec.title }] : [{ t: sec.title, h: href.section(sec) }, { t: s.title }]);
  const audio = info.all.some(l => l.src);
  const html = `
    ${audio ? `<div class="plays" id="plays" hidden><button type="button" class="btn pri" id="play-all">${ic("play", 17)} تشغيل السلسلة</button><button type="button" class="btn" id="resume" hidden></button></div>` : ""}
    <div class="bar sbar">${searchBox("ابحث داخل السلسلة: رقم الدرس أو الباب…")}
      <select id="sort" aria-label="الترتيب"><option value="new"${st.sort === "new" ? " selected" : ""}>الأحدث أولًا</option><option value="old">الأقدم أولًا</option>${ordered ? `<option value="num"${st.sort === "num" ? " selected" : ""}>بالترتيب (الأول فالأخير)</option>` : ""}</select>
      ${audio ? `<select id="only" aria-label="تصفية حسب الاستماع" hidden><option value="">كل الدروس</option><option value="new">لم أستمع إليها</option><option value="part">لم أكملها</option></select>` : ""}</div>
    ${sections.length > 1 ? `<div class="pill-row" id="secs" role="group" aria-label="تصفية حسب الكتاب"><button type="button" class="pill on" aria-pressed="true" data-s="">الكل</button>${sections.map(x => `<button type="button" class="pill" aria-pressed="false" data-s="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}
    <p class="count" id="count" role="status">${counted(list.count, "lesson")}</p><div id="out">${list.html}${list.more ? moreBtn(list.count - SERIES_PAGE) : ""}</div>
    ${list.more ? `<noscript>${seriesList(info, { ...st, shown: 1e9 }).html}</noscript>` : ""}`;   // visitors without scripts get the whole list; with scripts the browser never builds it, so big series stay light
  return mkPage({
    nav: s.sec, path: href.series(s.id), html, wire: { t: "series", id: s.id }, ogType: "website",
    band: pageBand(c, art(s, "big"), esc(s.title), `${esc(s.description || sec.desc)} — ${counted(s.count, "lesson")}${hours(s.seconds) ? "، " + hours(s.seconds) : ""}`,
      s.extra ? `<a class="btn" href="${esc(safeUrl(s.extra.url))}" target="_blank" rel="noopener">${ic("external-link", 17)} ${esc(s.extra.label)}</a>` : ""),
    title: withSite(`${s.title} — ${counted(s.count, "lesson")}`),
    description: clip(`${s.description ? s.description + " " : ""}${counted(s.count, "lesson")}${hours(s.seconds) ? " (" + hours(s.seconds) + ")" : ""} من ${sec.title} — ${NAME_FULL}.`, 160),
    jsonld: [c.ld, { "@context": "https://schema.org", "@type": "CollectionPage", name: s.title, url: SITE + href.series(s.id), inLanguage: "ar",
      mainEntity: { "@type": "ItemList", numberOfItems: info.sib.length, itemListElement: info.sib.map((l, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + href.lesson(l.id), name: fullTitle(l) })) } }],
  });
}

const MIME = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" };
const cbtn = (id, icon, label, size = 26, cls = "cb") => `<button type="button" class="${cls}" id="${id}" aria-label="${label}">${ic(icon, size)}</button>`;
export const SPEEDS = [1, 1.25, 1.5, 2];
export const speedLabel = v => fmtNum(v).replace("٫", ".") + "×";
function lessonPage(id) {
  const l = byId[id]; if (!l) return null;
  const info = seriesInfo(l.series), { s, sec, flat, sib } = info;
  const i = sib.findIndex(x => x.id === l.id), prev = sib[i - 1], next = sib[i + 1];
  const W = 12, win = sib.slice(Math.max(0, i - W), i + W + 1), title = fullTitle(l);
  const tg = l.tg ? safeUrl(l.tg) : "";
  /* hosted audio: a native <audio> for visitors without JavaScript, replaced by app.js with controls bound to the docked player */
  const player = l.kind === "audio" && !l.src
    ? `<div class="lp lp-tg"><p>${ic("headphones", 18)} هذا الدرس متاح الآن على قناة الشيخ في تيليجرام.</p>
         <a class="btn brass" id="tg-listen" href="${esc(tg)}" target="_blank" rel="noopener">${ic("external-link", 17)} استمع على تيليجرام</a></div>`
    : l.kind === "audio"
    ? `<div class="lp" id="lp" data-id="${esc(l.id)}">
         <audio id="aud" class="native" controls preload="none" src="${esc(safeUrl(l.src))}"${l.src_alt ? ` data-alt="${esc(safeUrl(l.src_alt))}"` : ""} aria-label="${esc(title)}"></audio>
         <div class="lp-ui"><input type="range" class="seek" id="lp-seek" min="0" max="${l.duration || 0}" value="0" step="1" aria-label="موضع التشغيل">
           <div class="times"><span id="lp-cur">0:00</span><span id="lp-dur">${dur(l.duration) || ""}</span></div>
           <div class="ctl">${cbtn("lp-fwd", "rotate-cw", "تقديم ١٥ ثانية")}${cbtn("lp-play", "play", "تشغيل", 28, "cb play")}${cbtn("lp-back", "rotate-ccw", "رجوع ١٥ ثانية")}
             <div class="speeds" role="group" aria-label="سرعة التشغيل">${SPEEDS.map(v => `<button type="button" data-v="${v}" class="${v === 1 ? "on" : ""}" aria-pressed="${v === 1}">${speedLabel(v)}</button>`).join("")}</div></div></div></div>`
    : `<div class="frame"><div class="player lite" data-yt="${safeYt(l.id)}"><img src="https://i.ytimg.com/vi/${safeYt(l.id)}/hqdefault.jpg" alt="" width="480" height="360"><button type="button" class="lite-play" aria-label="تشغيل الفيديو: ${esc(title)}"><i>${ic("play", 30)}</i></button></div></div>`;
  const ext = l.kind === "audio" && !l.src
    ? (tg ? `<a class="btn" href="${esc(tg)}" target="_blank" rel="noopener">${ic("external-link", 17)} المنشور على تيليجرام</a>` : "")
    : l.kind === "audio"
    ? dlLink(l.src, title) + (tg ? `<a class="btn" href="${esc(tg)}" target="_blank" rel="noopener">${ic("external-link", 17)} المنشور على تيليجرام</a>` : "")
      + (safeYt(l.yt) ? `<a class="btn" href="https://www.youtube.com/watch?v=${safeYt(l.yt)}" target="_blank" rel="noopener">${ic("external-link", 17)} مشاهدة على يوتيوب</a>` : "")
    : (l.audio && byId[l.audio] ? `<a class="btn" href="${href.lesson(l.audio)}">${ic("headphones", 17)} الاستماع إلى الدرس الصوتي</a>` : "")
      + `<a class="btn" href="https://www.youtube.com/watch?v=${safeYt(l.id)}" target="_blank" rel="noopener">${ic("external-link", 17)} فتح في يوتيوب</a>`;
  const c = crumbs(flat ? [{ t: sec.title, h: href.series(s.id) }, { t: title }] : [{ t: sec.title, h: href.section(sec) }, { t: s.title, h: href.series(s.id) }, { t: title }]);
  const bandHtml = band(`<a class="lart" href="${href.series(s.id)}" aria-label="${esc(s.title)}، ${counted(s.count, "lesson")}">${art(s, "big")}</a><div class="pb-t">${c.html}
      <h1 class="w-title"${lang(l)}>${esc(title)}</h1>
      <div class="w-meta">${l.section ? `<span>${esc(l.section)}</span>` : ""}${ldate(l) ? `<span>${ic("calendar", 15)}${ldate(l)}</span>` : ""}${l.duration ? `<span>${ic("clock", 15)}${dur(l.duration)}</span>` : ""}<span>${ic("list-music", 15)}الدرس ${fmtNum(i + 1)} من ${fmtNum(sib.length)}</span></div>
      ${useLabel(l) ? `<p class="orig">${esc(l.title)}</p>` : ""}${player}</div>`, "lesson-band");
  const html = `<div class="btns">
        ${prev ? `<a class="btn" rel="prev" href="${href.lesson(prev.id)}">${ic("chevron-left", 17, "flip")} السابق</a>` : `<span class="btn" aria-disabled="true">${ic("chevron-left", 17, "flip")} السابق</span>`}
        ${next ? `<a class="btn pri" id="next" rel="next" href="${href.lesson(next.id)}">التالي ${ic("chevron-left", 17)}</a>` : `<span class="btn pri" aria-disabled="true">التالي ${ic("chevron-left", 17)}</span>`}
        ${ext}<button type="button" class="btn" id="share">${ic("link", 17)} نسخ الرابط</button></div>
    <section class="side" aria-labelledby="side-h">${head2(`<span id="side-h">دروس السلسلة</span>`, more(href.series(s.id), `كل الدروس (${fmtNum(sib.length)})`))}
      <div class="list">${win.map(x => row(x, { now: x.id === l.id })).join("")}</div></section>`;
  const desc = clip(`${s.title}${ldate(l) ? "، " + ldate(l) : ""}. ${l.kind === "audio" ? "درس صوتي" : "درس مرئي"} لفضيلة ${NAME_FULL}، للاستماع والتحميل.`, 200);
  const ld = l.kind === "audio"
    ? !l.src ? { "@type": "AudioObject", url: tg }
    : { "@type": "AudioObject", contentUrl: safeUrl(l.src), encodingFormat: MIME[(l.src.split("?")[0].split(".").pop() || "").toLowerCase()] || "audio/mpeg" }
    : { "@type": "VideoObject", thumbnailUrl: [`https://i.ytimg.com/vi/${safeYt(l.id)}/hqdefault.jpg`], embedUrl: `https://www.youtube.com/embed/${safeYt(l.id)}` };
  const when = /^\d{4}-\d\d-\d\d$/.test(l.date || "") ? `${l.date}T00:00:00+03:00` : l.date;   // Google wants a full datetime with a zone; our dates are Riyadh days
  return mkPage({
    nav: s.sec, path: href.lesson(l.id), band: bandHtml, html, wire: { t: "lesson", id: l.id, next: next ? href.lesson(next.id) : "" }, ogType: "article",
    image: l.kind === "video" ? `https://i.ytimg.com/vi/${safeYt(l.id)}/hqdefault.jpg` : OG_DEFAULT,
    title: withSite(info.all.some(x => x !== l && clip(fullTitle(x), 90) === clip(title, 90)) ? title : clip(title, 90)), description: desc,   // long titles clipped, unless that makes two alike
    jsonld: [c.ld, { "@context": "https://schema.org", ...ld, name: title, description: desc, inLanguage: "ar",
      ...(l.date ? (l.kind === "video" ? { uploadDate: when } : l.pd ? { datePublished: when } : { dateCreated: when }) : {}), ...(l.duration ? { duration: isoDur(l.duration) } : {}),
      author: { "@type": "Person", name: FULL_NAME, url: SITE + (state.bio ? href.about() : "/") }, isPartOf: { "@type": "CreativeWorkSeries", name: s.title, url: SITE + href.series(s.id) } }],
  });
}

/* the next lesson after l in its series' listening order (oldest first, or by number) */
export const nextLesson = l => { const info = seriesInfo(l.series); if (!info) return null; const o = listenOrder(info); return o[o.indexOf(l) + 1] || null; };

/* search: client-side only (noindex); this is the shell, the results are painted by app.js */
export function searchResults(st) {
  const r0 = state.DB.lessons.filter(l => (!st.sec || secOfLesson(l).id === st.sec) && match(l, st.q));
  const r = st.sort === "old" ? r0.slice().reverse() : r0;
  return { count: r.length, more: r.length > st.shown,
    html: r.length ? `<div class="list cols">${r.slice(0, st.shown).map((l, i) => row(l, { showSeries: true, i })).join("")}</div>` : `<p class="empty">لا توجد نتائج مطابقة. جرّب كلمات أقل أو اكتب اسم الكتاب فقط.</p>` };
}
function searchPage(params) {
  const st = { q: cleanQuery(params.get("q")), sec: oneOf(params.get("sec"), SECTIONS.map(s => s.id)), sort: oneOf(params.get("sort"), ["new", "old"], "new"), shown: PAGE };
  const vis = visible().filter(s => s.id !== "books"), c = crumbs([{ t: "بحث" }]);
  return mkPage({
    nav: "search", path: "/search/", noindex: true, wire: { t: "search" },
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("search", 34)}</span>`, "البحث في المكتبة", ""),
    html: `
      <div class="bar">${searchBox("ابحث في كل الدروس والمحاضرات…", st.q)}
        <select id="sort" aria-label="الترتيب"><option value="new">الأحدث أولًا</option><option value="old"${st.sort === "old" ? " selected" : ""}>الأقدم أولًا</option></select></div>
      <div class="pill-row" id="secs" role="group" aria-label="تصفية حسب القسم"><button type="button" class="pill${st.sec ? "" : " on"}" aria-pressed="${!st.sec}" data-s="">الكل</button>${vis.map(s => `<button type="button" class="pill${st.sec === s.id ? " on" : ""}" aria-pressed="${st.sec === s.id}" data-s="${s.id}">${s.title}</button>`).join("")}</div>
      <p class="count" id="count" role="status"></p><div id="out"><noscript><p class="empty">البحث يحتاج إلى تفعيل جافاسكربت في المتصفح.</p></noscript></div>`,
    title: withSite("البحث في المكتبة"), description: `ابحث في دروس ومحاضرات وكلمات ${NAME_FULL}.`,
  });
}

/* Books, articles (PDF) and transcripts: data/writings.json -> tools/import_writings.py -> site/data/books.json; the PDFs are ours
   (tools/fetch_docs.py, R2) and open in the browser. Grouped by `bookGroups` (مؤلفات، مقالات، شروح، تفريغات), each group with its note. */
const fileLink = (k, x, multi) => {
  const t = multi ? x.label || "تحميل" : "قراءة وتحميل", kb = x.kb ? ` <small>${esc(x.kb)}</small>` : "";
  return `<a class="btn${multi ? " sm" : " pri"}" href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener"${safeLang(x.lang) ? ` lang="${safeLang(x.lang)}"` : ""} aria-label="${esc(`${t} — ${k.title} (PDF)`)}">${multi ? "" : ic("file-text", 16) + " "}${esc(t)}${kb}</a>`;
};
export const bookCard = (k, i) => {
  const f = k.files || [], multi = f.length > 1, c = COVER_PALETTE[(i * 5 + 1) % COVER_PALETTE.length];
  return `<article class="book" id="b-${esc(k.id || "")}" style="--i:${Math.min(i, 12)};--c:${c}"${safeLang(k.lang) ? ` lang="${safeLang(k.lang)}"` : ""}>
      <div class="cover" aria-hidden="true">${STAR.replace("<svg", '<svg class="cover-s"')}<span class="cover-t">${esc(dg(k.title))}</span>${multi ? `<span class="cover-n">${counted(f.length, "file")}</span>` : ""}</div>
      <div class="book-b"><h3>${esc(dg(k.title))}</h3>${k.desc ? `<p>${esc(k.desc)}</p>` : ""}${k.note ? `<p class="note">${esc(k.note)}</p>` : ""}
        <div class="btns${f.length > 3 ? " many" : ""}">${f.map(x => fileLink(k, x, multi)).join("")}</div></div></article>`;
};
function booksPage() {
  const DB = state.DB; if (!DB.books.length) return null;
  const groups = DB.bookGroups.map(g => ({ g: g.title, note: g.note || "", items: [] }));
  DB.books.forEach(k => { const g = k.group || "الكتب"; let e = groups.find(x => x.g === g); if (!e) groups.push(e = { g, note: "", items: [] }); e.items.push(k); });
  const c = crumbs([{ t: "الكتب" }]), n = state.articles.length;
  return mkPage({
    nav: "books", path: href.books(),
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("book-open", 34)}</span>`, "الكتب والرسائل", `${secById.books.desc} ${counted(DB.books.length, "book")}، بصيغة PDF.`),
    html: `${n ? `<a class="wr-link" href="${href.articles()}">${ic("file-text", 22)}<span><strong>مقالات الشيخ</strong><small>${counted(n, "article")} للقراءة على الموقع</small></span>${ic("chevron-left", 18)}</a>` : ""}
      ${groups.filter(g => g.items.length).map(g => `<section class="bk-group">${head2(esc(g.g))}${g.note ? `<p class="bk-note">${ic("info", 16)} ${esc(g.note)}</p>` : ""}<div class="books">${g.items.map(bookCard).join("")}</div></section>`).join("")}`,
    title: withSite(`الكتب والرسائل — ${counted(DB.books.length, "book")} للقراءة والتحميل`), description: `مؤلفات ${NAME_FULL} ومقالاته وشروحه وتفريغات دروسه، للقراءة والتحميل (PDF).`, jsonld: [c.ld],
  });
}

/* ───────── The Sheikh's articles (his signed posts in the official channel, data/articles.json) ───────── */
const excerpt = (a, n = 200) => clip(parseBody(a.body).join(" "), n);
const shareTo = (a) => { const url = SITE + href.article(a.id), e = encodeURIComponent;
  return [["whatsapp", "واتساب", `https://wa.me/?text=${e(a.title + "\n" + url)}`], ["telegram", "تيليجرام", `https://t.me/share/url?url=${e(url)}&text=${e(a.title)}`], ["x-twitter", "إكس", `https://x.com/intent/post?text=${e(a.title)}&url=${e(url)}`]]; };
export const articleCard = (a, i = 0, h = "h3") => `<a class="acard" style="--i:${Math.min(i, 12)}" href="${href.article(a.id)}"><${h}>${esc(dg(a.title))}</${h}><p>${esc(excerpt(a, 170))}</p>${a.date ? `<span class="d">${ic("calendar", 14)} ${fmtDate(a.date)}</span>` : ""}</a>`;
function articlesPage() {
  const list = state.articles; if (!list.length) return null;
  const c = crumbs([{ t: "المقالات" }]);
  return mkPage({
    nav: "articles", path: href.articles(),
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("file-text", 34)}</span>`, "مقالات الشيخ", `مقالات ${NAME_FULL} وتغريداته العلمية كما نشرتها قناته الرسمية، ${counted(list.length, "article")}.`),
    html: `${wtabs("articles")}<div class="acards">${list.map((a, i) => articleCard(a, i, "h2")).join("")}</div>${state.DB.books.length ? `<a class="wr-link" href="${href.books()}">${ic("book-open", 22)}<span><strong>الكتب والرسائل</strong><small>مؤلفات الشيخ ومقالاته المطولة وتفريغات دروسه بصيغة PDF</small></span>${ic("chevron-left", 18)}</a>` : ""}`,
    title: withSite("مقالات الشيخ"), description: `مقالات ${NAME_FULL} للقراءة: في التوحيد والسنة والرد على الخوارج والبدع، ومن رحلاته الدعوية في أفريقيا.`, jsonld: [c.ld],
  });
}
function articlePage(id) {
  const a = articleById[id]; if (!a) return null;
  const c = crumbs([{ t: "المقالات", h: href.articles() }, { t: a.title }]), url = SITE + href.article(a.id);
  const others = state.articles.filter(x => x.id !== a.id).slice(0, 3);
  const html = `<article class="essay" data-aid="${esc(a.id)}">
    <div class="essay-body">${parseBody(a.body).map(p => `<p>${esc(p)}</p>`).join("")}</div>
    <p class="essay-src">${a.source ? esc(a.source) + "، " : ""}${a.tg ? `<a href="${esc(a.tg)}" target="_blank" rel="noopener">نُشر في قناة الشيخ على تيليجرام</a>` : "نُشر في قناة الشيخ على تيليجرام"}${a.date ? ` في ${fmtDate(a.date)}` : ""}.</p>
    <div class="essay-tools"><div class="essay-share" role="group" aria-label="مشاركة المقال"><span>مشاركة:</span><button type="button" class="sh" data-share hidden aria-label="مشاركة" title="مشاركة" data-title="${esc(a.title)}">${ic("share-2", 20)}</button>${shareTo(a).map(([k, n, h]) => `<a class="sh" href="${esc(h)}" target="_blank" rel="noopener noreferrer" aria-label="مشاركة على ${n}" title="${n}">${brand(k, 20)}</a>`).join("")}</div>
      <div class="essay-acts"><button type="button" class="btn sm" data-copy>${ic("link", 15)} نسخ الرابط</button><button type="button" class="btn sm" data-print>${ic("printer", 15)} طباعة</button><span class="muted" id="essay-msg" role="status"></span></div></div>
  </article>
  ${others.length ? `<section class="essay-more">${head2("مقالات أخرى", more(href.articles(), "كل المقالات"))}<div class="acards">${others.map((a, i) => articleCard(a, i)).join("")}</div></section>` : ""}`;
  return mkPage({
    nav: "articles", path: href.article(a.id), wire: { t: "article" }, ogType: "article",
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("file-text", 34)}</span>`, esc(dg(a.title)), `${NAME_FULL}${a.date ? "، " + fmtDate(a.date) : ""}`),
    html, title: withSite(a.title), description: excerpt(a, 160),
    jsonld: [c.ld, { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: excerpt(a, 200), url, mainEntityOfPage: url, inLanguage: "ar", isAccessibleForFree: true,
      ...(a.date ? { datePublished: a.date } : {}), author: { "@type": "Person", name: FULL_NAME, honorificPrefix: "الشيخ", url: SITE + "/" }, publisher: { "@type": "Organization", name: OFFICIAL_NAME, url: SITE + "/" } }],
  });
}

/* ───────── The Sheikh's tweets (his account on X, data/tweets.json: tools/import_tweets.py) ─────────
   A feed of cards (/tweets/) beside the articles, each tweet with its own page (/tweet/<id>/) for sharing. Nothing is loaded
   from X: the text is ours, the card links to the original. */
const X_URL = (LINKS.find(l => l.k === "x-twitter") || {}).h || "";
/* «المقالات | التغريدات»: one tap between the two kinds of writing (only when both exist) */
const wtabs = cur => state.articles.length && state.tweets.length ? `<nav class="wtabs" aria-label="كتابات الشيخ">${[["articles", "المقالات", "file-text", href.articles(), state.articles.length], ["tweets", "التغريدات", "message-square-quote", href.tweets(), state.tweets.length]]
  .map(([id, t, i, h, n]) => `<a href="${h}"${cur === id ? ' aria-current="page"' : ""}>${ic(i, 18)}<span>${t}</span><small>${fmtNum(n)}</small></a>`).join("")}</nav>` : "";
const tweetLead = t => clip(parseBody(t.body).join(" "), 90);
const mediaNote = (t, link = true) => t.media ? `<p class="tw-media">${ic(t.media === "video" ? "video" : "image", 16)} ${t.media === "video" ? "مع التغريدة مقطع مرئي" : "مع التغريدة صورة"}${link && (t.x || t.tg) ? `، <a href="${esc(t.x || t.tg)}" target="_blank" rel="noopener">${t.x ? "شاهدها على إكس" : "شاهدها على تيليجرام"}</a>` : ""}</p>` : "";
/* a tweet card: the whole text (cut after `cut` characters, with a link to its page), its date (its own link), the original */
export const tweetCard = (t, i = 0, cut = 700) => {
  const ps = parseBody(t.body), long = t.body.length > cut;
  let left = cut; const shown = long ? ps.reduce((a, p) => { if (left > 0) { a.push(p.length > left ? clip(p, left) : p); left -= p.length; } return a; }, []) : ps;
  return `<article class="tweet" style="--i:${Math.min(i, 12)}" data-tw="${esc(t.id)}">
    <div class="tw-body">${shown.map(p => `<p>${esc(p)}</p>`).join("")}${long ? `<a class="tw-more" href="${href.tweet(t.id)}">أكمل القراءة ${ic("chevron-left", 15)}</a>` : ""}</div>
    ${mediaNote(t, false)}
    <footer class="tw-f"><a class="tw-d" href="${href.tweet(t.id)}" aria-label="رابط التغريدة${t.date ? "، " + fmtDate(t.date) : ""}">${ic("link", 14)} ${t.date ? fmtDate(t.date) : "رابط التغريدة"}</a>
      ${t.x ? `<a class="tw-x" href="${esc(t.x)}" target="_blank" rel="noopener" aria-label="التغريدة على إكس">${brand("x-twitter", 15)}<span>على إكس</span></a>` : t.tg ? `<a class="tw-x" href="${esc(t.tg)}" target="_blank" rel="noopener" aria-label="التغريدة في قناة الشيخ على تيليجرام">${brand("telegram", 15)}<span>على تيليجرام</span></a>` : ""}</footer>
  </article>`;
};
function tweetsPage() {
  const list = state.tweets; if (!list.length) return null;
  const c = crumbs([{ t: "التغريدات" }]);
  return mkPage({
    nav: "tweets", path: href.tweets(), wire: { t: "tweets" },
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("message-square-quote", 34)}</span>`, "تغريدات الشيخ", `فوائد ${NAME_FULL} وتنبيهاته من حسابه على إكس (تويتر)، ${counted(list.length, "tweet")}، الأحدث أولًا.`),
    html: `${wtabs("tweets")}
      <div class="tw-tools" hidden>${searchBox("ابحث في التغريدات…", "", "twq")}<p class="muted" id="tw-count" role="status"></p></div>
      <div class="tweets" id="tweets">${list.map((t, i) => tweetCard(t, i)).join("")}</div>
      <div class="more-wrap" id="tw-more-wrap"></div>
      ${X_URL ? `<a class="wr-link" href="${esc(X_URL)}" target="_blank" rel="noopener">${brand("x-twitter", 22)}<span><strong>حساب الشيخ على إكس</strong><small>لمتابعة تغريداته أولًا بأول</small></span>${ic("chevron-left", 18)}</a>` : ""}`,
    title: withSite("تغريدات الشيخ"), description: `تغريدات ${NAME_FULL} من حسابه على إكس: فوائد في التوحيد والسنة، وتنبيهات على البدع، ومن رحلاته الدعوية في أفريقيا.`, jsonld: [c.ld],
  });
}
function tweetPage(id) {
  const t = tweetById[id]; if (!t) return null;
  const c = crumbs([{ t: "التغريدات", h: href.tweets() }, { t: tweetLead(t).slice(0, 40) + (tweetLead(t).length > 40 ? "…" : "") }]), url = SITE + href.tweet(t.id), e = encodeURIComponent;
  const i = state.tweets.indexOf(t), others = [...state.tweets.slice(i + 1, i + 3), ...state.tweets.slice(Math.max(0, i - 1), i)].slice(0, 3);
  const share = [["whatsapp", "واتساب", `https://wa.me/?text=${e(tweetLead(t) + "\n" + url)}`], ["telegram", "تيليجرام", `https://t.me/share/url?url=${e(url)}&text=${e(tweetLead(t))}`], ["x-twitter", "إكس", t.x ? `https://x.com/intent/retweet?tweet_id=${e(t.x.split("/").pop())}` : `https://x.com/intent/post?text=${e(tweetLead(t))}&url=${e(url)}`]];
  const html = `<article class="essay tweet-page" data-tid="${esc(t.id)}">
    <div class="essay-body">${parseBody(t.body).map(p => `<p>${esc(p)}</p>`).join("")}</div>
    ${mediaNote(t)}
    <p class="essay-src">من تغريدات الشيخ على حسابه في إكس (تويتر)${t.date ? `، ${fmtDate(t.date)}` : ""}.${t.x ? ` <a href="${esc(t.x)}" target="_blank" rel="noopener">عرض التغريدة على إكس</a>` : ""}${t.tg ? ` <a href="${esc(t.tg)}" target="_blank" rel="noopener">${t.x ? "وفي" : "نشرتها"} قناة الشيخ على تيليجرام</a>` : ""}</p>
    <div class="essay-tools"><div class="essay-share" role="group" aria-label="مشاركة التغريدة"><span>مشاركة:</span><button type="button" class="sh" data-share hidden aria-label="مشاركة" title="مشاركة" data-title="${esc(tweetLead(t))}">${ic("share-2", 20)}</button>${share.map(([k, n, h]) => `<a class="sh" href="${esc(h)}" target="_blank" rel="noopener noreferrer" aria-label="${k === "x-twitter" && t.x ? "إعادة النشر على إكس" : "مشاركة على " + n}" title="${n}">${brand(k, 20)}</a>`).join("")}</div>
      <div class="essay-acts"><button type="button" class="btn sm" data-copy>${ic("link", 15)} نسخ الرابط</button><button type="button" class="btn sm" data-copytext>${ic("file-text", 15)} نسخ النص</button><span class="muted" id="essay-msg" role="status"></span></div></div>
  </article>
  ${others.length ? `<section class="essay-more">${head2("تغريدات أخرى", more(href.tweets(), "كل التغريدات"))}<div class="tweets">${others.map((x, k) => tweetCard(x, k, 320)).join("")}</div></section>` : ""}`;
  return mkPage({
    nav: "tweets", path: href.tweet(t.id), wire: { t: "article" }, ogType: "article",
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("message-square-quote", 34)}</span>`, "تغريدة للشيخ", `${NAME_FULL}${t.date ? "، " + fmtDate(t.date) : ""}`),
    html, title: withSite(clip(tweetLead(t), 70)), description: clip(parseBody(t.body).join(" "), 160),
    jsonld: [c.ld, { "@context": "https://schema.org", "@type": "SocialMediaPosting", headline: clip(tweetLead(t), 100), articleBody: t.body.slice(0, 5000), url, mainEntityOfPage: url, inLanguage: "ar",
      ...(t.date ? { datePublished: t.date } : {}), ...(t.x ? { sharedContent: { "@type": "WebPage", url: t.x } } : {}), author: { "@type": "Person", name: FULL_NAME, honorificPrefix: "الشيخ", url: SITE + "/", ...(X_URL ? { sameAs: [X_URL] } : {}) } }],
  });
}

function announcementsPage() {
  const c = crumbs([{ t: "الإعلانات" }]), list = state.ann;
  return mkPage({
    nav: "announcements", path: href.announcements(),
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("calendar", 34)}</span>`, "إعلانات الدروس", "مواعيد دروس الشيخ وأماكنها. اضغط على الإعلان لعرضه بالحجم الكامل."),
    html: list.length ? `<div class="posters">${list.map((a, i) => poster(a, i, true)).join("")}</div>` : `<p class="empty">لا توجد إعلانات حالية.</p>`,
    title: withSite("إعلانات الدروس"), description: `مواعيد دروس ${NAME_FULL} وأماكنها.`, jsonld: [c.ld],
  });
}

/* The weekly schedule (SCHEDULE in core.js): the book links to its series, the number to the latest lesson given at that mosque.
   «جديد» marks a series whose latest lesson is under NEW_DAYS days old; app.js hides it once that date passes (pages are pre-rendered). */
const NEW_DAYS = 7;
const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
function schedLatest(x) {
  if (!x.series || !seriesById[x.series]) return null;
  const re = x.match ? new RegExp(x.match) : null;
  const ls = state.DB.lessons.filter(l => l.series === x.series && (!re || re.test(l.title)));
  return ls.length ? { n: ls.length, last: ls.reduce((a, l) => (l.date || "") > (a.date || "") ? l : a) } : null;
}
export function scheduleTable(cls = "") {
  const today = todayRiyadh();
  const rows = SCHEDULE.items.map(x => {
    const s = x.series && seriesById[x.series], got = schedLatest(x);
    const until = got && /^\d{4}-\d\d-\d\d$/.test(got.last.date || "") ? addDays(got.last.date, NEW_DAYS) : "";
    const fresh = until && until >= today ? `<span class="sc-new" data-until="${until}">جديد</span>` : "";
    const book = s ? `<a href="${href.series(s.id)}">${esc(x.book)}</a>${fresh}` : `<span>${esc(x.book)}</span>`;
    const last = got ? `<a class="sc-n" href="${href.lesson(got.last.id)}" title="آخر درس: ${esc(fullTitle(got.last))}" aria-label="آخر درس، ${counted(got.n, "lesson")}: ${esc(fullTitle(got.last))}">${fmtNum(got.n)}</a>`
      : `<span class="sc-n none" title="لم تُنشر دروس منه بعد" aria-label="لم تُنشر دروس منه بعد">—</span>`;
    return `<tr><td class="sc-day">${esc(x.when)}</td><td class="sc-time">${esc(x.time)}</td>
      <td class="sc-book">${book}<span class="sc-place">${ic("map-pin", 14)} ${esc(x.mosque)}، ${esc(x.area)}</span></td><td class="sc-last">${last}</td></tr>`;
  }).join("");
  const tog = (v, i, t, on) => `<button type="button" data-sv="${v}" aria-pressed="${on}">${ic(i, 16)} ${t}</button>`;
  return `<div class="sv" role="group" aria-label="طريقة عرض الجدول">${tog("cards", "layout-list", "بطاقات", true)}${tog("table", "table-2", "جدول", false)}</div>
    <div class="sched-w${cls ? " " + cls : ""}"><table class="sched"><caption class="sr-only">${esc(SCHEDULE.title)} ${esc(SCHEDULE.year)}</caption>
    <thead><tr><th scope="col">اليوم</th><th scope="col">الوقت</th><th scope="col">الدرس والمكان</th><th scope="col">آخر درس</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function schedulePage() {
  const c = crumbs([{ t: "جدول الدروس" }]), pin = state.ann.find(a => a.pin);
  return mkPage({
    nav: "schedule", path: href.schedule(),
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("calendar-days", 34)}</span>`, "جدول الدروس الأسبوعي",
      `${esc(SCHEDULE.title)} ${esc(SCHEDULE.year)}، من ${esc(SCHEDULE.from)}. اضغط اسم الكتاب لفتح سلسلته، والرقم لآخر درس منه.`),
    html: `<div class="sched-page">${scheduleTable()}</div>${pin ? `${head2("إعلان الجدول")}<div class="posters">${poster(pin, 0, true)}</div>` : ""}`,
    title: withSite(`جدول الدروس الأسبوعي — ${SCHEDULE.title}`), description: clip(`مواعيد دروس ${NAME_FULL} الأسبوعية وأماكنها: ${SCHEDULE.items.map(x => x.book).join("، ")}.`, 200), jsonld: [c.ld],
  });
}

/* Scholars' recommendations (photos + transcription) and written advice (PDFs), from DOCS in core.js */
const docTile = (d, i) => `<figure class="poster" style="--i:${i}"><a class="poster-img" href="${href.documents()}#${d.id}"><img src="${d.thumb}" alt="${esc(d.title)}" width="560" height="${d.h ? Math.round(d.h * 560 / d.w) : 725}" loading="lazy" decoding="async"></a>
    <figcaption><span class="t">${esc(d.title)}</span><span class="s">${ic("calendar", 14)} ${esc(d.date)}</span></figcaption></figure>`;
export const docsHome = () => [...DOCS.tazkiyat, ...DOCS.wasaya].slice(0, 4).map(docTile).join("");
function documentsPage() {
  const c = crumbs([{ t: "التزكيات والوصايا" }]);
  const letter = (d, i) => `<article class="doc" id="${d.id}" style="--i:${i}" aria-labelledby="${d.id}-h">
      <a class="doc-img" href="${d.image}" target="_blank" rel="noopener" aria-label="عرض الصورة بالحجم الكامل: ${esc(d.title)}"><img src="${d.thumb}" alt="صورة ${esc(d.title)}" width="560" height="${Math.round(d.h * 560 / d.w)}" loading="lazy" decoding="async"></a>
      <div class="doc-b"><h3 id="${d.id}-h">${esc(d.title)}</h3><p class="doc-m">${ic("calendar", 15)} ${esc(d.date)}</p>
        <div class="doc-text">${d.text.map(t => `<p>${esc(t)}</p>`).join("")}</div>${d.note ? `<p class="doc-note">${esc(d.note)}</p>` : ""}
        <div class="btns"><a class="btn" href="${d.image}" target="_blank" rel="noopener">${ic("external-link", 16)} الصورة بالحجم الكامل</a><a class="btn" href="${d.image}" download="${esc(d.title)}.jpg">${ic("download", 16)} تحميل الصورة</a></div></div></article>`;
  const advice = (d, i) => `<article class="book" id="${d.id}" style="--i:${i}"><a class="doc-pdf" href="${d.pdf}" target="_blank" rel="noopener" aria-label="قراءة: ${esc(d.title)}"><img src="${d.thumb}" alt="" width="560" height="725" loading="lazy" decoding="async"></a>
      <div class="book-b"><h3>${esc(d.title)}</h3><p class="doc-m">${ic("file-text", 15)} كتبها: ${esc(d.by)}</p><p class="doc-m">${ic("calendar", 15)} ${esc(d.date)}</p>${d.desc ? `<p>${esc(d.desc)}</p>` : ""}
        <div class="btns"><a class="btn pri" href="${d.pdf}" target="_blank" rel="noopener">${ic("book-open", 16)} قراءة (PDF، ${fmtNum(d.pages)} ${d.pages === 1 ? "صفحة" : "صفحات"})</a><a class="btn sm" href="${d.pdf}" download>${ic("download", 15)} تحميل</a></div></div></article>`;
  return mkPage({
    nav: "documents", path: href.documents(),
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("award", 34)}</span>`, "التزكيات والوصايا", "تزكيات أهل العلم للشيخ، ووصاياه التي نقلها عنه طلابه مكتوبة."),
    html: `<section aria-labelledby="tz-h">${head2('<span id="tz-h">تزكيات أهل العلم للشيخ</span>')}<div class="docs">${DOCS.tazkiyat.map(letter).join("")}</div></section>
      <section aria-labelledby="ws-h">${head2('<span id="ws-h">وصايا الشيخ مكتوبة</span>')}<div class="books">${DOCS.wasaya.map(advice).join("")}</div></section>`,
    title: withSite("التزكيات والوصايا"), description: `تزكيات أهل العلم ل${NAME_FULL.slice(1)}، ووصاياه المكتوبة.`, jsonld: [c.ld],
  });
}

/* Bio text blocks: a string is a paragraph, an array a bullet list, {ol:[…]} a numbered list, {h:"…"} a sub-heading, {links:[{label,url}]} a list of links.
   Older bio.json files with `paragraphs` + `items` still work. Links: https URLs, or a path on this site (e.g. a PDF under /files/). */
const aboutLink = x => {
  const own = typeof x.url === "string" && /^\/[\w./-]+$/.test(x.url);
  const href = esc(own ? x.url : safeUrl(x.url)), ext = own ? "" : ' target="_blank" rel="noopener"';
  if (!x.kind) return `<a href="${href}"${ext}>${esc(x.label || x.url)}</a>`;
  return `<a class="linkcard" href="${href}"${ext}><span class="lc-ic" aria-hidden="true">${ic(x.kind === "pdf" ? "file-text" : "external-link", 22)}</span><span class="lc-tx"><span class="lc-t">${esc(x.label || x.url)}</span>${x.note ? `<span class="lc-n">${esc(x.note)}</span>` : ""}</span><span class="lc-go" aria-hidden="true">${ic("chevron-left", 18)}</span></a>`;
};
const aboutBlocks = sec => {
  const blocks = Array.isArray(sec.blocks) ? sec.blocks : [...(sec.paragraphs || []), ...(sec.items && sec.items.length ? [sec.items] : [])];
  const li = x => `<li>${esc(x).replace(/ \(([^()]+)\)$/, ' <span class="note">($1)</span>')}</li>`;   // a trailing «(مرتين)» is drawn quieter
  return blocks.map(b => Array.isArray(b) ? `<ul>${b.map(li).join("")}</ul>`
    : b && typeof b.h === "string" ? `<h3>${esc(b.h)}</h3>`
    : b && Array.isArray(b.ol) ? `<ol>${b.ol.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`
    : b && Array.isArray(b.links) ? `<ul class="links">${b.links.map(x => `<li>${aboutLink(x)}</li>`).join("")}</ul>`
    : `<p>${esc(b)}</p>`).join("");
};

function aboutPage() {
  const b = state.bio; if (!b) return null;
  const c = crumbs([{ t: "عن الشيخ" }]);
  const photo = b.photo && /^(\/[\w./-]+|https:\/\/.+)$/.test(b.photo) ? b.photo : "";
  const pre = Array.isArray(b.preface) ? b.preface.filter(x => typeof x === "string") : [];   // opening paragraphs before the first section
  const html = `<div class="about">${c.html}
    <header class="about-h">${photo ? `<img class="about-photo" src="${esc(photo)}" alt="${esc(NAME)}" width="220" height="220">` : ""}<div>${b.basmala ? `<p class="about-basmala">${esc(b.basmala)}</p>` : ""}<h1 class="page-h">${esc(b.title || NAME)}<span class="dua"> حفظه الله</span></h1>${!pre.length && (b.lede || b.summary) ? `<p class="lede">${esc(b.lede || b.summary)}</p>` : ""}</div></header>
    ${pre.length ? `<div class="about-pre">${pre.map(x => `<p>${esc(x)}</p>`).join("")}</div>` : ""}
    ${(b.sections || []).map(sec => `<section class="about-sec${sec.extra ? " about-extra" : ""}${sec.cols ? " about-cols" : ""}"><h2>${esc(sec.title || "")}</h2>${sec.intro ? `<p class="about-intro">${esc(sec.intro)}</p>` : ""}${aboutBlocks(sec)}</section>`).join("")}
    ${b.sources && b.sources.length ? `<section class="about-sec"><h2>المصادر</h2><ul>${b.sources.map(x => `<li>${x.url ? `${aboutLink(x)}` : esc(x.label || "")}</li>`).join("")}</ul></section>` : ""}</div>`;
  return mkPage({
    nav: "about", path: "/about/", html, ogType: "profile",
    title: withSite("عن الشيخ"), description: clip(b.summary || `نبذة عن ${NAME_FULL}.`, 160),
    jsonld: [c.ld, { "@context": "https://schema.org", "@type": "Person", name: FULL_NAME, alternateName: ["إبراهيم المحيميد", "الشيخ إبراهيم المحيميد", "الشيخ د. إبراهيم بن صالح المحيميد"], honorificPrefix: "الشيخ", url: SITE + "/about/", ...(photo ? { image: photo.startsWith("/") ? SITE + photo : photo } : {}), sameAs: LINKS.map(x => x.h) }],
  });
}

/* «تواصل معنا»: a form posted to the Worker (worker/contact.js). Works without JS (303 to /contact/sent/ or /contact/error/);
   with JS, app.js sends it with fetch and answers in place. Field limits match LIMITS in worker/contact.js. */
const CF_ERR = ["name", "email", "message", "busy"];
function contactPage(step = "", params = new URLSearchParams()) {
  const c = crumbs(step ? [{ t: "تواصل معنا", h: href.contact() }, { t: step === "sent" ? "تم الإرسال" : "تعذّر الإرسال" }] : [{ t: "تواصل معنا" }]);
  const err = step === "error" ? oneOf(params.get("e"), CF_ERR, "fail") : "";
  const note = step === "sent" ? `<p class="cf-st ok" role="status">${ic("circle-check", 20)} ${CONTACT_MSG.sent}</p>`
    : err ? `<p class="cf-st bad" role="alert">${ic("circle-alert", 20)} ${CONTACT_MSG[err]}</p>` : `<p class="cf-st" id="cf-st" role="status" aria-live="polite"></p>`;
  const field = (id, label, input, hint = "") => `<div class="cf-f"><label for="cf-${id}">${label}</label>${input}${hint ? `<small id="cf-${id}-h">${hint}</small>` : ""}</div>`;
  const form = step === "sent" ? `<p><a class="btn" href="${href.contact()}">${ic("send", 16)} إرسال رسالة أخرى</a> <a class="btn pri" href="/">العودة للرئيسية</a></p>`
    : `<form class="cf" id="cf" action="/contact" method="post" accept-charset="utf-8">
      <div class="cf-row">${field("name", "الاسم", `<input id="cf-name" name="name" type="text" required maxlength="80" autocomplete="name">`)}
      ${field("email", "البريد الإلكتروني", `<input id="cf-email" name="email" type="email" required maxlength="200" autocomplete="email" dir="ltr" aria-describedby="cf-email-h">`, "يصلك الرد عليه، ولا يُنشر.")}</div>
      ${field("subject", 'الموضوع <span class="opt">(اختياري)</span>', `<input id="cf-subject" name="subject" type="text" maxlength="150">`)}
      ${field("message", "الرسالة", `<textarea id="cf-message" name="message" required minlength="10" maxlength="5000" rows="7"></textarea>`)}
      <div class="cf-hp" aria-hidden="true"><label>اترك هذا الحقل فارغًا <input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>
      <input type="hidden" name="t" value="">
      <div class="cf-go"><button type="submit" class="btn brass cf-send"><span class="cf-send-in">${ic("send", 18)} إرسال الرسالة</span></button></div>
    </form>`;
  return mkPage({
    nav: "contact", path: step ? `/contact/${step}/` : href.contact(), noindex: !!step,
    band: pageBand(c, `<span class="sec-ic" aria-hidden="true">${ic("mail", 34)}</span>`, "تواصل معنا", "لإرسال سؤال أو ملاحظة أو اقتراح إلى القائمين على الموقع الرسمي."),
    html: `<div class="cf-wrap"><section class="cf-card" aria-label="نموذج التواصل">${note}${form}</section>
      <aside class="cf-side"><h2 class="cf-h">حسابات الشيخ الرسمية</h2><p>للدروس والإعلانات أولًا بأول:</p>${socials("sm")}</aside></div>`,
    title: withSite(step === "sent" ? "تم الإرسال" : "تواصل معنا"), description: `راسل القائمين على الموقع الرسمي ل${NAME_FULL.slice(1)}.`, jsonld: [c.ld],
  });
}

export function notFoundPage() {
  return mkPage({ status: 404, noindex: true, nav: "", path: "/404.html", title: withSite("الصفحة غير موجودة"), description: "الصفحة المطلوبة غير موجودة.",
    html: `<div class="empty"><h1>الصفحة غير موجودة</h1><p><a class="btn pri" href="/">العودة للرئيسية</a> <a class="btn" href="/search/">البحث في المكتبة</a></p></div>` });
}

/* path -> page. Unknown or malformed paths give the 404 page. */
export function resolve(pathname, params = new URLSearchParams()) {
  const raw = String(pathname).split("/").filter(Boolean);
  const segs = raw.map(x => safeDecode(x).slice(0, 80));
  if (segs.some((x, i) => x === "" && raw[i] !== "")) return notFoundPage();      // malformed %-encoding
  const [a, b] = segs;
  let p = null;
  if (!a || a === "index.html") p = home();
  else if (segs.length === 1 && a === "library") p = library();
  else if (segs.length === 1 && a === "books") p = booksPage();
  else if (segs.length === 1 && a === "articles") p = articlesPage();
  else if (segs.length === 2 && a === "article") p = articlePage(b);
  else if (segs.length === 1 && a === "tweets") p = tweetsPage();
  else if (segs.length === 2 && a === "tweet") p = tweetPage(b);
  else if (segs.length === 1 && a === "about") p = aboutPage();
  else if (segs.length === 1 && a === "announcements") p = announcementsPage();
  else if (segs.length === 1 && a === "schedule" && SCHEDULE.items.length) p = schedulePage();
  else if (segs.length === 1 && a === "tazkiyat" && hasDocs()) p = documentsPage();
  else if (segs.length === 1 && a === "contact") p = contactPage();
  else if (segs.length === 2 && a === "contact" && (b === "sent" || b === "error")) p = contactPage(b, params);
  else if (segs.length === 1 && a === "search") p = searchPage(params);
  else if (segs.length === 2 && a === "section") p = sectionPage(b);
  else if (segs.length === 2 && a === "series") p = seriesPage(b);
  else if (segs.length === 2 && a === "lesson") p = lessonPage(b);
  return p || notFoundPage();
}


/* ───────── Chrome: header, drawer, docked player, bottom bar, footer, <head> ───────── */
const navItems = () => {
  const items = [...visible().map(s => ({ id: s.id, t: s.title, i: s.icon, h: href.section(s), n: s.id === "books" ? 0 : sectionCount(s.id) }))];
  if (state.articles.length) items.splice(items.findIndex(x => x.id === "books") + 1 || items.length, 0, { id: "articles", t: "المقالات", i: "file-text", h: href.articles(), n: state.articles.length });   // beside الكتب
  if (state.tweets.length) items.splice((items.findIndex(x => x.id === "articles") + 1 || items.findIndex(x => x.id === "books") + 1) || items.length, 0, { id: "tweets", t: "التغريدات", i: "message-square-quote", h: href.tweets(), n: state.tweets.length });   // beside المقالات
  if (state.bio) items.push({ id: "about", t: "عن الشيخ", i: "book-marked", h: href.about() });
  return items;
};
const extraItems = () => [...(SCHEDULE.items.length ? [{ id: "schedule", t: "جدول الدروس", i: "calendar-days", h: href.schedule() }] : []), ...(state.ann.length ? [{ id: "announcements", t: "إعلانات الدروس", i: "calendar", h: href.announcements(), n: state.ann.length }] : []),
  ...(hasDocs() ? [{ id: "documents", t: "التزكيات والوصايا", i: "award", h: href.documents() }] : []), ...(CONTACT ? [{ id: "contact", t: "تواصل معنا", i: "mail", h: href.contact() }] : [])];
const cur = (nav, id) => nav === id ? ' class="on" aria-current="page"' : "";
export function chromeTop(nav) {
  const items = navItems();
  const drawerItems = [{ id: "home", t: "الرئيسية", i: "house", h: "/" }, { id: "library", t: "كل الأقسام", i: "layout-grid", h: href.library() }, { id: "search", t: "بحث", i: "search", h: href.search() }, ...extraItems(), ...items];
  return `<header class="top"><div class="wrap top-in">
    <a class="brand" href="/"><span class="mark" aria-hidden="true">${STAR}</span><span><strong>${NAME} <span class="hd">حفظه الله</span></strong><small>دروس ومحاضرات وكلمات</small><span class="sr-only">، الصفحة الرئيسية</span></span></a>
    <nav class="nav" id="nav" aria-label="الأقسام"><a href="/" data-nav="home"${cur(nav, "home")}>الرئيسية</a>${items.map(x => `<a href="${x.h}" data-nav="${x.id}"${cur(nav, x.id)}>${x.t}</a>`).join("")}</nav>
    <a class="icon-btn" id="hsearch" href="${href.search()}" aria-label="بحث">${ic("search", 19)}</a>
    <button type="button" class="icon-btn" id="theme" aria-label="تبديل الوضع الليلي">${ic("moon", 19)}</button>
    <button type="button" class="icon-btn burger" id="burger" aria-label="القائمة" aria-expanded="false" aria-controls="drawer">${ic("menu", 21)}</button>
  </div></header>
  <div class="scrim" id="scrim" hidden></div>
  <aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="القائمة الرئيسية" aria-hidden="true">
    <div class="drawer-h"><span>القائمة</span><button type="button" class="icon-btn" id="drawer-x" aria-label="إغلاق">${ic("x", 21)}</button></div>
    <nav class="drawer-nav" id="drawer-nav" aria-label="القائمة">${drawerItems.map(x => `<a href="${x.h}" data-nav="${x.id}"${cur(nav, x.id)}>${ic(x.i, 21)}<span>${x.t}</span>${x.n ? `<small>${fmtNum(x.n)}</small>` : ""}</a>`).join("")}</nav>
    <div class="drawer-f"><span class="drawer-fh">قنوات الشيخ وحساباته</span>${socials("sm")}</div>
  </aside>`;
}
/* The docked player: one <audio> for the whole visit, so listening carries on while the visitor browses. Filled by app.js. */
const dock = () => `<div class="dock" id="dock" hidden><div class="wrap dock-in">
    <a class="d-l" id="d-link" href="/"><span class="art mini" id="d-art" aria-hidden="true"></span><span class="tt"><span class="t" id="d-title"></span><span class="s" id="d-sub"></span></span></a>
    <div class="d-ctl">${cbtn("d-next", "skip-forward", "الدرس التالي", 20)}${cbtn("d-fwd", "rotate-cw", "تقديم ١٥ ثانية", 22)}${cbtn("d-play", "play", "تشغيل", 22, "cb play")}${cbtn("d-back", "rotate-ccw", "رجوع ١٥ ثانية", 22)}${cbtn("d-prev", "skip-back", "الدرس السابق", 20)}</div>
    <div class="d-pr"><span id="d-cur">0:00</span><input type="range" class="seek" id="d-seek" min="0" max="0" value="0" step="1" aria-label="موضع التشغيل"><span id="d-dur"></span></div>
    <button type="button" class="d-rate" id="d-rate" aria-label="سرعة التشغيل">${speedLabel(1)}</button>
    ${cbtn("d-q", "list-video", "قائمة التشغيل", 21)}${cbtn("d-x", "x", "إغلاق المشغل", 20)}
    <audio id="d-aud" preload="none"></audio></div>
    <div class="qp" id="qp" hidden role="dialog" aria-label="قائمة التشغيل"><div class="qp-h"><span><strong>قائمة التشغيل</strong><small id="qp-sub"></small></span>${cbtn("qp-x", "x", "إغلاق قائمة التشغيل", 20)}</div><ol class="qp-l" id="qp-l"></ol></div></div>`;
export function chromeBottom(nav) {
  const vis = navItems(), extra = ["lectures", "khutab", "books"].map(id => vis.find(s => s.id === id)).filter(Boolean)[0];
  const items = [{ id: "home", t: "الرئيسية", i: "house", h: "/" }, { id: "library", t: "الأقسام", i: "layout-grid", h: href.library() }, { id: "search", t: "بحث", i: "search", h: href.search(), mid: true }];
  if (SCHEDULE.items.length) items.push({ id: "schedule", t: "الجدول", i: "calendar-days", h: href.schedule() });
  else if (state.articles.length && state.tweets.length) items.push({ id: "articles", t: "كتابات", i: "file-text", h: href.articles(), also: "tweets" });   // opens the articles, with a tab to the tweets
  else if (state.articles.length) items.push({ id: "articles", t: "المقالات", i: "file-text", h: href.articles() });
  else if (state.tweets.length) items.push({ id: "tweets", t: "التغريدات", i: "message-square-quote", h: href.tweets() });
  else if (extra) items.push({ id: extra.id, t: extra.t.replace("الدروس ", ""), i: extra.i, h: extra.h });
  return `${dock()}<nav class="bottom" id="bottom" aria-label="التنقل السريع">${items.map(x => `<a class="bn${x.mid ? " mid" : ""}" href="${x.h}" data-nav="${x.id}"${x.also ? ` data-also="${x.also}"` : ""}${nav === x.id || (x.also && nav === x.also) ? ' aria-current="page"' : ""}><span class="bn-i">${ic(x.i, x.mid ? 24 : 22)}</span><span>${x.t}</span></a>`).join("")}
    <a class="bn" href="#" role="button" data-nav="more" id="bn-more"><span class="bn-i">${ic("menu", 22)}</span><span>المزيد</span></a></nav>`;
}
/* Footer: a dark band like the header (star mark and name, the site's pages, the Sheikh's accounts, contact). */
export const footer = () => {
  const pages = [{ t: "كل الأقسام", h: href.library() }, ...(state.DB.books.length ? [{ t: "الكتب والرسائل", h: href.books() }] : []), ...(state.articles.length ? [{ t: "مقالات الشيخ", h: href.articles() }] : []), ...(state.tweets.length ? [{ t: "تغريدات الشيخ", h: href.tweets() }] : []), ...(SCHEDULE.items.length ? [{ t: "جدول الدروس", h: href.schedule() }] : []), ...(state.ann.length ? [{ t: "إعلانات الدروس", h: href.announcements() }] : []),
    ...(state.bio ? [{ t: "عن الشيخ", h: href.about() }] : []), ...(hasDocs() ? [{ t: "التزكيات والوصايا", h: href.documents() }] : []), { t: "البحث", h: href.search() }];
  return `<footer class="foot band"><div class="wrap foot-in">
  <div class="foot-id">
    <a class="foot-brand" href="/"><span class="mark" aria-hidden="true">${STAR}</span><span><small>${OFFICIAL_PRE}</small><strong>${FULL_NAME}</strong><span class="hd">حفظه الله ورعاه</span></span></a>
    <p class="foot-tag">من المدينة النبوية إلى أفريقيا: مجالس الشيخ ومحاضراته في سلاسل مرتبة للاستماع والتحميل.</p>
    ${CONTACT ? `<a class="btn brass foot-mail" href="${href.contact()}">${ic("mail", 18)} تواصل معنا</a>` : ""}
  </div>
  <nav class="foot-col" aria-label="صفحات الموقع"><h2 class="foot-h">صفحات الموقع</h2><ul class="foot-pages" role="list">${pages.map(x => `<li><a href="${x.h}">${x.t}</a></li>`).join("")}</ul></nav>
  <div class="foot-col foot-acc"><h2 class="foot-h">قنوات الشيخ وحساباته</h2>${socials()}</div>
  </div>
  <div class="foot-base"><div class="wrap foot-base-in"><p>المواد الصوتية مأخوذة من <a href="${TG_CHANNEL}" target="_blank" rel="noopener">قنوات الشيخ على تيليجرام</a>.</p><p>آخر تحديث للفهرس: ${fmtDate(state.DB.updated)}</p></div></div></footer>`;
};

export function headHtml(p) {
  const url = SITE + p.path;
  return `<title>${esc(p.title)}</title>
<meta id="m-desc" name="description" content="${esc(p.description)}">
<link id="m-canon" rel="canonical" href="${esc(url)}">
<meta id="m-robots" name="robots" content="${p.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<meta property="og:site_name" content="${esc(OFFICIAL_NAME)}"><meta property="og:locale" content="ar_SA"><meta id="og-type" property="og:type" content="${p.ogType}">
<meta id="og-title" property="og:title" content="${esc(ogTitle(p))}"><meta id="og-desc" property="og:description" content="${esc(p.description)}">
<meta id="og-url" property="og:url" content="${esc(url)}"><meta id="og-img" property="og:image" content="${esc(p.image)}">${p.image === OG_DEFAULT ? `
<meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(OFFICIAL_NAME)} حفظه الله ورعاه">` : ""}
<meta name="twitter:card" content="summary_large_image"><meta id="tw-title" name="twitter:title" content="${esc(ogTitle(p))}"><meta id="tw-desc" name="twitter:description" content="${esc(p.description)}"><meta id="tw-img" name="twitter:image" content="${esc(p.image)}">
<meta name="theme-color" content="#16224a">
${p.jsonld.length ? `<script id="ld" type="application/ld+json">${jsonLd(p.jsonld)}</script>` : '<script id="ld" type="application/ld+json">[]</script>'}`;
}
