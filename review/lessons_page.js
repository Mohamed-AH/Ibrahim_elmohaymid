/* The script of the tab «الدروس الجديدة» (owner's page), served at /lessons.js. Data and decisions: review/lessons.js.
   Written without backticks or "${", like the other page scripts. */
export const LESSONS_SOURCE = String.raw`
(function () {
  "use strict";
  const api = window.RV.api, day = window.RV.day, el = window.RV.el, toast = window.RV.toast, $ = s => document.querySelector(s);
  const N = n => new Intl.NumberFormat("ar-EG").format(n);
  const WHY = { all: "درس جديد", first: "درس جديد", many: "درس جديد", untitled: "بلا عنوان", speaker: "ربما لمتحدث آخر", changed: "تعديل على درس منشور", replaced: "نسخة أخرى من درس منشور", gone: "درس منشور سيُزال" };
  const OLD = ["changed", "replaced", "gone"], isOld = x => OLD.indexOf(x.why) >= 0;
  const YES = x => x.why === "changed" ? "اقبل التعديل" : x.why === "replaced" ? "استبدله" : x.why === "gone" ? "أزِله" : "انشر", NO = x => isOld(x) ? "أبقِه كما هو" : "استبعد";
  let S = null, picks = {}, shown = {}, draft = {};   // draft: a title or series being edited, kept when the list is drawn again
  const okUrl = (u, h) => typeof u === "string" && u.indexOf(h) === 0 ? u : "";
  const mins = s => N(Math.max(1, Math.round(s / 60))) + " دقيقة";
  const sname = id => { const s = S.series.find(x => x.id === id); return s ? s.title : ""; };

  const val = (x, k) => draft[x.id] && k in draft[x.id] ? draft[x.id][k] : x[k] || "";
  const isOpen = x => !x.sent && !picks[x.id] && (isOld(x) || val(x, "title").trim().length > 2 && val(x, "series"));

  function audio(src, label) {
    const b = el("button", { type: "button", class: "sm", text: "▶ " + label });
    b.addEventListener("click", () => { const a = el("audio", { controls: "", preload: "auto", src: src }); a.style.width = "100%"; b.replaceWith(a); const p = a.play(); if (p && p.catch) p.catch(() => {}); });
    return b;
  }
  function bar() {
    const n = Object.keys(picks).length;
    $("#lsbar").classList.toggle("hidden", !n); $("#lssend").textContent = "أرسل الاختيارات (" + N(n) + ")";
  }
  function pick(x, act, f) {
    if (act === "yes" && !isOld(x)) {
      if (f.title.value.trim().length < 3) { toast("اكتبوا عنوان الدرس أولًا"); f.title.focus(); return; }
      if (!f.series.value) { toast("اختاروا السلسلة أولًا"); f.series.focus(); return; }
    }
    picks[x.id] = act === "yes" && !isOld(x) ? { id: x.id, act: act, title: f.title.value.trim(), series: f.series.value } : { id: x.id, act: act };
    swap(x); bar();
  }
  function card(x) {
    const p = picks[x.id], state = x.sent || (p && p.act), kids = [], f = {};
    const chips = [el("span", { class: "chip feat", text: WHY[x.why] || x.why })];
    if (x.date) chips.push(el("span", { class: "chip", text: day(x.date + "T12:00:00Z") }));
    if (x.duration) chips.push(el("span", { class: "chip", text: mins(x.duration) }));
    if (x.n) chips.push(el("span", { class: "chip", text: "رقم " + N(x.n) }));
    kids.push(el("div", { class: "meta" }, chips));
    if (isOld(x)) {
      kids.push(el("p", { dir: "auto", text: x.title }), el("p", { class: "note", text: "في: " + (x.series_title || "") }));
      const w = x.now || {};
      if (x.why === "changed") {
        if (w.title) kids.push(el("p", { dir: "auto", text: "العنوان الجديد: " + w.title }));
        if ("series" in w) kids.push(el("p", { text: "السلسلة الجديدة: " + (w.series_title || sname(w.series) || w.series) }));
        if ("n" in w) kids.push(el("p", { text: "الرقم الجديد: " + (w.n ? N(w.n) : "بلا رقم") }));
      }
      if (x.why === "replaced") kids.push(el("p", { dir: "auto", text: "نُشر مرة أخرى بعنوان: " + (x.to_title || "") }));
      if (x.why === "gone") kids.push(el("p", { text: "لم يعد الاستيراد يعدّه درسًا مستقلًا." }));
    } else {
      f.title = el("textarea", { dir: "auto", rows: "2", maxlength: "200", "aria-label": "عنوان الدرس", placeholder: "عنوان الدرس" }); f.title.value = val(x, "title");
      f.series = el("select", { "aria-label": "السلسلة" }, [el("option", { value: "", text: "اختاروا السلسلة" })]);
      if (x.series && !sname(x.series)) f.series.appendChild(el("option", { value: x.series, text: (x.series_title || x.series) + " (سلسلة جديدة)" }));
      S.series.forEach(s => f.series.appendChild(el("option", { value: s.id, text: s.title })));
      f.series.value = val(x, "series");
      f.title.addEventListener("input", () => { (draft[x.id] = draft[x.id] || {}).title = f.title.value; }); f.series.addEventListener("change", () => { (draft[x.id] = draft[x.id] || {}).series = f.series.value; });
      if (state) f.title.disabled = f.series.disabled = true;
      kids.push(f.title, f.series);
      if (x.who) kids.push(el("p", { class: "note", text: "ذُكر في المنشور: " + x.who.replace("forwarded from ", "محوّل من ") }));
    }
    const src = okUrl(x.src, "https://media.mohaymid.com/"), to = okUrl(x.to_src, "https://media.mohaymid.com/"), tg = okUrl(x.tg, "https://t.me/"), row = [];
    if (src) row.push(audio(src, isOld(x) ? "المنشور الآن" : "استماع"));
    if (to) row.push(audio(to, "النسخة الأخرى"));
    if (tg) row.push(el("a", { class: "lnk", href: tg, target: "_blank", rel: "noopener noreferrer", text: "المنشور في تيليجرام" }));
    kids.push(el("div", { class: "set lsrow" }, row));
    if (x.caption && !isOld(x)) kids.push(el("details", {}, [el("summary", { class: "note", text: "نص المنشور" }), el("p", { dir: "auto", text: x.caption })]));
    if (x.sent) kids.push(el("div", { class: "state " + (state === "yes" ? "approved" : "skipped") }, [el("span", { text: "أُرسل: " + (state === "yes" ? YES(x) : NO(x)) + "، ويُنفَّذ خلال دقائق" })]));
    else if (p) kids.push(el("div", { class: "state " + (state === "yes" ? "approved" : "skipped") }, [el("span", { text: (state === "yes" ? "✓ " : "✕ ") + (state === "yes" ? YES(x) : NO(x)) }),
      el("button", { type: "button", class: "lnk", text: "تراجع", onclick: () => { delete picks[x.id]; swap(x); bar(); } })]));
    else kids.push(el("div", { class: "row" }, [el("button", { type: "button", class: "big keep", text: YES(x), onclick: () => pick(x, "yes", f) }), el("button", { type: "button", class: "big hide", text: NO(x), onclick: () => pick(x, "no", f) })]));
    return el("article", { class: "item" + (state ? state === "yes" ? " approved" : " skipped" : ""), "data-lid": x.id }, kids);
  }
  function swap(x) { const o = document.querySelector("[data-lid='" + x.id + "']"); if (o) o.replaceWith(card(x)); }
  function group(k, title, note, list, label) {
    if (!list.length) return null;
    const n = shown[k] || 20, open = list.filter(isOpen);
    const all = open.length > 1 ? el("button", { type: "button", class: "sm wide", text: label + " (" + N(open.length) + ")", onclick: () => {
      list.filter(isOpen).forEach(x => { picks[x.id] = isOld(x) ? { id: x.id, act: "yes" } : { id: x.id, act: "yes", title: val(x, "title").trim(), series: val(x, "series") }; }); draw(); } }) : null;
    return el("div", {}, [el("h2", { class: "h2", text: title + " (" + N(list.length) + ")" }), el("p", { class: "note", text: note }), all, el("div", { class: "list" }, list.slice(0, n).map(card)),
      list.length > n ? el("button", { type: "button", class: "sm wide", text: "عرض المزيد", onclick: () => { shown[k] = n + 20; draw(); } }) : null]);
  }
  function draw() {
    const it = S.items, box = $("#lsbox"), left = it.filter(x => !x.sent).length;
    $("#lsn").textContent = left ? " (" + N(left) + ")" : "";
    document.querySelectorAll("[data-lmode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lmode === S.mode)));
    $("#lsmode").textContent = S.mode === "review" ? "لا يُنشر أي درس جديد حتى تنشروه من هنا." : "الدروس العادية تُنشر وحدها، ويبقى هنا ما يحتاج إلى نظر: بلا عنوان، أو ربما لمتحدث آخر، أو أكثر من ٣٠ درسًا دفعة واحدة، أو تعديل على درس منشور.";
    $("#lsupd").textContent = S.updated ? "آخر تغيّر في القائمة: " + day(S.updated) : "لم تعمل المزامنة مع تيليجرام بعد.";
    const g = [group("new", "دروس جديدة", "راجعوا العنوان والسلسلة ثم انشروا.", it.filter(x => !isOld(x) && x.why !== "untitled" && x.why !== "speaker"), "انشر الكل"),
      group("ask", "تحتاج إلى نظر", "بلا عنوان، أو ربما لمتحدث آخر.", it.filter(x => x.why === "untitled" || x.why === "speaker"), "انشر ما له عنوان"),
      group("old", "تعديلات على دروس منشورة", "تأتي غالبًا من «فهرس» جديد في القناة. تبقى الدروس كما هي حتى تقبلوا التعديل.", it.filter(isOld), "اقبل كل التعديلات")].filter(Boolean);
    box.replaceChildren(...(g.length ? g : [el("div", { class: "panel done", text: "لا شيء ينتظر المراجعة." })])); bar();
  }
  const load = () => api("GET", "/api/lessons").then(j => { S = j; const ids = new Set(j.items.filter(x => !x.sent).map(x => x.id)); Object.keys(picks).forEach(k => { if (!ids.has(k)) delete picks[k]; }); draw(); });
  const fail = () => { $("#lsbox").replaceChildren(el("div", { class: "panel done" }, [el("p", { text: "تعذّر تحميل الدروس." }), el("button", { type: "button", class: "sm", text: "إعادة المحاولة", onclick: () => load().catch(fail) })])); };
  $("#lssend").addEventListener("click", async () => {
    const list = Object.keys(picks).map(k => picks[k]), b = $("#lssend");
    if (!confirm("إرسال " + N(list.length) + " من الاختيارات؟ يتحدّث الموقع بعد دقائق.")) return;
    b.disabled = true;
    try { await api("POST", "/api/lessons", { list: list }); S.items.forEach(x => { if (picks[x.id]) x.sent = picks[x.id].act; }); picks = {}; draw(); toast("أُرسلت الاختيارات"); }
    catch (e) { toast("تعذّر الإرسال، واختياراتكم باقية"); }
    b.disabled = false;
  });
  document.querySelectorAll("[data-lmode]").forEach(b => b.addEventListener("click", async () => {
    if (!S || b.dataset.lmode === S.mode) return;
    try { await api("POST", "/api/lessons-mode", { mode: b.dataset.lmode }); S.mode = b.dataset.lmode; draw(); toast("حُفظ"); } catch (e) { toast("تعذّر الحفظ"); }
  }));
  addEventListener("beforeunload", e => { if (Object.keys(picks).length) e.preventDefault(); });
  load().catch(fail);
  if (location.hash === "#lessons") $("[data-tab=lessons]").click();
})();
`;
