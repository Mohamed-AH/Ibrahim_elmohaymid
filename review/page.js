/* The review page: one small HTML document (about 10 KB over the wire), its CSS and script inline, no fonts, no third-party
   anything. Made for an older reader on a slow phone connection: large text, one post per screen, two big buttons, every choice
   saved at once and kept on the phone until it reaches the server (retried by itself when the connection comes back).
   Pictures load in X's small size; a video loads only when tapped. The owner also gets «كل التغريدات» (change any choice, search)
   and «النشر» (send the kept posts to the site).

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
.badge{border-radius:1rem;padding:0 .6rem;font-size:.85rem;color:#fff}.badge.new{background:#7a6f5c}.badge.kept{background:var(--keep)}.badge.hidden{background:var(--hide)}
.list .set{display:flex;gap:.4rem;margin-top:.4rem}.list .set button{font:inherit;font-size:.95rem;min-height:40px;border-radius:.6rem;border:2px solid var(--line);background:transparent;color:var(--ink);padding:0 .7rem}
.list .set button[aria-pressed=true]{border-color:var(--ink);font-weight:700}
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
  var ADMIN = document.body.getAttribute("data-admin") === "1";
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
  var toastT;
  function toast(t) { var e = $("#toast"); e.textContent = t; e.className = "toast on"; clearTimeout(toastT); toastT = setTimeout(function () { e.className = "toast"; }, 1400); }

  /* ---------- choices waiting to reach the server (kept on the phone) ---------- */
  var pending = store.get("rv-pending", []), sending = false, wait = 2000, authLost = false;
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
    api("POST", "/api/decide", { id: c.id, status: c.status }).then(function () {
      pending.shift(); store.set("rv-pending", pending); wait = 2000; sending = false; flush();
    }, function (e) {
      sending = false;
      if (e.auth) { authLost = true; syncLine(); return; }
      syncLine(); setTimeout(flush, wait); wait = Math.min(wait * 2, 60000);
    });
  }
  addEventListener("online", function () { wait = 2000; flush(); });
  function choose(id, status) { pending = pending.filter(function (c) { return c.id !== id; }); pending.push({ id: id, status: status }); store.set("rv-pending", pending); flush(); }

  /* ---------- review: one post at a time ---------- */
  var year = store.get("rv-year", 0), queue = [], cur = null, history = [], seen = {}, cursor = "", resume = store.get("rv-at-" + year, ""), loading = null, stats = null, endReached = false;
  function counts() {
    if (!stats) return;
    var done = stats.kept + stats.hidden, left = Math.max(0, stats["new"]);
    $("#bar").style.width = (stats.total ? Math.round(100 * done / stats.total) : 0) + "%";
    $("#left").textContent = "بقي " + AR(left) + " من " + AR(stats.total);
  }
  function loadState() {
    return api("GET", "/api/state?year=" + year).then(function (j) {
      stats = j.counts; counts();
      var sel = $("#year"); if (sel.options.length < 2) j.years.forEach(function (y) { sel.appendChild(el("option", { value: y.year, text: ARY(y.year) + " هـ (بقي " + AR(y.left) + ")" })); });
      sel.value = String(year);
    });
  }
  function more() {
    if (loading) return loading;
    var where = cursor ? "&before=" + encodeURIComponent(cursor) : resume ? "&from=" + encodeURIComponent(resume) : "";   // the first batch starts at the post shown last time
    loading = api("GET", "/api/next?n=8&year=" + year + where).then(function (j) {
      loading = null; resume = "";
      var fresh = j.posts.filter(function (p) { return !seen[p.id] && !pending.some(function (c) { return c.id === p.id; }); });
      if (j.posts.length) cursor = j.posts[j.posts.length - 1].created;
      if (!fresh.length) endReached = true;
      fresh.forEach(function (p) { seen[p.id] = 1; queue.push(p); });
      if (queue[0] && queue[0].media[0]) { var im = new Image(); im.src = small(queue[0].media[0].poster || queue[0].media[0].src); }   // the next picture, ahead of time
    }, function (e) { loading = null; throw e; });
    return loading;
  }
  function mediaView(p) {
    if (!p.media.length) return null;
    var box = el("div", { "class": "media" });
    p.media.forEach(function (m) {
      var img = el("img", { src: small(m.poster || m.src), alt: m.type === "video" ? "صورة المقطع" : "صورة في التغريدة", loading: "lazy", decoding: "async" });
      img.addEventListener("error", function () { img.replaceWith(el("span", { "class": "note", text: "الصورة لم تعد متاحة" })); });
      var b = el("button", { type: "button", "aria-label": m.type === "video" ? "تشغيل المقطع" : "تكبير الصورة" }, [img, m.type === "video" ? el("span", { "class": "play", text: "▶ اضغطوا لتشغيل المقطع" }) : null]);
      b.addEventListener("click", function () {
        if (m.type === "video") { var v = el("video", { controls: "", playsinline: "", preload: "auto", src: m.low || m.src, poster: small(m.poster) }); b.replaceWith(v); var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); }
        else { img.src = m.src + (m.src.indexOf("?") < 0 && /pbs\.twimg/.test(m.src) ? "?name=large" : ""); b.style.gridColumn = "1 / -1"; }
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
      var later = Object.keys(seen).length && stats && stats["new"] > 0;
      box.appendChild(el("div", { "class": "card done" }, [
        el("p", { text: stats && stats["new"] === 0 ? "انتهت المراجعة" + (year ? " لهذه السنة" : "") + "، جزاكم الله خيرًا." : "لا توجد تغريدات أخرى الآن." }),
        later ? el("button", { type: "button", "class": "sm", text: "عرض التغريدات المؤجّلة", onclick: function () { seen = {}; cursor = ""; resume = ""; endReached = false; next(); } }) : null,
      ]));
      return;
    }
    box.appendChild(el("article", { "class": "card" }, [
      el("div", { "class": "date", text: "📅 " + day(cur.created) }),
      el("div", { "class": "text", text: cur.text || "(بدون نص)" }),
      mediaView(cur),
      cur.quote ? el("p", { "class": "note", text: "↪️ هذه التغريدة تقتبس تغريدة أخرى." }) : null,
    ]));
    store.set("rv-at-" + year, cur.created);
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
    choose(cur.id, status); history.push({ post: cur, status: status });
    if (stats) { stats["new"]--; stats[status]++; counts(); }
    toast(status === "kept" ? "✅ احتفظتم بها" : "✖️ استبعدتموها");
    next();
  }
  $("#keep").addEventListener("click", function () { decide("kept"); });
  $("#hide").addEventListener("click", function () { decide("hidden"); });
  $("#later").addEventListener("click", function () { if (cur) { toast("⏭ أُجّلت"); next(); } });
  $("#undo").addEventListener("click", function () {
    var h = history.pop(); if (!h) return;
    choose(h.post.id, "new");
    if (stats) { stats["new"]++; stats[h.status]--; counts(); }
    if (cur) queue.unshift(cur);
    cur = h.post; render(); toast("↩️ تم التراجع");
  });
  $("#year").addEventListener("change", function () {
    year = parseInt(this.value, 10) || 0; store.set("rv-year", year);
    queue = []; cur = null; seen = {}; endReached = false; cursor = ""; resume = store.get("rv-at-" + year, "");
    loadState().catch(function () {}); next();
  });

  /* ---------- the owner: every post, and publishing ---------- */
  var L = { status: "", q: "", offset: 0 };
  var NAMES = { "new": "لم تُراجع", kept: "محفوظة", hidden: "مستبعدة" };
  function listLoad(add) {
    if (!add) L.offset = 0;
    var y = $("#lyear").value;
    return api("GET", "/api/list?status=" + L.status + "&year=" + y + "&q=" + encodeURIComponent(L.q) + "&offset=" + L.offset).then(function (j) {
      var box = $("#items"); if (!add) box.innerHTML = "";
      $("#lcount").textContent = AR(j.total) + " تغريدة";
      j.rows.forEach(function (p) {
        var badge = el("span", { "class": "badge " + p.status, text: NAMES[p.status] });
        var set = el("div", { "class": "set" });
        ["kept", "hidden", "new"].forEach(function (s) {
          set.appendChild(el("button", { type: "button", "aria-pressed": String(p.status === s), text: s === "kept" ? "احتفظ" : s === "hidden" ? "استبعد" : "لم تُراجع", onclick: function () {
            api("POST", "/api/decide", { id: p.id, status: s }).then(function () { p.status = s; badge.className = "badge " + s; badge.textContent = NAMES[s]; [].forEach.call(set.children, function (b, i) { b.setAttribute("aria-pressed", String(["kept", "hidden", "new"][i] === s)); }); toast("تم"); }, function () { toast("تعذّر الحفظ"); });
          } }));
        });
        box.appendChild(el("div", { "class": "item" }, [
          el("div", { "class": "meta" }, [badge, el("span", { text: day(p.created) }), p.media.length ? el("span", { text: p.kind === "video" ? "🎬 مقطع" : "🖼 صورة" }) : null,
            el("a", { href: "https://x.com/i/status/" + p.id, target: "_blank", rel: "noopener noreferrer", text: "على إكس" }), p.decided_by ? el("span", { text: "اختارها: " + p.decided_by.replace(/^(web|tg):/, "") }) : null]),
          el("p", { text: p.text || "(بدون نص)" }), set]));
      });
      L.offset += j.rows.length;
      $("#lmore").classList.toggle("hidden", L.offset >= j.total);
    });
  }
  function pubLoad() {
    return api("GET", "/api/publish").then(function (j) {
      $("#pubinfo").textContent = "المحفوظة الآن: " + AR(j.kept) + ". " + (j.last ? "آخر نشر: " + day(j.last.at) + " (" + AR(j.last.count) + " تغريدة)." : "لم يُنشر شيء بعد.");
    });
  }
  if (ADMIN) {
    var tabs = { review: $("#v-review"), all: $("#v-all"), pub: $("#v-pub") };
    [].forEach.call(document.querySelectorAll("[data-tab]"), function (b) {
      b.addEventListener("click", function () {
        var t = b.getAttribute("data-tab");
        for (var k in tabs) tabs[k].classList.toggle("hidden", k !== t);
        $("#acts").classList.toggle("hidden", t !== "review");
        [].forEach.call(document.querySelectorAll("[data-tab]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        if (t === "all") listLoad(false).catch(function () { toast("تعذّر التحميل"); });
        if (t === "pub") pubLoad().catch(function () {});
      });
    });
    [].forEach.call(document.querySelectorAll("[data-st]"), function (b) { b.addEventListener("click", function () { L.status = b.getAttribute("data-st"); [].forEach.call(document.querySelectorAll("[data-st]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); }); listLoad(false); }); });
    var qt; $("#lq").addEventListener("input", function () { clearTimeout(qt); var v = this.value; qt = setTimeout(function () { L.q = v; listLoad(false); }, 400); });
    $("#lyear").addEventListener("change", function () { listLoad(false); });
    $("#lmore").addEventListener("click", function () { listLoad(true); });
    $("#pub").addEventListener("click", function () {
      if (!confirm("نشر كل التغريدات المحفوظة في الموقع؟")) return;
      var b = this; b.disabled = true; $("#pubmsg").textContent = "جارٍ النشر…";
      api("POST", "/api/publish", {}).then(function (j) { b.disabled = false; $("#pubmsg").textContent = j.changed ? "تم: أُرسلت " + AR(j.count) + " تغريدة إلى الموقع، وتظهر بعد بضع دقائق." : "لا جديد: الموقع فيه هذه التغريدات نفسها."; pubLoad(); },
        function (e) { b.disabled = false; $("#pubmsg").textContent = "تعذّر النشر (" + e.message + ")."; });
    });
    $("#hook").addEventListener("click", function () { api("POST", "/api/bot", {}).then(function () { $("#hookmsg").textContent = "تم ربط البوت بهذا العنوان."; }, function (e) { $("#hookmsg").textContent = "تعذّر: " + e.message; }); });
  }

  syncLine(); flush();
  loadState().then(function () { var ly = $("#lyear"); if (ly) [].forEach.call($("#year").options, function (o) { ly.appendChild(el("option", { value: o.value, text: o.value === "0" ? "كل السنوات" : o.value + " هـ" })); }); }).catch(function () {});
  next();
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
  <div class="filters"><input type="search" id="lq" placeholder="ابحث في النص" aria-label="ابحث في النص"><select id="lyear" aria-label="السنة"></select></div>
  <div class="filters mt"><button type="button" class="sm" data-st="" aria-pressed="true">الكل</button><button type="button" class="sm" data-st="new" aria-pressed="false">لم تُراجع</button><button type="button" class="sm" data-st="kept" aria-pressed="false">محفوظة</button><button type="button" class="sm" data-st="hidden" aria-pressed="false">مستبعدة</button></div>
  <p class="note" id="lcount"></p><div class="list" id="items"></div><button type="button" class="sm hidden wide" id="lmore">المزيد</button>
</section>
<section id="v-pub" class="hidden">
  <div class="panel"><h2>النشر في الموقع</h2><p>يرسل التغريدات المحفوظة وحدها إلى الموقع (ملف site/data/tweets.json)، ولا يخرج غيرها من هذه القاعدة. تظهر في الموقع بعد بضع دقائق، وكل صورة أو مقطع بعد نسخه إلى خادم الموقع.</p>
  <p id="pubinfo" class="note"></p><button type="button" class="go" id="pub">نشر في الموقع</button><p id="pubmsg" aria-live="polite"></p></div>
  <div class="panel"><h2>بوت تيليجرام</h2><p>بعد نشر هذا العامل أول مرة، اضغطوا هنا ليرسل تيليجرام ضغطات الشيخ إلى هذا العنوان.</p><button type="button" class="sm" id="hook">ربط البوت</button><p id="hookmsg" aria-live="polite"></p></div>
</section>` : ""}
</main>
<div class="acts" id="acts"><div class="in">
  <div class="row"><button type="button" class="big keep" id="keep" disabled>✅ احتفظ</button><button type="button" class="big hide" id="hide" disabled>✖️ استبعد</button></div>
  <div class="row"><button type="button" class="sm" id="undo" disabled>↩️ تراجع</button><button type="button" class="sm" id="later" disabled>⏭ لاحقًا</button></div>
  <div class="sync" id="sync" aria-live="polite"></div>
</div></div>
<div class="toast" id="toast" role="status"></div>
<script nonce="${nonce}">${SCRIPT}</script></body></html>`;
}

export function loginPage({ nonce, error }) {
  return `${head(nonce, "الدخول: مراجعة التغريدات")}<body><header><h1>مراجعة تغريدات الشيخ</h1></header>
<main><form class="login card" method="post" action="/login"><label for="p">كلمة المرور</label><input type="password" id="p" name="p" autocomplete="current-password" required autofocus>
<button class="big" type="submit">دخول</button>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<p class="note">تبقون مسجّلين في هذا الهاتف ٩٠ يومًا.</p></form></main></body></html>`;
}

export const SCRIPT_SOURCE = SCRIPT;   // for tests (syntax check)
