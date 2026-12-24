/* The tweets pages in the browser (/tweets/, /tweets/<topic>/, /tweets/<year>/, /tweet/<id>/), as on the sheikhmaher site.
   The pages arrive pre-rendered (views.js); this adds what needs all the tweets, read from /data/tw.<hash>.json only when it is
   needed (the first search, filter or «عرض المزيد», or «فائدة اليوم» on a page built on another day): the search over all tweets,
   the topic page's filters, more cards, copy and share (a sheet with WhatsApp, X, Telegram, the link, a picture for a status and
   the phone's own share), and the anonymous counts (js/stats.js). Cards are drawn by the same functions as on the server. */
import { state, setTweets, todayRiyadh, norm, twTerms, cleanQuery, fmtNum, counted, fmtDate, NAME_FULL, ic, brand } from "./core.js";
import { tweetCard, twToday, twSnip, TW_STEP, TW_MONTH } from "./views.js";
import { track, trackOnce, trackSearch } from "./stats.js";

const $ = (s, r = document) => r.querySelector(s);
const body = $("#tw-body"); if (!body) throw new Error("not a tweets page");
const kind = body.dataset.kind, src = body.dataset.src;
const debounce = (f, ms = 220) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---- the data ---- */
let loading = null;
const NT = new WeakMap();   // normalised text, for the search
const nt = t => { let v = NT.get(t); if (v === undefined) NT.set(t, v = norm(t.text)); return v; };
function load() {
  return loading ||= fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    const hosts = (Array.isArray(d.hosts) ? d.hosts : []).filter(h => /^https:\/\/[a-z0-9.-]+$/i.test(h)).map(h => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    setTweets(d, new RegExp("^(" + (hosts.join("|") || "(?!)") + ")/"));
  }).catch(e => { loading = null; toast("تعذّر تحميل التغريدات، حاولوا مرة أخرى"); throw e; });
}
const byId = id => state.tweets.find(t => t.id === id);

/* ---- a list that grows by «عرض المزيد» ---- */
function paged(out, btnAfter, list, o = {}) {
  const step = o.step || TW_STEP; let shown = o.from || 0;
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "more";
  const draw = () => {
    out.insertAdjacentHTML("beforeend", list.slice(shown, shown + step).map((t, i) => tweetCard(t, i, { terms: o.terms })).join(""));
    shown = Math.min(list.length, shown + step);
    if (shown < list.length) { btn.textContent = `عرض المزيد (${fmtNum(list.length - shown)})`; if (!btn.isConnected) btnAfter.after(btn); } else btn.remove();
  };
  btn.addEventListener("click", draw);
  draw();
}

/* ---- the search over all tweets: words, a topic, the chosen ones only ---- */
const sbar = $("#tw-s"), res = $("#tw-res");
if (sbar) {
  sbar.hidden = false;
  const qi = $("#tw-q"), ti = $("#tw-st"), fi = $("#tw-sf");
  const run = async () => {
    const q = cleanQuery(qi.value), topic = ti.value, only = fi.getAttribute("aria-pressed") === "true";
    const u = new URL(location.href); if (q) u.searchParams.set("q", q); else u.searchParams.delete("q");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    if (!q && !topic && !only) { res.hidden = true; res.innerHTML = ""; body.hidden = false; return; }
    res.hidden = false; body.hidden = true;
    if (!state.tweets.length) { res.innerHTML = `<p class="count" role="status">جارٍ تحميل التغريدات للبحث…</p>`; try { await load(); } catch { return; } }
    const terms = twTerms(q), v = state.tweets.filter(t => (!topic || t.topics.includes(topic)) && (!only || t.feat) && terms.every(w => nt(t).includes(w)));
    if (q) trackSearch(q, v.length);
    res.innerHTML = `<div class="sec tw-rh"><h2>${q ? "نتائج البحث" : "التغريدات"}</h2><button type="button" class="btn sm" id="tw-clear">${ic("x", 15)} مسح البحث</button></div>
      <p class="count" role="status">${v.length ? counted(v.length, "tweet") : "لا توجد تغريدات تطابق البحث. جرّبوا كلمة أقصر أو موضوعًا آخر."}</p><div class="tws" id="tw-rout"></div>`;
    $("#tw-clear").addEventListener("click", () => { qi.value = ""; ti.value = ""; fi.setAttribute("aria-pressed", "false"); fi.classList.remove("on"); run(); qi.focus(); });
    if (v.length) paged($("#tw-rout"), $("#tw-rout"), v, { terms });
  };
  const later = debounce(run);
  qi.addEventListener("input", later); qi.addEventListener("focus", () => load().catch(() => {}), { once: true });
  qi.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
  ti.addEventListener("change", run);
  fi.addEventListener("click", () => { const on = fi.getAttribute("aria-pressed") !== "true"; fi.setAttribute("aria-pressed", String(on)); fi.classList.toggle("on", on); run(); });
  const q0 = cleanQuery(new URLSearchParams(location.search).get("q"));
  if (q0) { qi.value = q0; run(); }
}

/* ---- «فائدة اليوم»: the page may have been built on another day ---- */
if (kind === "home") {
  const today = $(".tw-today"), day = todayRiyadh();
  if (today && today.dataset.day !== day) load().then(() => { $("#tw-today").innerHTML = twToday(day); }).catch(() => {});
  trackOnce("page", "tweets");
}

/* ---- a topic: words in the topic, Hijri year and month, order; «عرض المزيد» ---- */
if (kind === "topic") {
  const key = body.dataset.topic, fbar = $("#tw-f"), out = $("#tw-out"), count = $("#tw-count");
  const inKey = body.dataset.subj ? t => (t.subj || []).includes(key) : t => t.topics.includes(key);   // a subject page (tweets/subjects.json) or a topic
  trackOnce("page", "tw-" + key);
  const f = { q: $("#tw-fq"), y: $("#tw-fy"), m: $("#tw-fm"), o: $("#tw-fo") };
  fbar.hidden = false;
  const list = () => {
    const terms = twTerms(f.q.value), y = Number(f.y.value), m = Number(f.m.value), o = f.o.value;
    let v = state.tweets.filter(t => inKey(t) && (!y || t.hy === y) && (!m || t.hm === m) && terms.every(w => nt(t).includes(w)));
    if (o === "old") v = v.slice().reverse(); else if (o === "feat") v = v.slice().sort((a, b) => (b.feat - a.feat) || b.at.localeCompare(a.at));
    return { v, terms };
  };
  const redraw = async () => {
    if (!state.tweets.length) { count.textContent = "جارٍ التحميل…"; try { await load(); } catch { return; } }
    const { v, terms } = list();
    if (f.q.value.trim()) trackSearch(f.q.value, v.length);
    $("#tw-more")?.remove(); out.parentElement.querySelectorAll(":scope > .more").forEach(b => b.remove());
    count.textContent = v.length ? counted(v.length, "tweet") : "لا توجد تغريدات تطابق هذا الاختيار.";
    out.innerHTML = "";
    paged(out, out, v, { terms });
  };
  f.q.addEventListener("input", debounce(() => redraw()));
  for (const k of ["y", "m", "o"]) f[k].addEventListener("change", () => redraw());
  $("#tw-more")?.addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await load(); } catch { b.disabled = false; return; }
    b.remove(); const { v } = list(); paged(out, out, v, { from: out.children.length });
  });
}

/* ---- a year: the rest of a month ---- */
if (kind === "year") {
  const year = Number(body.dataset.year);
  trackOnce("page", "ty-" + year);
  body.addEventListener("click", async e => {
    const b = e.target.closest("button[data-twmonth]"); if (!b) return;
    b.disabled = true;
    try { await load(); } catch { b.disabled = false; return; }
    const m = Number(b.dataset.twmonth), l = state.tweets.filter(t => t.hy === year && t.hm === m).sort((a, c) => (c.feat - a.feat) || a.at.localeCompare(c.at));
    const out = b.previousElementSibling; b.remove();
    paged(out, out, l, { from: TW_MONTH });
  });
}

/* ---- one tweet ---- */
if (kind === "tweet") { trackOnce("page", "tweet"); const c = $("[data-tw]", body); if (c) track("open", c.dataset.tw); }

/* ---- copy and share ---- */
const PAGE_URL = id => `${location.origin}/tweet/${encodeURIComponent(id)}/`;
const withS = (u, ch) => u + "?s=" + ch;
function info(id, card) {
  const t = byId(id);
  const text = t ? t.text : [...(card ? card.querySelectorAll(":scope > p:not(.tw-q), :scope > blockquote > p") : [])].map(p => p.textContent).join("\n");
  if (!text.trim()) return null;
  const when = t ? fmtDate(t.date) : (card && $(".tw-f > :first-child", card)?.textContent.trim()) || "";
  return { id, text, when, url: PAGE_URL(id), full: `${text}\n\n— ${NAME_FULL}${when ? "، " + when : ""}` };
}
function copy(text, done) {
  const ok = () => toast(done), no = () => toast("تعذّر النسخ");
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, no); else no();
}
let toastT;
function toast(msg) {
  let el = $(".tw-toast"); if (!el) { el = document.createElement("div"); el.className = "tw-toast"; el.setAttribute("role", "status"); document.body.append(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2400);
}
document.addEventListener("click", e => {
  const b = e.target.closest("button[data-twcopy],button[data-twshare]"); if (!b) return;
  const tw = info(b.dataset.twcopy || b.dataset.twshare, b.closest("[data-tw]")); if (!tw) return;
  if (b.dataset.twshare) { openSheet(tw, b); return; }
  track("copy", tw.id);
  copy(tw.full + "\n" + withS(tw.url, "copy"), "نُسخت التغريدة");
});

let sheet = null, cur = null, from = null, pic = null;
function openSheet(tw, btn) {
  if (!sheet) {
    document.body.insertAdjacentHTML("beforeend", `<div class="tw-sheet" id="tw-sheet" hidden><div class="tw-sheet-box" role="dialog" aria-modal="true" aria-labelledby="tw-sh-t">
      <div class="tw-sheet-h"><h2 id="tw-sh-t">مشاركة التغريدة</h2><button type="button" class="sh" data-sh="close" aria-label="إغلاق">${ic("x", 20)}</button></div>
      <p class="tw-sheet-q"></p>
      <div class="tw-sheet-grid">
        <a data-sh="wa" target="_blank" rel="noopener">${brand("whatsapp", 24)}<span>واتساب</span></a>
        <a data-sh="tg" target="_blank" rel="noopener">${brand("telegram", 24)}<span>تيليجرام</span></a>
        <a data-sh="x" target="_blank" rel="noopener">${brand("x-twitter", 24)}<span>إكس</span></a>
        <button type="button" data-sh="link">${ic("link", 24)}<span>نسخ الرابط</span></button>
        <button type="button" data-sh="img">${ic("image", 24)}<span>صورة للحالة</span></button>
        <button type="button" data-sh="more" hidden>${ic("ellipsis", 24)}<span>المزيد</span></button>
      </div>
      <div class="tw-sheet-pic" hidden><img alt="صورة التغريدة للمشاركة"><div class="btns"><button type="button" class="btn pri" data-sh="picgo"></button><button type="button" class="btn" data-sh="back">رجوع</button></div></div></div></div>`);
    sheet = $("#tw-sheet");
    sheet.addEventListener("click", ev => {
      if (ev.target === sheet) return closeSheet();
      const a = ev.target.closest("[data-sh]"); if (!a || !cur) return;
      const k = a.dataset.sh;
      if (k === "close") return closeSheet();
      if (k === "wa" || k === "x" || k === "tg") { shared(k); setTimeout(closeSheet, 0); return; }   // the link opens the app; the sheet closes
      if (k === "link") { shared("link"); copy(withS(cur.url, "link"), "نُسخ رابط التغريدة"); closeSheet(); return; }
      if (k === "more") { shared("more"); navigator.share({ title: "تغريدة للشيخ إبراهيم المحيميد", text: cur.full, url: withS(cur.url, "more") }).catch(() => {}); closeSheet(); return; }
      if (k === "img") showPic(a);
      if (k === "back") picMode(false);
      if (k === "picgo") savePic();
    });
    sheet.addEventListener("keydown", ev => {
      if (ev.key === "Escape") { ev.stopPropagation(); closeSheet(); }
      if (ev.key === "Tab") {   // keep the keyboard inside the sheet
        const f = [...sheet.querySelectorAll("a,button")].filter(x => x.offsetParent !== null), i = f.indexOf(document.activeElement);
        if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
      }
    });
  }
  cur = tw; from = btn; pic = null;
  const e = encodeURIComponent;
  $(".tw-sheet-q", sheet).textContent = twSnip(tw.text, 160);
  $('[data-sh="wa"]', sheet).href = "https://wa.me/?text=" + e(tw.full + "\n" + withS(tw.url, "wa"));
  $('[data-sh="tg"]', sheet).href = "https://t.me/share/url?url=" + e(withS(tw.url, "tg")) + "&text=" + e(tw.full);
  $('[data-sh="x"]', sheet).href = "https://x.com/intent/post?text=" + e(twSnip(tw.text, 200) + "\n— الشيخ إبراهيم المحيميد") + "&url=" + e(withS(tw.url, "x"));
  $('[data-sh="more"]', sheet).hidden = !navigator.share;
  picMode(false);
  sheet.hidden = false; document.documentElement.classList.add("tw-sheet-open");
  $(".tw-sheet-grid a", sheet).focus();
  makePic(tw).then(b => { if (cur === tw) pic = b; }).catch(() => {});   // ready before the tap, so the phone's share sheet may open
}
function shared(ch) { track("share", ch); track("shared", cur.id); }
function closeSheet() {
  if (!sheet || sheet.hidden) return;
  picMode(false); sheet.hidden = true; document.documentElement.classList.remove("tw-sheet-open");
  cur = null; from?.focus(); from = null;
}
function picMode(on) {
  $(".tw-sheet-grid", sheet).hidden = on; $(".tw-sheet-q", sheet).hidden = on; $(".tw-sheet-pic", sheet).hidden = !on;
  const img = $(".tw-sheet-pic img", sheet); if (!on && img.src) { URL.revokeObjectURL(img.src); img.removeAttribute("src"); }
}
const picFile = (tw, blob) => new File([blob], `tweet-${tw.id}.png`, { type: "image/png" });
async function showPic(btn) {
  const tw = cur, span = btn.querySelector("span");
  if (!pic) { span.textContent = "جارٍ التحضير…"; try { pic = await makePic(tw); } catch { span.textContent = "تعذّر التحضير"; return; } span.textContent = "صورة للحالة"; }
  if (cur !== tw) return;
  const can = !!(navigator.canShare && navigator.canShare({ files: [picFile(tw, pic)] }));
  $(".tw-sheet-pic img", sheet).src = URL.createObjectURL(pic);
  const go = $('[data-sh="picgo"]', sheet); go.textContent = can ? "مشاركة الصورة" : "حفظ الصورة";
  picMode(true); go.focus();
}
async function savePic() {
  const tw = cur, f = picFile(tw, pic);
  shared("img");
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: "تغريدة للشيخ إبراهيم المحيميد" }); } catch (e) {} closeSheet(); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(pic); a.download = f.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("حُفظت الصورة");
}
/* a picture of the tweet in the site's Riwaq look (parchment under an arch, the indigo night around it), for a WhatsApp status */
async function makePic(tw) {
  try { await Promise.all(['400 48px Naskh', '700 34px "Reem Kufi"', '400 30px Ruqaa'].map(f => document.fonts.load(f, "ابت"))); } catch (e) {}
  const W = 1080, P = 130, c = document.createElement("canvas"), x = c.getContext("2d");
  const text = tw.text.replace(/https:\/\/\S+/g, "").replace(/[ \t]+/g, " ").trim();
  const wrap = (font, width) => {
    x.font = font; const out = [];
    for (const para of text.replace(/\n{3,}/g, "\n\n").split("\n")) {
      if (!para.trim()) { if (out.length && out[out.length - 1]) out.push(""); continue; }
      let line = "";
      for (const w of para.split(/\s+/).filter(Boolean)) { const t = line ? line + " " + w : w; if (x.measureText(t).width > width && line) { out.push(line); line = w; } else line = t; }
      if (line) out.push(line);
    }
    while (out.length && !out[out.length - 1]) out.pop();
    return out;
  };
  let size = 52, lines;
  for (; ; size -= 4) { lines = wrap(`${size}px Naskh, "Noto Naskh Arabic", serif`, W - 2 * P); if (lines.length * size * 1.95 <= 1180 || size <= 30) break; }
  const lh = size * 1.95, top = 330, H = Math.max(1080, Math.min(1920, Math.round(top + lines.length * lh + 330)));
  c.width = W; c.height = H;
  x.fillStyle = "#16224a"; x.fillRect(0, 0, W, H);
  // the lattice of the site's bands, faint
  x.strokeStyle = "rgba(236,138,82,.13)"; x.lineWidth = 1.5;
  for (let gy = 0; gy <= H + 60; gy += 60) for (let gx = 0; gx <= W + 60; gx += 60) { x.beginPath(); x.arc(gx, gy, 30, 0, 7); x.stroke(); x.beginPath(); x.arc(gx + 30, gy + 30, 30, 0, 7); x.stroke(); }
  // the parchment doorway: an arch on top, straight below
  const L = 60, R = W - 60, B = H - 60, archTop = 70, archH = 150;
  x.beginPath(); x.moveTo(L, B); x.lineTo(L, archTop + archH); x.ellipse(W / 2, archTop + archH, (R - L) / 2, archH, 0, Math.PI, 0); x.lineTo(R, B); x.closePath();
  x.fillStyle = "#f3ead9"; x.fill(); x.strokeStyle = "#ec8a52"; x.lineWidth = 3; x.stroke();
  // the mark: an arch with a star at its keystone
  const mx = W / 2, my = 150, s = 1.9; x.save(); x.translate(mx - 20 * s, my - 20 * s); x.scale(s, s);
  x.strokeStyle = "#a63f17"; x.lineWidth = 2.2; x.lineJoin = "round"; x.lineCap = "round";
  x.stroke(new Path2D("M7 37V18a13 13 0 0 1 26 0v19")); x.stroke(new Path2D("M13 37V20a7 7 0 0 1 14 0v17")); x.stroke(new Path2D("M4 37h32"));
  x.fillStyle = "#a63f17"; x.fill(new Path2D("M20 3l1.6 3.4L25 8l-3.4 1.6L20 13l-1.6-3.4L15 8l3.4-1.6z")); x.restore();
  x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "alphabetic";
  x.fillStyle = "#a63f17"; x.font = '700 34px "Reem Kufi", sans-serif'; x.fillText("من تغريدات الشيخ", W / 2, 270);
  x.textAlign = "right"; x.fillStyle = "#1b1f2e"; x.font = `${size}px Naskh, "Noto Naskh Arabic", serif`;
  lines.forEach((l, i) => l && x.fillText(l, W - P, top + size + i * lh));
  const fy = H - 250;
  x.strokeStyle = "#e2d4bb"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, fy); x.lineTo(W - P, fy); x.stroke();
  x.fillStyle = "#16224a"; x.font = '700 34px "Reem Kufi", sans-serif'; x.fillText("الشيخ د. إبراهيم بن صالح المحيميد", W - P, fy + 70);
  x.fillStyle = "#1f6b4a"; x.font = '400 30px Ruqaa, Naskh, serif'; x.fillText("حفظه الله", W - P, fy + 118);
  if (tw.when) { x.fillStyle = "#665b4b"; x.font = '400 28px Naskh, serif'; x.textAlign = "left"; x.fillText(tw.when, P, fy + 118); }
  x.direction = "ltr"; x.textAlign = "left"; x.fillStyle = "#a63f17"; x.font = '700 28px "Reem Kufi", sans-serif'; x.fillText(location.host || "mohaymid.com", P, fy + 70);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("no image")), "image/png"));
}
