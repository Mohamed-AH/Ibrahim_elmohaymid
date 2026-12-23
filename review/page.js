/* The review page: one small HTML document (about 10 KB over the wire), its CSS and script inline, no fonts, no third-party
   anything. Made for an older reader on a slow phone connection: large text, one post per screen, two big buttons, every choice
   saved at once and kept on the phone until it reaches the server (retried by itself when the connection comes back).
   Pictures load in X's small size; a video loads only when tapped. The owner also gets «كل التغريدات» (the sheikhmaher review
   desk: a year at a time, filters, search, sort, change any choice, reword, change topics) and «النشر» (commit the choices).

   The script below is plain ES2017 for old phones, written without backticks or "${" so it can live in this template. */

const CSS = String.raw`
:root{--bg:#f3ead9;--card:#fffaf0;--ink:#1d1b16;--mute:#5d564a;--line:#d9ccb3;--keep:#1f6b4a;--hide:#8c2f39;--ind:#16224a;--acc:#a63f17}
@media (prefers-color-scheme:dark){:root{--bg:#10162e;--card:#18203f;--ink:#f3ead9;--mute:#c9bfae;--line:#2c3763;--keep:#2f8f64;--hide:#b04450;--ind:#0b1024}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 20px/1.7 "Noto Naskh Arabic","Geeza Pro","Traditional Arabic","Segoe UI",Tahoma,sans-serif}
header{background:var(--ind);color:#fff;padding:.6rem 1rem;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}
header h1{font-size:1.15rem;margin:0;flex:1}
header nav{display:flex;gap:.4rem}
header nav button{font:inherit;font-size:.95rem;background:transparent;color:#fff;border:1px solid #ffffff55;border-radius:.6rem;padding:.25rem .7rem;min-height:44px}
header nav button[aria-pressed=true]{background:#fff;color:var(--ind)}
main{max-width:46rem;margin:0 auto;padding:1rem 1rem 13rem}
.bar{height:.7rem;background:var(--line);border-radius:1rem;overflow:hidden;margin:.3rem 0 .2rem}.bar i{display:block;height:100%;background:var(--keep);width:0}
.prog{color:var(--mute);font-size:1.05rem;display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;align-items:center}
select,input[type=search],input[type=password]{font:inherit;font-size:1.05rem;padding:.35rem .6rem;border:2px solid var(--line);border-radius:.6rem;background:var(--card);color:var(--ink);min-height:48px}
.card{background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:1.1rem 1.2rem;margin-top:.8rem}
.date{color:var(--mute);font-size:1rem;margin-bottom:.4rem}
.text{font-size:1.45rem;line-height:2;white-space:pre-wrap;overflow-wrap:anywhere}
.media{margin-top:.8rem;display:grid;gap:.4rem;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))}
.media button{padding:0;border:0;background:var(--line);border-radius:.7rem;overflow:hidden;position:relative;min-height:8rem;cursor:pointer;font:inherit;color:#fff}
.media img{display:block;width:100%;height:auto;max-height:26rem;object-fit:contain;background:#0001}
.media .play{position:absolute;inset:auto 0 0 0;background:#000a;padding:.4rem;font-size:1.1rem}
.media video{width:100%;max-height:28rem;border-radius:.7rem;background:#000}
.note{color:var(--mute);font-size:1rem;margin-top:.5rem}
.acts{position:fixed;inset:auto 0 0 0;background:var(--bg);border-top:1px solid var(--line);padding:.7rem 1rem calc(.7rem + env(safe-area-inset-bottom))}
.acts .in{max-width:46rem;margin:0 auto}
.row{display:flex;gap:.6rem}.row+.row{margin-top:.55rem}
.big{flex:1;font:inherit;font-size:1.6rem;font-weight:700;min-height:4.6rem;border:0;border-radius:1rem;color:#fff;cursor:pointer}
.keep{background:var(--keep)}.hide{background:var(--hide)}
.sm{flex:1;font:inherit;font-size:1.15rem;min-height:3.2rem;border:2px solid var(--line);border-radius:.8rem;background:var(--card);color:var(--ink);cursor:pointer}
button:disabled{opacity:.45}button:focus-visible,select:focus-visible,input:focus-visible{outline:4px solid var(--acc);outline-offset:2px}
.sync{font-size:.95rem;color:var(--mute);text-align:center;margin-top:.45rem;min-height:1.4em}.sync.warn{color:var(--acc);font-weight:700}
.toast{position:fixed;top:4.5rem;inset-inline:0;margin:auto;width:max-content;max-width:90vw;background:var(--ind);color:#fff;padding:.6rem 1.2rem;border-radius:2rem;font-size:1.25rem;opacity:0;transition:opacity .2s;pointer-events:none}.toast.on{opacity:1}
.done{text-align:center;font-size:1.3rem;padding:2rem 1rem}
.list .item{background:var(--card);border:1px solid var(--line);border-radius:.8rem;padding:.7rem .9rem;margin-top:.6rem}
.list .item p{margin:.2rem 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:1.05rem}
.list .meta{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;color:var(--mute);font-size:.9rem}
.badge{border-radius:1rem;padding:0 .6rem;font-size:.85rem;color:#fff}
.list .set{display:flex;gap:.4rem;margin-top:.4rem}.list .set button{font:inherit;font-size:.95rem;min-height:40px;border-radius:.6rem;border:2px solid var(--line);background:transparent;color:var(--ink);padding:0 .7rem}
.list .set button[aria-pressed=true],.list .set button.on{border-color:var(--keep);background:var(--keep);color:#fff;font-weight:700}
.list .item.approved{border-inline-start:6px solid var(--keep)}.list .item.skipped{border-inline-start:6px solid var(--hide);opacity:.75}
.badge.approved{background:var(--keep)}.badge.skipped{background:var(--hide)}.badge.pending{background:#7a6f5c}.badge.feat{background:var(--acc)}.badge.sens{background:#b5651d}.badge.ed{background:#5b4a8a}
.tp{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin-top:.4rem}.tchip{display:inline-flex;align-items:center;gap:.2rem;font-size:.9rem;padding:0 .2rem 0 .6rem;border-radius:1rem;background:#1f6b4a22}.tchip.sug{background:transparent;border:1px dashed var(--line)}
.tchip .x{min-height:32px;min-width:32px;border:0;background:transparent;color:inherit;font-size:1.1rem;cursor:pointer}.tp select{min-height:36px;font-size:.95rem}
.list textarea{width:100%;min-height:8rem;font:inherit;font-size:1.05rem;line-height:1.8;padding:.5rem;border:2px solid var(--line);border-radius:.6rem;background:var(--bg);color:var(--ink)}
.media button.full{grid-column:1/-1}
.filters{display:flex;gap:.5rem;flex-wrap:wrap}.filters input{flex:1;min-width:10rem}
.panel{background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:1rem 1.2rem;margin-top:.8rem}
.panel button.go{font:inherit;font-size:1.2rem;font-weight:700;min-height:3.4rem;border:0;border-radius:.8rem;background:var(--acc);color:#fff;padding:0 1.4rem;cursor:pointer}
a{color:inherit}.hidden{display:none!important}.mt{margin-top:.5rem}.wide{width:100%;margin-top:.8rem}.panel h2{margin-top:0;font-size:1.3rem}
header .out{font:inherit;font-size:.9rem;background:transparent;color:#fff;border:0;text-decoration:underline;min-height:44px}
.login{max-width:24rem;margin:3rem auto;padding:1.5rem}.login label{display:block;font-size:1.2rem;margin-bottom:.4rem}.login input{width:100%}
.login .big{width:100%;margin-top:1rem;background:var(--ind)}.err{color:var(--hide);font-weight:700;margin-top:.6rem}
`;

const SCRIPT = String.raw`
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var AR = function (n) { return new Intl.NumberFormat("ar-EG").format(n); };
  var ARY = function (n) { return new Intl.NumberFormat("ar-EG", { useGrouping: false }).format(n); };
  var day = function (iso) { try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); } catch (e) { return iso.slice(0, 10); } };
  var small = function (u) { return /^https:\/\/pbs\.twimg\.com\//.test(u) && u.indexOf("?") < 0 ? u + "?name=small" : u; };
  var store = { get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
                set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") e.textContent = attrs[k]; else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function api(method, path, body) {
    return fetch(path, { method: method, credentials: "same-origin", headers: body ? { "content-type": "application/json", "x-review": "1" } : { "x-review": "1" }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (r.status === 401 || r.status === 403) { var e = new Error("auth"); e.auth = true; throw e; } if (!r.ok) throw new Error("http " + r.status); return r.json(); });
  }
  window.RV = { api: api, day: day, small: small, el: el };
  var toastT;
  function toast(t) { var e = $("#toast"); e.textContent = t; e.className = "toast on"; clearTimeout(toastT); toastT = setTimeout(function () { e.className = "toast"; }, 1400); }
  window.RV.toast = toast;

  /* ---------- choices waiting to reach the server (kept on the phone) ---------- */
  var pending = store.get("rv-q", []), sending = false, wait = 2000, authLost = false;
  function syncLine() {
    var s = $("#sync");
    if (authLost) { s.textContent = "انتهت مدة الدخول. أعيدوا فتح الصفحة لتسجيل الدخول، واختياراتكم محفوظة في الهاتف."; s.className = "sync warn"; return; }
    if (!pending.length) { s.textContent = "كل اختياراتكم محفوظة ✓"; s.className = "sync"; return; }
    s.textContent = AR(pending.length) + (navigator.onLine === false ? " بانتظار الاتصال بالإنترنت، وسترسل وحدها" : " قيد الإرسال…"); s.className = "sync warn";
  }
  function flush() {
    if (sending || !pending.length || authLost) { syncLine(); return; }
    sending = true; syncLine();
    var c = pending[0];
    api("PUT", "/api/reviews/" + c.id, { year: c.year, status: c.status }).then(function () {
      pending.shift(); store.set("rv-q", pending); wait = 2000; sending = false; flush();
    }, function (e) {
      sending = false;
      if (e.auth) { authLost = true; syncLine(); return; }
      syncLine(); setTimeout(flush, wait); wait = Math.min(wait * 2, 60000);
    });
  }
  addEventListener("online", function () { wait = 2000; flush(); });
  function choose(p, status) { pending = pending.filter(function (c) { return c.id !== p.id; }); pending.push({ id: p.id, year: p.year, status: status }); store.set("rv-q", pending); flush(); }

  /* ---------- one tweet at a time ---------- */
  var year = store.get("rv-year", 0), queue = [], cur = null, history = [], seen = {}, after = "", resume = store.get("rv-at-" + year, ""), loading = null, years = [], endReached = false, topicName = {};
  var done = 0, total = 0;
  function counts() {
    var ys = years.filter(function (y) { return !year || y.year === year; });
    total = 0; var d = 0; ys.forEach(function (y) { total += y.count; d += y.approved + y.skipped; }); done = d;
    redraw();
  }
  function redraw() { $("#bar").style.width = (total ? Math.round(100 * done / total) : 0) + "%"; $("#left").textContent = "بقي " + AR(Math.max(0, total - done)) + " من " + AR(total); }
  function loadState() {
    return api("GET", "/api/state").then(function (j) {
      years = j.years; j.topics.forEach(function (t) { topicName[t.key] = t.t; }); window.RV.topics = j.topics; window.RV.years = j.years;
      var sel = $("#year"); if (sel.options.length < 2) j.years.forEach(function (y) { sel.appendChild(el("option", { value: y.year, text: ARY(y.year) + " (" + y.span + ")" })); });
      sel.value = String(year); counts();
      if (window.RV.onState) window.RV.onState(j);
    });
  }
  function more() {
    if (loading) return loading;
    var where = after ? "&after=" + after : resume ? "&from=" + resume : "";
    loading = api("GET", "/api/next?n=8&year=" + year + where).then(function (j) {
      loading = null; resume = "";
      var fresh = j.list.filter(function (p) { return !seen[p.id] && !pending.some(function (c) { return c.id === p.id; }); });
      if (j.list.length) after = j.list[j.list.length - 1].id;
      if (!fresh.length) endReached = true;
      fresh.forEach(function (p) { seen[p.id] = 1; queue.push(p); });
      if (queue[0] && queue[0].media[0]) { var im = new Image(); im.src = small(queue[0].media[0].url); }   // the next picture, ahead of time
    }, function (e) { loading = null; throw e; });
    return loading;
  }
  function mediaView(p) {
    if (!p.media.length) return null;
    var box = el("div", { "class": "media" });
    p.media.forEach(function (m) {
      var img = el("img", { src: small(m.url), alt: m.type === "video" ? "صورة المقطع" : "صورة في التغريدة", loading: "lazy", decoding: "async" });
      img.addEventListener("error", function () { img.replaceWith(el("span", { "class": "note", text: "الصورة لم تعد متاحة" })); });
      var b = el("button", { type: "button", "aria-label": m.type === "video" ? "تشغيل المقطع" : "تكبير الصورة" }, [img, m.type === "video" ? el("span", { "class": "play", text: "▶ اضغطوا لتشغيل المقطع" }) : null]);
      b.addEventListener("click", function () {
        if (m.type === "video") { var v = el("video", { controls: "", playsinline: "", preload: "auto", src: m.low || m.video, poster: small(m.url) }); b.replaceWith(v); var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); }
        else { img.src = m.url + (m.url.indexOf("?") < 0 ? "?name=large" : ""); b.className = "full"; }
      });
      box.appendChild(b);
    });
    return box;
  }
  function render() {
    var box = $("#post"); box.innerHTML = "";
    $("#keep").disabled = $("#hide").disabled = $("#later").disabled = !cur;
    $("#undo").disabled = !history.length;
    if (!cur) {
      var later = Object.keys(seen).length && total > done;
      box.appendChild(el("div", { "class": "card done" }, [
        el("p", { text: total <= done ? "انتهت المراجعة" + (year ? " لهذه السنة" : "") + "، جزاكم الله خيرًا." : "لا توجد تغريدات أخرى الآن." }),
        later ? el("button", { type: "button", "class": "sm", text: "عرض التغريدات المؤجّلة", onclick: function () { seen = {}; after = ""; resume = ""; endReached = false; next(); } }) : null,
      ]));
      return;
    }
    var tags = [cur.feat ? "⭐ من المختارة" : "", cur.replyTo ? "↩️ ردٌّ على @" + cur.replyTo : "", cur.sug.length ? "الموضوع: " + cur.sug.map(function (k) { return topicName[k] || k; }).join("، ") : ""].filter(Boolean).join(" · ");
    box.appendChild(el("article", { "class": "card" }, [
      el("div", { "class": "date", text: "📅 " + day(cur.date) }),
      el("div", { "class": "text", dir: "auto", text: cur.text || "(بدون نص)" }),
      mediaView(cur),
      cur.quote ? el("p", { "class": "note", text: "↪️ هذه التغريدة تقتبس تغريدة أخرى." }) : null,
      tags ? el("p", { "class": "note", text: tags }) : null,
    ]));
    store.set("rv-at-" + year, cur.id);
    scrollTo(0, 0);
  }
  function next() {
    cur = queue.shift() || null;
    if (cur || endReached) { render(); if (queue.length < 4 && !endReached) more().catch(function () {}); return; }
    $("#post").innerHTML = ""; $("#post").appendChild(el("p", { "class": "note", text: "جارٍ التحميل…" }));
    more().then(next, function (e) { $("#post").innerHTML = ""; $("#post").appendChild(el("div", { "class": "card done" }, [el("p", { text: e.auth ? "انتهت مدة الدخول، أعيدوا فتح الصفحة." : "تعذّر الاتصال. تحققوا من الإنترنت." }), el("button", { type: "button", "class": "sm", text: "إعادة المحاولة", onclick: next })])); });
  }
  function decide(status) {
    if (!cur) return;
    choose(cur, status); history.push(cur); done++; redraw();
    toast(status === "approved" ? "✅ احتفظتم بها" : "✖️ استبعدتموها");
    next();
  }
  $("#keep").addEventListener("click", function () { decide("approved"); });
  $("#hide").addEventListener("click", function () { decide("skipped"); });
  $("#later").addEventListener("click", function () { if (cur) { toast("⏭ أُجّلت"); next(); } });
  $("#undo").addEventListener("click", function () {
    var p = history.pop(); if (!p) return;
    choose(p, "pending"); done--; redraw();
    if (cur) queue.unshift(cur);
    cur = p; render(); toast("↩️ تم التراجع");
  });
  $("#year").addEventListener("change", function () {
    year = parseInt(this.value, 10) || 0; store.set("rv-year", year);
    queue = []; cur = null; seen = {}; endReached = false; after = ""; resume = store.get("rv-at-" + year, "");
    counts(); next();
  });

  syncLine(); flush();
  loadState().catch(function () {});
  next();
})();
`;

/* The owner's desk (only on the owner's page; a modern browser is fine here): the sheikhmaher review desk, a year at a time. */
const DESK = String.raw`
(() => {
  const { api, day, el, toast } = window.RV, $ = s => document.querySelector(s);
  const NAMES = { pending: "لم تُراجع", approved: "محفوظة", skipped: "مستبعدة" };
  let year = 0, tweets = [], reviews = {}, filter = "pending", sort = "feat", q = "", topicF = "", shown = 40, editing = null;
  const st = id => (reviews[id] && reviews[id].status) || "pending";
  const textOf = t => (reviews[t.id] && reviews[t.id].text) || t.text;
  const topicsOf = t => (reviews[t.id] && reviews[t.id].topics) || t.sug;
  const tname = k => ((window.RV.topics || []).find(x => x.key === k) || {}).t || k;
  window.RV.onState = j => {
    const ys = $("#lyear"); if (!ys.options.length) j.years.forEach(y => ys.appendChild(el("option", { value: y.year, text: y.year + " (" + y.span + ") · " + y.count })));
    const tf = $("#ltopic"); if (tf.options.length < 2) j.topics.forEach(t => tf.appendChild(el("option", { value: t.key, text: t.t })));
    if (!year && j.years.length) { year = j.years[0].year; ys.value = String(year); }
  };
  async function loadYear(y) {
    year = y; tweets = []; reviews = {}; editing = null; shown = 40; $("#items").innerHTML = ""; $("#lcount").textContent = "جارٍ التحميل…";
    [tweets, reviews] = await Promise.all([api("GET", "/api/tweets?year=" + y), api("GET", "/api/reviews?year=" + y)]);
    draw();
  }
  function view() {
    let v = tweets.filter(t => filter === "all" || st(t.id) === filter);
    if (topicF) v = v.filter(t => topicF === "none" ? !topicsOf(t).length : topicsOf(t).includes(topicF));
    if (q) v = v.filter(t => textOf(t).includes(q) || t.text.includes(q));
    const date = (a, b) => b.date.localeCompare(a.date);
    if (sort === "feat") v.sort((a, b) => (b.feat - a.feat) || date(a, b));
    else if (sort === "sens") v.sort((a, b) => (b.sens - a.sens) || (b.feat - a.feat) || date(a, b));
    else if (sort === "oldest") v.sort((a, b) => a.date.localeCompare(b.date));
    else if (sort === "liked") v.sort((a, b) => b.likes - a.likes);
    else v.sort(date);
    return v;
  }
  async function save(t, data) {
    const prev = reviews[t.id]; reviews[t.id] = { ...(prev || {}), ...data }; draw();
    const r = reviews[t.id];
    try { await api("PUT", "/api/reviews/" + t.id, { year: t.year, status: r.status || "pending", text: r.text || null, topics: r.topics || null }); }
    catch (e) { reviews[t.id] = prev; draw(); toast("لم يُحفظ. حاولوا مرة أخرى."); }
  }
  function card(t) {
    const s = st(t.id), r = reviews[t.id] || {}, edited = r.text && r.text !== t.text, tps = topicsOf(t), mine = !!r.topics;
    const meta = el("div", { class: "meta" }, [el("span", { class: "badge " + s, text: NAMES[s] }), el("span", { text: day(t.date) }),
      t.feat ? el("span", { class: "badge feat", text: "مختارة" }) : null, t.sens ? el("span", { class: "badge sens", text: "حساسة" }) : null,
      t.kind !== "original" ? el("span", { text: t.kind === "reply" ? "ردّ" + (t.replyTo ? " على @" + t.replyTo : "") : "اقتباس" }) : null,
      edited ? el("span", { class: "badge ed", text: "معدّلة" }) : null, t.media.length ? el("span", { text: t.media.some(m => m.type === "video") ? "🎬 مقطع" : "🖼 صورة" }) : null,
      el("a", { href: "https://x.com/i/status/" + t.id, target: "_blank", rel: "noopener noreferrer", text: "على إكس" }),
      r.by ? el("span", { text: "اختارها: " + r.by.replace(/^(web|tg):/, "") }) : null]);
    if (editing === t.id) {
      const ta = el("textarea", { dir: "auto", "aria-label": "تعديل النص" }); ta.value = textOf(t);
      setTimeout(() => ta.focus(), 0);
      return el("div", { class: "item" }, [meta, ta, el("div", { class: "set" }, [
        el("button", { type: "button", class: "on", text: "حفظ واحتفظ", onclick: () => { const v = ta.value.trim(); editing = null; save(t, { status: "approved", text: v && v !== t.text ? v : null }); } }),
        el("button", { type: "button", text: "إلغاء", onclick: () => { editing = null; draw(); } })])]);
    }
    const tp = el("div", { class: "tp" }, tps.map(k => el("span", { class: "tchip" + (mine ? "" : " sug") }, [el("span", { text: tname(k) + (mine ? "" : " (مقترح)") }),
      el("button", { type: "button", class: "x", "aria-label": "إزالة " + tname(k), text: "×", onclick: () => save(t, { topics: tps.filter(x => x !== k) }) })])));
    if (tps.length < 3) {
      const add = el("select", { "aria-label": "إضافة موضوع" }, [el("option", { value: "", text: "+ موضوع" })].concat((window.RV.topics || []).filter(o => !tps.includes(o.key)).map(o => el("option", { value: o.key, text: o.t }))));
      add.addEventListener("change", () => { if (add.value) save(t, { topics: tps.concat(add.value) }); });
      tp.appendChild(add);
    }
    return el("div", { class: "item " + s }, [meta, el("p", { dir: "auto", text: textOf(t) || "(بدون نص)" }),
      edited ? el("details", {}, [el("summary", { text: "النص الأصلي" }), el("p", { dir: "auto", text: t.text })]) : null, tp,
      el("div", { class: "set" }, s === "pending" ? [
        el("button", { type: "button", class: "on", text: "احتفظ", onclick: () => save(t, { status: "approved" }) }),
        el("button", { type: "button", text: "تعديل", onclick: () => { editing = t.id; draw(); } }),
        el("button", { type: "button", text: "استبعد", onclick: () => save(t, { status: "skipped" }) })] : [
        el("button", { type: "button", text: "تعديل", onclick: () => { editing = t.id; draw(); } }),
        el("button", { type: "button", text: "إرجاع", onclick: () => save(t, { status: "pending" }) })])]);
  }
  function draw() {
    const v = view(), c = { pending: 0, approved: 0, skipped: 0 }; tweets.forEach(t => c[st(t.id)]++);
    document.querySelectorAll("[data-st]").forEach(b => { const k = b.dataset.st; b.textContent = (k === "all" ? "الكل" : NAMES[k]) + " " + (k === "all" ? tweets.length : c[k]); b.setAttribute("aria-pressed", String(k === filter)); });
    $("#lcount").textContent = "عرض " + Math.min(shown, v.length) + " من " + v.length;
    $("#items").replaceChildren(...v.slice(0, shown).map(card));
    $("#lmore").classList.toggle("hidden", v.length <= shown);
  }
  async function pubLoad() {
    const j = await api("GET", "/api/publish");
    $("#pubinfo").textContent = "المحفوظة الآن: " + j.approved + ". " + (j.last ? "آخر نشر: " + day(j.last.at) + " (" + j.last.count + " تغريدة)." : "لم يُنشر شيء بعد.");
  }
  const tabs = { review: $("#v-review"), all: $("#v-all"), pub: $("#v-pub") };
  document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => {
    const t = b.dataset.tab;
    for (const k in tabs) tabs[k].classList.toggle("hidden", k !== t);
    $("#acts").classList.toggle("hidden", t !== "review");
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    if (t === "all" && !tweets.length && year) loadYear(year).catch(() => toast("تعذّر التحميل"));
    if (t === "pub") pubLoad().catch(() => {});
  }));
  document.querySelectorAll("[data-st]").forEach(b => b.addEventListener("click", () => { filter = b.dataset.st; shown = 40; draw(); }));
  let qt; $("#lq").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim(); shown = 40; draw(); }, 300); });
  $("#lyear").addEventListener("change", e => loadYear(+e.target.value).catch(() => toast("تعذّر التحميل")));
  $("#lsort").addEventListener("change", e => { sort = e.target.value; draw(); });
  $("#ltopic").addEventListener("change", e => { topicF = e.target.value; shown = 40; draw(); });
  $("#lmore").addEventListener("click", () => { shown += 40; draw(); });
  $("#pub").addEventListener("click", async () => {
    if (!confirm("تحديث الموقع بكل التغريدات المحفوظة (في كل السنوات)، بنصّها المعدّل وموضوعاتها؟")) return;
    const b = $("#pub"); b.disabled = true; $("#pubmsg").textContent = "جارٍ النشر…";
    try { const j = await api("POST", "/api/publish", {}); $("#pubmsg").textContent = j.changed ? "تم: " + j.count + " تغريدة محفوظة أُرسلت إلى الموقع، وتظهر بعد بضع دقائق." : "لا جديد: الموقع فيه هذه الاختيارات نفسها."; pubLoad(); }
    catch (e) { $("#pubmsg").textContent = "تعذّر النشر (" + e.message + ")."; }
    b.disabled = false;
  });
  $("#hook").addEventListener("click", () => api("POST", "/api/bot", {}).then(() => { $("#hookmsg").textContent = "تم ربط البوت بهذا العنوان."; }, e => { $("#hookmsg").textContent = "تعذّر: " + e.message; }));
})();
`;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const head = (nonce, title) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style nonce="${nonce}">${CSS}</style></head>`;

export function reviewPage({ nonce, admin, signOut }) {
  return `${head(nonce, "مراجعة التغريدات")}<body data-admin="${admin ? 1 : 0}">
<header><h1>مراجعة تغريدات الشيخ</h1>${admin ? `<nav aria-label="الأقسام"><button type="button" data-tab="review" aria-pressed="true">المراجعة</button><button type="button" data-tab="all" aria-pressed="false">كل التغريدات</button><button type="button" data-tab="pub" aria-pressed="false">النشر</button></nav>` : ""}${signOut ? `<form method="post" action="/logout"><button type="submit" class="out">خروج</button></form>` : ""}</header>
<main>
<section id="v-review">
  <div class="prog"><span id="left">…</span><label>السنة: <select id="year"><option value="0">كل السنوات</option></select></label></div>
  <div class="bar" aria-hidden="true"><i id="bar"></i></div>
  <div id="post" aria-live="polite"></div>
</section>
${admin ? `<section id="v-all" class="hidden">
  <div class="filters"><select id="lyear" aria-label="السنة"></select><select id="lsort" aria-label="الترتيب"><option value="feat">المختارة أولًا</option><option value="sens">الحساسة أولًا</option><option value="newest">الأحدث أولًا</option><option value="oldest">الأقدم أولًا</option><option value="liked">الأكثر إعجابًا</option></select><select id="ltopic" aria-label="الموضوع"><option value="">كل الموضوعات</option><option value="none">بلا موضوع</option></select></div>
  <div class="filters mt"><input type="search" id="lq" placeholder="ابحث في النص" aria-label="ابحث في النص"></div>
  <div class="filters mt"><button type="button" class="sm" data-st="pending">لم تُراجع</button><button type="button" class="sm" data-st="approved">محفوظة</button><button type="button" class="sm" data-st="skipped">مستبعدة</button><button type="button" class="sm" data-st="all">الكل</button></div>
  <p class="note" id="lcount"></p><div class="list" id="items"></div><button type="button" class="sm hidden wide" id="lmore">المزيد</button>
</section>
<section id="v-pub" class="hidden">
  <div class="panel"><h2>تحديث الموقع</h2><p>يكتب اختياراتكم في المستودع بتعديل واحد (tweets/approved.json وtweets/edits.json وtweets/topic_edits.json)، فيُبنى الموقع من جديد بالتغريدات المحفوظة وحدها، بنصّها المعدّل وموضوعاتها. تظهر بعد بضع دقائق.</p>
  <p id="pubinfo" class="note"></p><button type="button" class="go" id="pub">تحديث الموقع</button><p id="pubmsg" aria-live="polite"></p></div>
  <div class="panel"><h2>بوت تيليجرام</h2><p>بعد نشر هذا العامل أول مرة، اضغطوا هنا ليرسل تيليجرام ضغطات الشيخ إلى هذا العنوان.</p><button type="button" class="sm" id="hook">ربط البوت</button><p id="hookmsg" aria-live="polite"></p></div>
</section>` : ""}
</main>
<div class="acts" id="acts"><div class="in">
  <div class="row"><button type="button" class="big keep" id="keep" disabled>✅ احتفظ</button><button type="button" class="big hide" id="hide" disabled>✖️ استبعد</button></div>
  <div class="row"><button type="button" class="sm" id="undo" disabled>↩️ تراجع</button><button type="button" class="sm" id="later" disabled>⏭ لاحقًا</button></div>
  <div class="sync" id="sync" aria-live="polite"></div>
</div></div>
<div class="toast" id="toast" role="status"></div>
<script nonce="${nonce}">${SCRIPT}</script>${admin ? `<script nonce="${nonce}">${DESK}</script>` : ""}</body></html>`;
}

export function loginPage({ nonce, error }) {
  return `${head(nonce, "الدخول: مراجعة التغريدات")}<body><header><h1>مراجعة تغريدات الشيخ</h1></header>
<main><form class="login card" method="post" action="/login"><label for="p">كلمة المرور</label><input type="password" id="p" name="p" autocomplete="current-password" required autofocus>
<button class="big" type="submit">دخول</button>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<p class="note">تبقون مسجّلين في هذا الهاتف ٩٠ يومًا.</p></form></main></body></html>`;
}

export const SCRIPT_SOURCE = SCRIPT, DESK_SOURCE = DESK;   // for tests (syntax check)
