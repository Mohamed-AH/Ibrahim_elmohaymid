/* The review page: one small HTML document (under 25 KB, about 7 KB over the wire), its CSS and script inline, no third-party
   anything. Made for an older reader on a slow phone connection: a light page with large text and high contrast, two big
   buttons, every choice saved at once and kept on the phone until it reaches the server (retried by itself when the connection
   comes back). Two ways to read, remembered on the device: «واحدة واحدة» (one tweet with the next two shown under it and the
   last choices, each can be changed) and «قائمة» (a list of tweets, each with its own buttons; the default on wide screens).
   Fonts: the site's own Noto Naskh Arabic (reading text, 400 only) and Reem Kufi (headings, buttons, numbers, 700 only),
   about 60 KB once, served from this Worker at /fonts/ and kept by the browser for a year; the page shows at once in the
   phone's own font while they load. Pictures load in X's small size; a video loads only when tapped. The owner also gets
   «كل التغريدات» (the sheikhmaher review desk: a year at a time, filters, search, sort, change any choice, reword, change
   topics) and «التقدم» (kept / left out / left, per year and per reviewer, the last two weeks, the latest
   choices), «المراجعون» (add or remove the bot's reviewers) and «النشر» (commit the choices).

   The script below is plain ES2017 for old phones, written without backticks or "${" so it can live in this template. */

const AR_RANGE = "U+0600-06FF,U+0750-077F,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF";
export const FONTS = { "naskh.woff2": "site/fonts/noto-naskh-arabic-arabic-400-normal.woff2", "kufi.woff2": "site/fonts/reem-kufi-arabic-700-normal.woff2" };

const CSS = String.raw`
@font-face{font-family:RNaskh;src:url(/fonts/naskh.woff2) format("woff2");font-weight:400;font-display:swap;unicode-range:${AR_RANGE}}
@font-face{font-family:RKufi;src:url(/fonts/kufi.woff2) format("woff2");font-weight:700;font-display:swap;unicode-range:${AR_RANGE}}
:root{--bg:#f5f2eb;--card:#fff;--ink:#1b1a17;--mute:#5a5549;--line:#e2dacb;--soft:#efe9de;--keep:#1d6b48;--keep-s:#e3f1e9;--hide:#9a2f3b;--hide-s:#f8e7e9;--ind:#16224a;--ind-s:#e7ebf5;--acc:#a63f17;--acc-s:#f8e9df;--r:1.25rem;--sh:0 1px 2px #16224a0f,0 12px 32px -18px #16224a40;--k:RKufi,"Segoe UI",Tahoma,sans-serif;color-scheme:light}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 20px/1.75 RNaskh,"Noto Naskh Arabic","Geeza Pro","Traditional Arabic",Tahoma,serif}
button,select,input,textarea{font:inherit;color:inherit}button{cursor:pointer}
header{background:var(--card);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
.hin{max-width:72rem;margin:0 auto;padding:.5rem 1rem;display:flex;gap:.6rem 1rem;align-items:center;flex-wrap:wrap}
.brand{display:flex;gap:.65rem;align-items:center;flex:1;min-width:13rem}.brand svg{width:2.4rem;height:2.4rem;color:var(--ind);flex:none}
.brand b{display:block;font:700 1.15rem/1.35 var(--k);color:var(--ind)}.brand small{display:block;font-size:.85rem;line-height:1.5;color:var(--mute)}
.seg{display:inline-flex;background:var(--soft);border-radius:999px;padding:.25rem;gap:.2rem}
.seg button{border:0;background:transparent;border-radius:999px;padding:0 1rem;min-height:44px;font:700 .95rem var(--k);color:var(--mute)}
.seg button[aria-pressed=true]{background:var(--card);color:var(--ind);box-shadow:0 1px 3px #16224a2e}
.out{border:0;background:transparent;color:var(--mute);text-decoration:underline;min-height:44px;font-size:.95rem}
main{max-width:46rem;margin:0 auto;padding:1rem 1rem 14rem}body.mode-list main{max-width:72rem;padding-bottom:3rem}
.panel,.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--sh)}
.panel{padding:1rem 1.2rem}
.stats{display:flex;align-items:flex-end;gap:1.6rem;flex-wrap:wrap}.stats>div{min-width:6rem}
.num{display:block;font:700 2rem/1.15 var(--k);color:var(--ind)}.lbl{color:var(--mute);font-size:1rem}
.ctl{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-inline-start:auto}
select,input[type=search],input[type=password]{font-size:1.05rem;padding:.25rem .8rem;border:1.5px solid var(--line);border-radius:.8rem;background:var(--card);min-height:48px}
.bar{height:.6rem;background:var(--soft);border-radius:999px;overflow:hidden;margin-top:.9rem}.bar i{display:block;height:100%;width:0;background:var(--keep);border-radius:999px;transition:width .3s}
.sync{font-size:.95rem;color:var(--mute);margin-top:.45rem;min-height:1.6em}.sync.warn{color:var(--acc);font-family:var(--k);font-weight:700}
.card{padding:1.15rem 1.3rem;margin-top:1rem}
.meta{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:.6rem}
.chip{font-size:.9rem;line-height:1.7;padding:0 .75rem;border-radius:999px;background:var(--soft);color:var(--mute)}
.chip.feat{background:var(--acc-s);color:var(--acc);font-family:var(--k);font-weight:700}.chip.tp{background:var(--ind-s);color:var(--ind)}
.text{font-size:1.5rem;line-height:2.05;white-space:pre-wrap;overflow-wrap:anywhere}
.media{margin-top:.9rem;display:grid;gap:.4rem;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))}
.media button{padding:0;border:0;background:var(--soft);border-radius:.9rem;overflow:hidden;position:relative;min-height:8rem;color:#fff}
.media img{display:block;width:100%;height:auto;max-height:26rem;object-fit:contain}
.media .play{position:absolute;inset:auto 0 0 0;background:#000000b3;padding:.35rem;font-size:1.05rem}
.media video{width:100%;max-height:28rem;border-radius:.9rem;background:#000}.media .full{grid-column:1/-1}
.foot{margin-top:.7rem;font-size:.9rem}.foot a,.note{color:var(--mute)}.note{font-size:1rem}
.acts{position:fixed;inset:auto 0 0 0;background:#fffffff5;border-top:1px solid var(--line);box-shadow:0 -10px 30px -20px #16224a59;padding:.7rem 1rem calc(.7rem + env(safe-area-inset-bottom))}
body.mode-list .acts{display:none}.acts .in{max-width:46rem;margin:0 auto}
.find{margin-bottom:1rem}.find summary{cursor:pointer;font:700 1.15rem var(--k);color:var(--ind);min-height:44px;display:flex;align-items:center}
.row{display:flex;gap:.6rem}.row+.row{margin-top:.55rem}.card .row{margin-top:1rem}
.big{flex:1;display:flex;align-items:center;justify-content:center;gap:.5rem;font:700 1.55rem var(--k);min-height:4.4rem;border:0;border-radius:1.1rem;color:#fff}
.big svg{width:1.5rem;height:1.5rem;flex:none}.card .big{font-size:1.25rem;min-height:3.7rem}
.keep{background:var(--keep)}.hide{background:var(--hide)}
.sm{flex:1;font-size:1.1rem;min-height:3.1rem;border:1.5px solid var(--line);border-radius:.9rem;background:var(--card)}
button:disabled{opacity:.4;cursor:default}:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.h2{font:700 1.05rem var(--k);color:var(--mute);margin:1.6rem .3rem 0}
.peek .card{box-shadow:none;padding:.8rem 1.1rem;margin-top:.6rem;background:#fffc}
.peek .text{font-size:1.15rem;line-height:1.95;color:var(--mute);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.peek .meta{margin-bottom:.2rem}
.r{display:flex;align-items:center;gap:.6rem;background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:.35rem .9rem .35rem .4rem;margin-top:.5rem}
.r .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:1.05rem}
.pill{flex:none;font:700 .85rem/1.9 var(--k);padding:0 .7rem;border-radius:999px}
.approved>.pill,.state.approved{background:var(--keep-s);color:var(--keep)}.skipped>.pill,.state.skipped{background:var(--hide-s);color:var(--hide)}
.lnk{border:0;background:transparent;color:var(--ind);text-decoration:underline;min-height:44px;padding:0 .7rem;font-size:1.05rem}
.state{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-top:1rem;padding:.2rem 1rem .2rem .3rem;border-radius:1rem;font:700 1.1rem var(--k)}
.card.approved{border-color:#9ccab4}.card.skipped{border-color:#e3b3b9}.card.skipped .text,.card.skipped .media{opacity:.55}
.grid{display:grid;gap:0 1rem;align-items:start}@media (min-width:1000px){.grid{grid-template-columns:1fr 1fr}}
.toast{position:fixed;top:5rem;inset-inline:0;margin:auto;width:max-content;max-width:90vw;background:var(--ind);color:#fff;padding:.5rem 1.3rem;border-radius:999px;font:700 1.15rem var(--k);opacity:0;transition:opacity .2s;pointer-events:none;z-index:9}.toast.on{opacity:1}
.done{text-align:center;padding:2.4rem 1.2rem;font-size:1.3rem}.done .sm{flex:none;padding:0 1.4rem;margin-top:.8rem}
.wide{width:100%;margin-top:1rem}.hidden{display:none!important}a{color:inherit}
.login{max-width:25rem;margin:3rem auto;padding:1.6rem}.login label{display:block;font:700 1.2rem var(--k);margin-bottom:.5rem}.login input{width:100%}
.login .big{width:100%;margin-top:1rem;background:var(--ind)}.err{color:var(--hide);font-weight:700;margin-top:.6rem}
`;

/* only on the owner's page: the desk's list, filters and the publish panel */
const DESK_CSS = String.raw`
.filters{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem}.filters input{flex:1;min-width:10rem}.filters .sm[aria-pressed=true]{border-color:var(--ind);background:var(--ind);color:#fff}
.list .item{background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:.8rem 1rem;margin-top:.7rem;box-shadow:var(--sh)}
.list .item p{margin:.3rem 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:1.1rem;line-height:1.9}
.list .meta{align-items:center;gap:.5rem;color:var(--mute);font-size:.9rem;margin:0}
.badge{border-radius:999px;padding:0 .65rem;font:700 .8rem/1.9 var(--k);color:#fff}
.badge.approved{background:var(--keep)}.badge.skipped{background:var(--hide)}.badge.pending{background:#7a6f5c}.badge.feat{background:var(--acc)}.badge.ed{background:#5b4a8a}
.list .item.approved{border-inline-start:5px solid var(--keep)}.list .item.skipped{border-inline-start:5px solid var(--hide)}.list .item.skipped p{opacity:.65}
.set{display:flex;gap:.4rem;margin-top:.5rem}.set button{font-size:.95rem;min-height:42px;border-radius:.7rem;border:1.5px solid var(--line);background:transparent;padding:0 .9rem}
.set button.on{border-color:var(--keep);background:var(--keep);color:#fff;font-family:var(--k);font-weight:700}
.tp{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin-top:.4rem}.tchip{display:inline-flex;align-items:center;gap:.2rem;font-size:.9rem;padding:0 .2rem 0 .7rem;border-radius:999px;background:var(--ind-s);color:var(--ind)}.tchip.sug{background:transparent;border:1px dashed var(--line);color:var(--mute)}
.tchip .x{min-height:32px;min-width:32px;border:0;background:transparent;font-size:1.1rem}.tp select{min-height:36px;font-size:.95rem}
.list textarea{width:100%;min-height:8rem;font-size:1.1rem;line-height:1.9;padding:.6rem;border:1.5px solid var(--line);border-radius:.8rem;background:var(--bg)}
.panel+.panel{margin-top:1rem}.panel h2{margin:0 0 .4rem;font:700 1.25rem var(--k);color:var(--ind)}
button.go{font:700 1.2rem var(--k);min-height:3.4rem;border:0;border-radius:.9rem;background:var(--acc);color:#fff;padding:0 1.5rem}
.hin nav.seg{flex-wrap:wrap;border-radius:1.4rem}.filters input{font-size:1.05rem;padding:.25rem .8rem;border:1.5px solid var(--line);border-radius:.8rem;background:var(--card);min-height:48px}
.sbar{display:flex;height:.75rem;border-radius:999px;overflow:hidden;background:var(--soft)}.sbar i{display:block;height:100%}.sbar .k{background:var(--keep)}.sbar .h{background:var(--hide)}
#pbar{margin-top:.9rem;height:1rem}.stats .k{color:var(--keep)}.stats .h{color:var(--hide)}
.yr,.rv{display:grid;grid-template-columns:minmax(7rem,9rem) minmax(0,1fr) auto;gap:.4rem .9rem;align-items:center;padding:.55rem 0;border-bottom:1px solid var(--line)}.yr:last-child,.rv:last-child{border:0}
.yr small,.rv small{display:block;color:var(--mute);font-size:.85rem;line-height:1.4}.yr b,.rv b{font:700 1rem var(--k)}.yr .n{font-size:.95rem;color:var(--mute);white-space:nowrap}
.rv{grid-template-columns:minmax(0,1fr) auto}.rv .n{display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end}
.days{display:flex;align-items:flex-end;gap:.35rem;height:9rem}.days div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:.75rem;color:var(--mute)}
.days i{display:block;width:100%;max-width:2.2rem;background:var(--ind);border-radius:.4rem .4rem 0 0;min-height:2px}.days b{font:700 .8rem var(--k);color:var(--ind)}
.pp{display:flex;align-items:center;gap:.6rem;padding:.5rem 0;border-bottom:1px solid var(--line)}.pp:last-child{border:0}.pp span{flex:1;min-width:0}.pp small{color:var(--mute);font-size:.85rem}
.pp button{font-size:.95rem;min-height:42px;border-radius:.7rem;border:1.5px solid var(--line);background:transparent;padding:0 .9rem}
.sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr));gap:1rem;margin-top:1rem}.sgrid .panel{margin:0}
.hb{display:grid;grid-template-columns:minmax(0,9rem) minmax(0,1fr) auto;gap:.3rem .8rem;align-items:center;padding:.35rem 0;font-size:.95rem}
.hb .l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hb .v{font:700 .95rem var(--k);color:var(--ind)}
.hb .b{height:.65rem;border-radius:999px;background:var(--soft);overflow:hidden}.hb .b i{display:block;height:100%;background:var(--ind);border-radius:999px}
.tt{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.3rem .8rem;padding:.6rem 0;border-bottom:1px solid var(--line);font-size:.98rem;line-height:1.8}.tt:last-child{border:0}
.tt a{color:inherit;text-decoration:none}.tt a:hover{color:var(--ind)}.tt .v{font:700 1rem var(--k);color:var(--ind);white-space:nowrap}
.sseg{margin:1.2rem 0 0;flex-wrap:wrap}.tt small{font-size:.85rem}
#v-lessons .item{padding:1rem}#v-lessons .item textarea{min-height:0;margin-top:.6rem}@media (max-width:760px){header{position:static}}#v-lessons .item select{width:100%;margin-top:.5rem}#v-lessons .item select:disabled,#v-lessons .item textarea:disabled{opacity:.7}
.lsrow{align-items:center;flex-wrap:wrap}.lsrow .sm{flex:none;padding:0 1rem}#v-lessons .row{margin-top:.8rem;display:flex;gap:.6rem}#v-lessons .big{font-size:1.15rem;min-height:3.2rem}#v-lessons summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
#lsbar{position:sticky;bottom:0;padding:.6rem 0 calc(.6rem + env(safe-area-inset-bottom));background:var(--bg)}#lsbar .go{margin:0}
.days.many{gap:2px}.days.many i{max-width:none}.days.many span{display:none}
`;

const SCRIPT = String.raw`
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var AR = function (n) { return new Intl.NumberFormat("ar-EG").format(n); };
  var ARY = function (n) { return new Intl.NumberFormat("ar-EG", { useGrouping: false }).format(n); };
  var day = function (iso) { try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); } catch (e) { return iso.slice(0, 10); } };
  var small = function (u) { return /^https:\/\/pbs\.twimg\.com\//.test(u) && u.indexOf("?") < 0 ? u + "?name=small" : u; };
  var pic = function (m) { return m.sm || small(m.url); };
  var mmss = function (s) { return ARY(Math.floor(s / 60)) + ":" + ARY(100 + s % 60).slice(1); };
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
  window.RV = { api: api, day: day, small: small, el: el, media: mediaView };
  var toastT;
  function toast(t) { var e = $("#toast"); e.textContent = t; e.className = "toast on"; clearTimeout(toastT); toastT = setTimeout(function () { e.className = "toast"; }, 1400); }
  window.RV.toast = toast;
  var ICON = { approved: $("#keep svg"), skipped: $("#hide svg") };
  var ico = function (s) { return ICON[s].cloneNode(true); };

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

  /* ---------- the queue ---------- */
  var year = store.get("rv-year", 0), queue = [], cur = null, history = [], seen = {}, after = "", resume = store.get("rv-at-" + year, ""), loading = null, years = [], endReached = false, topicName = {};
  var done = 0, total = 0, mode = store.get("rv-mode", "") || (window.matchMedia && matchMedia("(min-width:900px)").matches ? "list" : "one"), items = [], chosen = {};
  function counts() {
    var ys = years.filter(function (y) { return !year || y.year === year; });
    total = 0; var d = 0; ys.forEach(function (y) { total += y.count; d += y.approved + y.skipped; }); done = d;
    redraw();
  }
  function redraw() { $("#bar").style.width = (total ? Math.round(100 * done / total) : 0) + "%"; $("#ndone").textContent = AR(done); $("#nleft").textContent = AR(Math.max(0, total - done)); }
  function loadState() {
    return api("GET", "/api/state").then(function (j) {
      years = j.years; j.topics.forEach(function (t) { topicName[t.key] = t.t; }); window.RV.topics = j.topics; window.RV.years = j.years;
      var sel = $("#year"); if (sel.options.length < 2) j.years.forEach(function (y) { sel.appendChild(el("option", { value: y.year, text: ARY(y.year) + " (" + y.span + ")" })); });
      sel.value = String(year); counts();
      if (window.RV.onState) window.RV.onState(j);
    });
  }
  function more(n) {
    if (loading) return loading;
    var where = after ? "&after=" + after : resume ? "&from=" + resume : "";
    loading = api("GET", "/api/next?n=" + (n || 8) + "&year=" + year + where).then(function (j) {
      loading = null; resume = "";
      var fresh = j.list.filter(function (p) { return !seen[p.id] && !pending.some(function (c) { return c.id === p.id; }); });
      if (j.list.length) after = j.list[j.list.length - 1].id;
      if (!fresh.length) endReached = true;
      fresh.forEach(function (p) { seen[p.id] = 1; queue.push(p); });
      if (queue[0] && queue[0].media[0]) { var im = new Image(); im.src = pic(queue[0].media[0]); }   // the next picture, ahead of time
    }, function (e) { loading = null; throw e; });
    return loading;
  }

  /* ---------- one tweet ---------- */
  function mediaView(p) {
    if (!p.media.length) return null;
    var box = el("div", { "class": "media" });
    p.media.forEach(function (m) {
      var img = el("img", { src: pic(m), alt: m.type === "video" ? "صورة المقطع" : "صورة في التغريدة", loading: "lazy", decoding: "async" });
      img.addEventListener("error", function () {
        if (m.sm && m.url && img.src.indexOf("twimg") < 0) img.src = small(m.url); else img.replaceWith(el("span", { "class": "note", text: "الصورة لم تعد متاحة" }));
      });
      var b = el("button", { type: "button", "aria-label": m.type === "video" ? "تشغيل المقطع" : "تكبير الصورة" },
        [img, m.type === "video" ? el("span", { "class": "play", text: "▶ اضغطوا لتشغيل المقطع" + (m.dur ? " (" + mmss(m.dur) + ")" : "") }) : null]);
      b.addEventListener("click", function () {
        if (m.type === "video") {
          var v = el("video", { controls: "", playsinline: "", preload: "auto", src: m.src || m.low || m.video, poster: pic(m) });
          v.addEventListener("error", function () { var x = m.low || m.video; if (m.src && x && v.getAttribute("src") !== x) { v.src = x; v.play(); } });
          b.replaceWith(v); var pp = v.play(); if (pp && pp.catch) pp.catch(function () {});
        }
        else { img.src = m.lg || (m.url + (m.url.indexOf("?") < 0 ? "?name=large" : "")); b.className = "full"; }
      });
      box.appendChild(b);
    });
    return box;
  }
  function chips(p) {
    var c = [el("span", { "class": "chip", text: day(p.date) })];
    if (p.feat) c.push(el("span", { "class": "chip feat", text: "★ من المختارة" }));
    p.sug.forEach(function (k) { c.push(el("span", { "class": "chip tp", text: topicName[k] || k })); });
    if (p.replyTo) c.push(el("span", { "class": "chip", text: "ردٌّ على @" + p.replyTo }));
    if (p.quote) c.push(el("span", { "class": "chip", text: "تقتبس تغريدة أخرى" }));
    return el("div", { "class": "meta" }, c);
  }
  function card(p, tail, cls) {
    return el("article", { "class": "card" + (cls ? " " + cls : ""), "data-id": p.id }, [chips(p), el("div", { "class": "text", dir: "auto", text: p.text || "(بدون نص)" }),
      cls === "peek" ? null : mediaView(p), cls === "peek" ? null : el("div", { "class": "foot" }, [el("a", { href: "https://x.com/i/status/" + p.id, target: "_blank", rel: "noopener noreferrer", text: "عرضها في إكس" })]), tail]);
  }
  var SAID = { approved: "احتفظتم بها", skipped: "استبعدتموها" };
  function finished(box, retry) {
    box.innerHTML = "";
    var left = total > done && Object.keys(seen).length;
    box.appendChild(el("div", { "class": "card done" }, [
      el("p", { text: total <= done ? "انتهت المراجعة" + (year ? " لهذه السنة" : "") + "، جزاكم الله خيرًا." : "لا توجد تغريدات أخرى الآن." }),
      left ? el("button", { type: "button", "class": "sm", text: "عرض التغريدات المؤجّلة", onclick: function () { seen = {}; after = ""; resume = ""; endReached = false; retry(); } }) : null]));
  }
  function render() {
    var box = $("#post");
    $("#keep").disabled = $("#hide").disabled = $("#later").disabled = !cur;
    $("#undo").disabled = !history.length;
    if (!cur) { finished(box, next); side(); return; }
    box.innerHTML = ""; box.appendChild(card(cur));
    store.set("rv-at-" + year, cur.id);
    side(); scrollTo(0, 0);
  }
  function side() {   // the next two, and the last three choices (each can be changed)
    var pk = $("#peek"), rc = $("#recent"), nx = cur ? queue.slice(0, 2) : [], last = history.slice(-3).reverse();
    pk.innerHTML = ""; rc.innerHTML = "";
    if (nx.length) { pk.appendChild(el("h2", { "class": "h2", text: "التالية" })); nx.forEach(function (p) { pk.appendChild(card(p, null, "peek")); }); }
    if (last.length) rc.appendChild(el("h2", { "class": "h2", text: "آخر ما اخترتم" }));
    last.forEach(function (h) {
      rc.appendChild(el("div", { "class": "r " + h.s }, [el("span", { "class": "pill", text: SAID[h.s] }), el("span", { "class": "t", dir: "auto", text: h.p.text || "(بدون نص)" }),
        el("button", { type: "button", "class": "lnk", text: "تغيير", onclick: function () { reopen(h.p); } })]));
    });
  }
  function reopen(p) {
    history = history.filter(function (h) { return h.p.id !== p.id; });
    choose(p, "pending"); done--; redraw();
    if (cur) queue.unshift(cur);
    cur = p; render(); toast("أعيدت للمراجعة");
  }
  function next() {
    cur = queue.shift() || null;
    if (cur || endReached) { render(); if (queue.length < 4 && !endReached) more().then(side, function () {}); return; }
    $("#post").innerHTML = ""; $("#post").appendChild(el("p", { "class": "note", text: "جارٍ التحميل…" }));
    more().then(next, function (e) { $("#post").innerHTML = ""; $("#post").appendChild(el("div", { "class": "card done" }, [el("p", { text: e.auth ? "انتهت مدة الدخول، أعيدوا فتح الصفحة." : "تعذّر الاتصال. تحققوا من الإنترنت." }), el("button", { type: "button", "class": "sm", text: "إعادة المحاولة", onclick: next })])); });
  }
  function decide(status) {
    if (!cur) return;
    choose(cur, status); history.push({ p: cur, s: status }); done++; redraw();
    toast(status === "approved" ? "✓ احتفظتم بها" : "✕ استبعدتموها");
    next();
  }
  $("#keep").addEventListener("click", function () { decide("approved"); });
  $("#hide").addEventListener("click", function () { decide("skipped"); });
  $("#later").addEventListener("click", function () { if (cur) { toast("أُجّلت"); next(); } });
  $("#undo").addEventListener("click", function () { var h = history[history.length - 1]; if (h) reopen(h.p); });

  /* ---------- a list, each tweet with its own buttons ---------- */
  function acts(p) {
    var s = chosen[p.id];
    if (s) return el("div", { "class": "state " + s }, [el("span", { text: (s === "approved" ? "✓ " : "✕ ") + SAID[s] }),
      el("button", { type: "button", "class": "lnk", text: "تراجع", onclick: function () {
        choose(p, "pending"); delete chosen[p.id]; history = history.filter(function (h) { return h.p.id !== p.id; }); done--; redraw(); swap(p); } })]);
    var b = function (st, cls, label) { return el("button", { type: "button", "class": "big " + cls, onclick: function () {
      choose(p, st); chosen[p.id] = st; history.push({ p: p, s: st }); done++; redraw(); swap(p); } }, [ico(st), el("span", { text: label })]); };
    return el("div", { "class": "row" }, [b("approved", "keep", "احتفظ"), b("skipped", "hide", "استبعد")]);
  }
  function lcard(p) { return card(p, acts(p), chosen[p.id]); }
  function swap(p) { var o = document.querySelector("#list [data-id='" + p.id + "']"); if (o) o.replaceWith(lcard(p)); }
  function fill(first) {
    var box = $("#list"), mb = $("#lnext");
    var add = function () { var n = queue.splice(0); items = items.concat(n); n.forEach(function (p) { box.appendChild(lcard(p)); });
      if (!items.length) finished(box, function () { fill(true); }); mb.classList.toggle("hidden", endReached || !items.length); mb.disabled = false; };
    if (first) { box.innerHTML = ""; items = []; }
    if (queue.length >= 10 || endReached) { add(); return; }
    mb.disabled = true; if (first) box.appendChild(el("p", { "class": "note", text: "جارٍ التحميل…" }));
    more(12).then(function () { if (first) box.innerHTML = ""; add(); }, function (e) { mb.disabled = false; if (first) box.innerHTML = ""; toast(e.auth ? "انتهت مدة الدخول" : "تعذّر الاتصال"); });
  }
  $("#lnext").addEventListener("click", function () { fill(false); });

  function setMode(m) {
    mode = m; store.set("rv-mode", m);
    document.body.classList.toggle("mode-list", m === "list");
    $("#one").classList.toggle("hidden", m !== "one"); $("#many").classList.toggle("hidden", m !== "list");
    document.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)); });
    if (m === "list") { if (cur) queue.unshift(cur); cur = null; fill(true); }
    else { queue = items.filter(function (p) { return !chosen[p.id]; }).concat(queue); items = []; chosen = {}; $("#list").innerHTML = ""; next(); }
  }
  document.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { if (b.getAttribute("data-mode") !== mode) setMode(b.getAttribute("data-mode")); }); });
  $("#year").addEventListener("change", function () {
    year = parseInt(this.value, 10) || 0; store.set("rv-year", year);
    queue = []; cur = null; items = []; chosen = {}; seen = {}; endReached = false; after = ""; resume = store.get("rv-at-" + year, "");
    counts(); if (mode === "list") fill(true); else next();
  });

  syncLine(); flush();
  loadState().catch(function () {});
  setMode(mode);

  /* «🔎 إخفاء تغريدة»: FIND, loaded when opened */
  var NONCE = document.currentScript && document.currentScript.nonce, fd = $("#find");
  if (fd) fd.addEventListener("toggle", function () { if (!fd.open || window.RV.find) return; window.RV.find = 1; window.RV.nonce = NONCE; var sc = document.createElement("script"); sc.src = "/find.js"; if (NONCE) sc.nonce = NONCE; document.body.appendChild(sc); });
})();
`;

/* «🔎 إخفاء تغريدة» on the review page: paste a link (X or the site) or type words, then take it off the site at once
   (review/find.js). Served at /find.js and loaded only when the box is opened, so the Sheikh's page stays small. */
const FIND = String.raw`
(function () {
  "use strict";
  var api = window.RV.api, day = window.RV.day, el = window.RV.el, $ = function (s) { return document.querySelector(s); };
  var css = document.createElement("style"); css.nonce = window.RV.nonce || "";
  css.textContent = ".frow{display:flex;gap:.5rem;margin-top:.6rem}.frow input{flex:1;min-width:0;font-size:1.1rem}.find .card .text{font-size:1.25rem}.find .card .big{font-size:1.15rem;min-height:3.4rem}";
  document.head.appendChild(css);
  $("#fbox").innerHTML = '<form id="fform" class="frow" role="search"><input type="search" id="fq" placeholder="الصقوا رابط التغريدة أو اكتبوا كلمات منها" aria-label="رابط التغريدة أو كلمات منها" autocomplete="off"><button class="go" type="submit">ابحث</button></form>'
    + '<p class="note">يقبل رابطها في إكس أو في الموقع. «أخفِها من الموقع الآن» يزيلها من الموقع خلال دقائق، ولا يمسّ حسابكم في إكس.</p><div id="fres"></div>';
  var SAY = { approved: "محفوظة", skipped: "مستبعدة", pending: "لم تُراجع" };
  function findCard(t) {
    var msg = el("p", { class: "note", "aria-live": "polite" });
    var btns = el("div", { class: "row" });
    function draw() {
      btns.replaceChildren();
      if (t.status !== "skipped") btns.appendChild(el("button", { type: "button", class: "big hide", text: "أخفِها من الموقع الآن", onclick: function (e) {
        var b = e.currentTarget; if (!confirm("إخفاء هذه التغريدة من الموقع الآن؟ تبقى في إكس كما هي.")) return;
        b.disabled = true; msg.textContent = "جارٍ الإخفاء…";
        api("POST", "/api/hide-now", { id: t.id, year: t.year }).then(function (j) {
          t.status = "skipped"; chip.textContent = SAY.skipped; draw();
          msg.textContent = j.committed ? "أُخفيت. تختفي من الموقع خلال دقائق." : "استُبعدت. تختفي من الموقع عند «تحديث الموقع» القادم.";
        }).catch(function (e) { b.disabled = false; msg.textContent = e.auth ? "انتهى الدخول، أعيدوا تحميل الصفحة." : "تعذّر الإخفاء، حاولوا مرة أخرى."; });
      } }));
      else btns.appendChild(el("button", { type: "button", class: "sm", text: "أعِدها (تظهر بعد «تحديث الموقع»)", onclick: function (e) {
        var b = e.currentTarget; b.disabled = true;
        api("PUT", "/api/reviews/" + t.id, { status: "approved", year: t.year }).then(function () { t.status = "approved"; chip.textContent = SAY.approved; draw(); msg.textContent = "أُعيدت إلى المحفوظة."; })
          .catch(function () { b.disabled = false; msg.textContent = "تعذّر ذلك، حاولوا مرة أخرى."; });
      } }));
    }
    var chip = el("span", { class: "chip", text: SAY[t.status] || t.status });
    draw();
    return el("div", { class: "card" }, [el("div", { class: "meta" }, [chip, t.feat ? el("span", { class: "chip feat", text: "مختارة" }) : null, el("span", { class: "chip", text: day(t.date) })]),
      el("div", { class: "text", dir: "auto", text: t.text || "(بدون نص)" }), el("p", { class: "foot" }, [el("a", { href: "https://x.com/i/status/" + t.id, target: "_blank", rel: "noopener", text: "التغريدة على إكس" })]), btns, msg]);
  }
  var ff = $("#fform");
  if (ff) ff.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = $("#fq").value.trim(), out = $("#fres"); if (!q) return;
    out.replaceChildren(el("p", { class: "note", text: "جارٍ البحث…" }));
    api("GET", "/api/find?q=" + encodeURIComponent(q)).then(function (j) {
      var head = j.list.length ? (j.byLink ? "" : "وُجدت " + (j.total || j.list.length) + (j.total > j.list.length ? "، وهذه أحدث " + j.list.length : "") + ".")
        : (j.byLink ? "لم أجد هذه التغريدة بين التغريدات المعروضة للمراجعة. الردود القصيرة والإعلانات لا تُنشر في الموقع أصلًا." : "لم أجد تغريدة فيها هذه الكلمات. جرّبوا كلمة أقصر.");
      out.replaceChildren.apply(out, [head ? el("p", { class: "note", text: head }) : null].filter(Boolean).concat(j.list.map(findCard)));
    }).catch(function (e) { out.replaceChildren(el("p", { class: "note", text: e.auth ? "انتهى الدخول، أعيدوا تحميل الصفحة." : "تعذّر البحث، حاولوا مرة أخرى." })); });
  });
  var q0 = $("#fq"); if (q0) q0.focus();
})();
`;
export const FIND_SOURCE = FIND;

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
      t.feat ? el("span", { class: "badge feat", text: "مختارة" }) : null,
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
    return el("div", { class: "item " + s }, [meta, el("p", { dir: "auto", text: textOf(t) || "(بدون نص)" }), window.RV.media(t),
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
    document.querySelectorAll("[data-mode-site]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.modeSite === j.mode)));
    $("#modeinfo").textContent = j.mode === "hide" ? "يظهر في الموقع كل التغريدات المعروضة للمراجعة (" + j.offered + ") إلا المستبعدة (" + j.hidden + ")، أي " + j.shown + " تغريدة، ومنها ما لم يُراجَع بعد."
      : "يظهر في الموقع المحفوظ فقط: " + j.approved + " تغريدة. ما لم يُراجَع لا يظهر.";
    $("#pubinfo").textContent = (j.last ? "آخر تحديث: " + day(j.last.at) + "." : "لم يُحدَّث الموقع بعد.") + " يُطبَّق تغيير الطريقة عند الضغط على «تحديث الموقع».";
  }
  /* ---------- «التقدم» ---------- */
  const N = n => new Intl.NumberFormat("ar-EG").format(n), pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
  const sbar = (k, h, total) => { const b = el("div", { class: "sbar" }), a = el("i", { class: "k" }), c = el("i", { class: "h" }); a.style.width = pct(k, total) + "%"; c.style.width = pct(h, total) + "%"; b.append(a, c); return b; };
  const whoName = r => r.name || (/^web:(admin|sheikh)$/.test(r.by) ? (r.by === "web:admin" ? "المسؤول (كلمة المرور)" : "الشيخ (كلمة المرور)") : r.by.replace(/^web:/, "").replace(/^tg:/, "تيليجرام "));
  const ago = iso => { if (!iso) return ""; const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 2 ? "الآن" : m < 60 ? "قبل " + N(m) + " دقيقة" : m < 1440 ? "قبل " + N(Math.round(m / 60)) + " ساعة" : day(iso); };
  async function progLoad() {
    const j = await api("GET", "/api/progress");
    let total = 0, k = 0, h = 0; j.years.forEach(y => { total += y.count; k += y.approved; h += y.skipped; });
    $("#pk").textContent = N(k); $("#ph").textContent = N(h); $("#pl").textContent = N(Math.max(0, total - k - h)); $("#pp").textContent = N(pct(k + h, total)) + "٪";
    $("#pbar").replaceWith(Object.assign(sbar(k, h, total), { id: "pbar" }));
    $("#pyears").replaceChildren(...j.years.map(y => el("div", { class: "yr" }, [el("div", {}, [el("b", { text: String(y.year) }), el("small", { text: y.span })]), sbar(y.approved, y.skipped, y.count),
      el("span", { class: "n", text: N(y.approved + y.skipped) + " / " + N(y.count) })])));
    $("#pwho").replaceChildren(...(j.reviewers.length ? j.reviewers.map(r => el("div", { class: "rv" }, [el("div", {}, [el("b", { text: whoName(r) }), el("small", { text: "آخر نشاط: " + ago(r.last) })]),
      el("div", { class: "n" }, [el("span", { class: "chip", text: "محفوظة " + N(r.approved) }), el("span", { class: "chip", text: "مستبعدة " + N(r.skipped) }), el("span", { class: "chip tp", text: "هذا الأسبوع " + N(r.week) })])]))
      : [el("p", { class: "note", text: "لم يراجع أحد بعد." })]));
    const byDay = Object.fromEntries(j.days.map(d => [d.d, d.n])), list = [], start = new Date(j.since + "T12:00:00Z");
    for (let i = 0; i < 14; i++) { const d = new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10); list.push([d, byDay[d] || 0]); }
    const max = Math.max(1, ...list.map(x => x[1]));
    $("#pdays").replaceChildren(...list.map(([d, n]) => { const bar = el("i", { title: d + ": " + n }); bar.style.height = Math.round(85 * n / max) + "%";
      return el("div", {}, [n ? el("b", { text: N(n) }) : null, bar, el("span", { text: new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { day: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z")) })]); }));
    const SAID = { approved: "محفوظة", skipped: "مستبعدة", pending: "أُرجعت" };
    $("#precent").replaceChildren(...(j.recent.length ? j.recent.map(r => el("div", { class: "r " + r.status }, [el("span", { class: "pill", text: SAID[r.status] || r.status }),
      el("span", { class: "t", dir: "auto", text: r.text || r.id }), el("small", { class: "note", text: whoName(r) + " · " + ago(r.at) })])) : [el("p", { class: "note", text: "لا اختيارات بعد." })]));
  }

  /* ---------- «المراجعون» ---------- */
  async function pplLoad() {
    const j = await api("GET", "/api/people");
    const row = (name, sub, btn) => el("div", { class: "pp" }, [el("span", {}, [el("b", { text: name }), el("br"), el("small", { text: sub })]), btn]);
    const rows = j.people.map(x => row(x.name, "رقمه " + x.tg + " · أُضيف " + day(x.added), el("button", { type: "button", text: "إزالة", onclick: async () => {
      if (!confirm("إزالة " + x.name + " من مراجعي البوت؟")) return;
      try { await api("DELETE", "/api/people/" + x.tg); toast("أُزيل"); pplLoad(); } catch (e) { toast("تعذّرت الإزالة"); } } })));
    j.fixed.filter(id => !j.people.some(x => x.tg === id)).forEach(id => rows.push(row("رقم " + id, "من إعداد REVIEWERS في Cloudflare (يُغيَّر هناك)", null)));
    $("#plist").replaceChildren(...(rows.length ? rows : [el("p", { class: "note", text: "لا أحد بعد." })]));
    $("#pknock").replaceChildren(...(j.knocks.length ? j.knocks.map(x => row(x.name, "رقمه " + x.tg + " · " + ago(x.at), el("button", { type: "button", text: "إضافة", onclick: () => add(x.tg, x.name) })))
      : [el("p", { class: "note", text: "لا طلبات." })]));
  }
  async function add(tg, name) {
    try { await api("POST", "/api/people", { tg, name }); $("#pmsg").textContent = "أُضيف " + name + ". يضغط /start في البوت ليبدأ."; pplLoad(); return true; }
    catch (e) { $("#pmsg").textContent = "تعذّرت الإضافة: تأكدوا من الرقم والاسم."; return false; }
  }
  $("#padd").addEventListener("submit", e => { e.preventDefault(); add($("#ptg").value.trim(), $("#pname").value.trim()).then(ok => { if (ok) $("#padd").reset(); }); });

  /* ---------- «الإحصاءات»: the site's anonymous counts (worker/stats.js) ---------- */
  const FROM = { direct: "مباشرة أو من تطبيق", google: "بحث Google", bing: "محركات بحث أخرى", wa: "واتساب", x: "إكس", tg: "تيليجرام", social: "شبكات أخرى", other: "مواقع أخرى", link: "رابط منسوخ", copy: "نص منسوخ", more: "مشاركة الهاتف", img: "صورة" };
  const SHARE = { wa: "واتساب", x: "إكس", tg: "تيليجرام", link: "نسخ الرابط", img: "صورة للحالة", more: "مشاركة الهاتف" };
  const hbars = (list, name) => { const max = Math.max(1, ...list.map(x => x[1]));
    return list.length ? list.map(([k, n]) => { const b = el("span", { class: "b" }), i = el("i"); i.style.width = Math.max(2, Math.round(100 * n / max)) + "%"; b.append(i);
      return el("div", { class: "hb" }, [el("span", { class: "l", title: name(k), text: name(k) }), b, el("span", { class: "v", text: N(n) })]); }) : [el("p", { class: "note", text: "لا شيء بعد." })]; };
  const tlist = (list, text) => list.length ? list.map(([id, n]) => el("div", { class: "tt" }, [el("a", { href: "https://mohaymid.com/tweet/" + id + "/", target: "_blank", rel: "noopener", dir: "auto", text: text[id] || id }), el("span", { class: "v", text: N(n) })]))
    : [el("p", { class: "note", text: "لا شيء بعد." })];
  const PAGES = { home: "الرئيسية", library: "كل الأقسام", search: "البحث", books: "الكتب والرسائل", articles: "المقالات", about: "عن الشيخ", schedule: "جدول الدروس", announcements: "الإعلانات", tazkiyat: "التزكيات", contact: "التواصل", lesson: "صفحات الدروس", other: "صفحات أخرى" };
  const days = (box, daily, kind, since, n) => {
    const byDay = {}; for (const r of daily) if (r.kind === kind) byDay[r.day] = r.n;
    const list = [], start = new Date(since + "T12:00:00Z");
    for (let i = 0; i < n; i++) { const d = new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10); list.push([d, byDay[d] || 0]); }
    const max = Math.max(1, ...list.map(x => x[1])); box.classList.toggle("many", n > 31);
    box.replaceChildren(...list.map(([d, v]) => { const bar = el("i", { title: d + ": " + v }); bar.style.height = Math.round(85 * v / max) + "%";
      return el("div", {}, [v && n <= 31 ? el("b", { text: N(v) }) : null, bar, el("span", { text: new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { day: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z")) })]); }));
  };
  const llist = (list, L) => list.length ? list.map(([id, n]) => el("div", { class: "tt" }, [el("a", { href: "https://mohaymid.com/lesson/" + encodeURIComponent(id) + "/", target: "_blank", rel: "noopener" },
      [el("span", { text: (L[id] && L[id].t) || id }), L[id] && L[id].s ? el("small", { class: "note", text: " · " + L[id].s }) : null]), el("span", { class: "v", text: N(n) })]))
    : [el("p", { class: "note", text: "لا شيء بعد." })];
  async function statsLoad() {
    const j = await api("GET", "/api/stats?days=" + $("#sdays").value), tot = k => j.total[k] || 0;
    const TOP = Object.fromEntries(j.topics.map(x => [x.key, x.t]));
    const tw = k => k === "tweets" || k === "tweet" || /^t[wy]-/.test(k);
    const pageName = k => k === "tweets" ? "التغريدات: فائدة اليوم" : k === "tweet" ? "التغريدات: صفحات التغريدات المفردة" : k.startsWith("tw-") ? "التغريدات: " + (TOP[k.slice(3)] || k.slice(3))
      : k.startsWith("ty-") ? "التغريدات: سنة " + N(Number(k.slice(3))) + " هـ" : PAGES[k] || j.names[k] || (k.startsWith("art-") ? "مقال: " + k.slice(4) : k);
    $("#sv").textContent = N(tot("visit")); $("#sp").textContent = N(tot("page")); $("#sl").textContent = N(tot("play")); $("#so").textContent = N(tot("open")); $("#sq").textContent = N(tot("ssearch") + tot("search"));
    const nv = Object.fromEntries(j.visit); $("#snew").textContent = tot("visit") ? "منها " + N(nv.new || 0) + " من متصفح جديد و" + N(nv.back || 0) + " لزائر عائد." : "لا زيارات مسجّلة في هذه المدة بعد.";
    days($("#sdaily"), j.daily, "visit", j.since, j.days); days($("#splayd"), j.daily, "play", j.since, j.days);
    $("#sfrom").replaceChildren(...hbars(j.from, k => FROM[k] || k));
    $("#spage").replaceChildren(...hbars(j.page.slice(0, 20), pageName));
    $("#sseries").replaceChildren(...hbars(j.series, k => k));
    $("#slive").textContent = tot("live") ? "فُتح " + N(tot("live")) + " مرة." : "لم يُفتح في هذه المدة بعد.";
    $("#splay").replaceChildren(...llist(j.play, j.lessons)); $("#sdone").replaceChildren(...llist(j.done, j.lessons)); $("#sdl").replaceChildren(...llist(j.dl, j.lessons)); $("#svplay").replaceChildren(...llist(j.vplay, j.lessons));
    $("#stwpage").replaceChildren(...hbars(j.page.filter(([k]) => tw(k)), pageName));
    $("#sshare").replaceChildren(...hbars(j.share, k => SHARE[k] || k));
    $("#sopen").replaceChildren(...tlist(j.open, j.text)); $("#stwplay").replaceChildren(...tlist(j.twplay || [], j.text)); $("#sstw").replaceChildren(...tlist(j.stw || [], j.text)); $("#sshared").replaceChildren(...tlist(j.shared, j.text)); $("#scopy").replaceChildren(...tlist(j.copy, j.text));
    $("#ssearch").replaceChildren(...hbars(j.search, k => k)); $("#ssearch0").replaceChildren(...hbars(j.search0, k => k));
    $("#sssearch").replaceChildren(...hbars(j.ssearch, k => k)); $("#sssearch0").replaceChildren(...hbars(j.ssearch0, k => k));
  }
  document.querySelectorAll("[data-stab]").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll("[data-stab]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    document.querySelectorAll("[data-spane]").forEach(p => p.classList.toggle("hidden", p.dataset.spane !== b.dataset.stab));
  }));
  $("#sdays").addEventListener("change", () => statsLoad().catch(() => toast("تعذّر التحميل")));

  const tabs = { review: $("#v-review"), all: $("#v-all"), prog: $("#v-prog"), ppl: $("#v-ppl"), stats: $("#v-stats"), pub: $("#v-pub"), lessons: $("#v-lessons") };
  document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => {
    const t = b.dataset.tab;
    for (const k in tabs) tabs[k].classList.toggle("hidden", k !== t);
    $("#acts").classList.toggle("hidden", t !== "review");
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    if (t === "all" && !tweets.length && year) loadYear(year).catch(() => toast("تعذّر التحميل"));
    if (t === "pub") pubLoad().catch(() => {});
    if (t === "prog") progLoad().catch(() => toast("تعذّر التحميل"));
    if (t === "ppl") pplLoad().catch(() => toast("تعذّر التحميل"));
    if (t === "stats") statsLoad().catch(() => toast("تعذّر التحميل"));
  }));
  document.querySelectorAll("[data-st]").forEach(b => b.addEventListener("click", () => { filter = b.dataset.st; shown = 40; draw(); }));
  let qt; $("#lq").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim(); shown = 40; draw(); }, 300); });
  $("#lyear").addEventListener("change", e => loadYear(+e.target.value).catch(() => toast("تعذّر التحميل")));
  $("#lsort").addEventListener("change", e => { sort = e.target.value; draw(); });
  $("#ltopic").addEventListener("change", e => { topicF = e.target.value; shown = 40; draw(); });
  $("#lmore").addEventListener("click", () => { shown += 40; draw(); });
  document.querySelectorAll("[data-mode-site]").forEach(b => b.addEventListener("click", async () => {
    try { await api("POST", "/api/mode", { mode: b.dataset.modeSite }); toast(b.dataset.modeSite === "hide" ? "الطريقة: كل التغريدات إلا المستبعدة" : "الطريقة: المحفوظ فقط"); pubLoad(); } catch (e) { toast("تعذّر الحفظ"); }
  }));
  $("#pub").addEventListener("click", async () => {
    if (!confirm("تحديث الموقع بكل التغريدات المحفوظة (في كل السنوات)، بنصّها المعدّل وموضوعاتها؟")) return;
    const b = $("#pub"); b.disabled = true; $("#pubmsg").textContent = "جارٍ النشر…";
    try { const j = await api("POST", "/api/publish", {}); $("#pubmsg").textContent = j.changed ? (j.mode === "hide" ? "تم: يظهر في الموقع كل التغريدات إلا " + j.hidden + " مستبعدة، بعد بضع دقائق." : "تم: " + j.count + " تغريدة محفوظة أُرسلت إلى الموقع، وتظهر بعد بضع دقائق.") : "لا جديد: الموقع فيه هذه الاختيارات نفسها."; pubLoad(); }
    catch (e) { $("#pubmsg").textContent = "تعذّر النشر (" + e.message + ")."; }
    b.disabled = false;
  });
  $("#hook").addEventListener("click", () => api("POST", "/api/bot", {}).then(() => { $("#hookmsg").textContent = "تم ربط البوت بهذا العنوان."; }, e => { $("#hookmsg").textContent = "تعذّر: " + e.message; }));
})();
`;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* the site's mark: an arch of the Madinah arcades with a star at its keystone (STAR in site/js/core.js) */
const MARK = `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M7 37V18a13 13 0 0 1 26 0v19"/><path d="M13 37V20a7 7 0 0 1 14 0v17"/><path d="M4 37h32"/></g><path d="M20 3l1.6 3.4L25 8l-3.4 1.6L20 13l-1.6-3.4L15 8l3.4-1.6z" fill="currentColor"/></svg>`;
const ICON_KEEP = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
const ICON_HIDE = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
const head = (nonce, title, css = CSS) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#ffffff"><title>${esc(title)}</title><link rel="preload" href="/fonts/naskh.woff2" as="font" type="font/woff2" crossorigin><style nonce="${nonce}">${css}</style></head>`;
const brand = `<div class="brand">${MARK}<div><b>مراجعة التغريدات</b><small>فضيلة الشيخ د. إبراهيم بن صالح المحيميد</small></div></div>`;

export function reviewPage({ nonce, admin, signOut }) {
  return `${head(nonce, "مراجعة التغريدات", admin ? CSS + DESK_CSS : CSS)}<body data-admin="${admin ? 1 : 0}">
<header><div class="hin">${brand}${admin ? `<nav class="seg" aria-label="الأقسام"><button type="button" data-tab="review" aria-pressed="true">المراجعة</button><button type="button" data-tab="all" aria-pressed="false">كل التغريدات</button><button type="button" data-tab="prog" aria-pressed="false">التقدم</button><button type="button" data-tab="lessons" aria-pressed="false">الدروس الجديدة<span id="lsn"></span></button><button type="button" data-tab="ppl" aria-pressed="false">المراجعون</button><button type="button" data-tab="stats" aria-pressed="false">الإحصاءات</button><button type="button" data-tab="pub" aria-pressed="false">النشر</button></nav>` : ""}${signOut ? `<form method="post" action="/logout"><button type="submit" class="out">خروج</button></form>` : ""}</div></header>
<main>
<section id="v-review">
  <details class="panel find" id="find"><summary>🔎 إخفاء تغريدة من الموقع</summary><div id="fbox"></div></details>
  <div class="panel"><div class="stats"><div><span class="num" id="ndone">…</span><span class="lbl">تمت مراجعتها</span></div><div><span class="num" id="nleft">…</span><span class="lbl">باقية</span></div>
    <div class="ctl"><select id="year" aria-label="السنة"><option value="0">كل السنوات</option></select>
    <div class="seg" role="group" aria-label="طريقة العرض"><button type="button" data-mode="one" aria-pressed="false">واحدة واحدة</button><button type="button" data-mode="list" aria-pressed="false">قائمة</button></div></div></div>
    <div class="bar" aria-hidden="true"><i id="bar"></i></div><div class="sync" id="sync" aria-live="polite"></div></div>
  <div id="one"><div id="post" aria-live="polite"></div><div class="peek" id="peek"></div><div id="recent"></div></div>
  <div id="many" class="hidden"><div class="grid" id="list"></div><button type="button" class="sm wide hidden" id="lnext">عرض المزيد</button></div>
</section>
${admin ? `<section id="v-all" class="hidden">
  <div class="filters"><select id="lyear" aria-label="السنة"></select><select id="lsort" aria-label="الترتيب"><option value="feat">المختارة أولًا</option><option value="newest">الأحدث أولًا</option><option value="oldest">الأقدم أولًا</option><option value="liked">الأكثر إعجابًا</option></select><select id="ltopic" aria-label="الموضوع"><option value="">كل الموضوعات</option><option value="none">بلا موضوع</option></select></div>
  <div class="filters"><input type="search" id="lq" placeholder="ابحث في النص" aria-label="ابحث في النص"></div>
  <div class="filters"><button type="button" class="sm" data-st="pending">لم تُراجع</button><button type="button" class="sm" data-st="approved">محفوظة</button><button type="button" class="sm" data-st="skipped">مستبعدة</button><button type="button" class="sm" data-st="all">الكل</button></div>
  <p class="note" id="lcount"></p><div class="list" id="items"></div><button type="button" class="sm hidden wide" id="lmore">المزيد</button>
</section>
<section id="v-prog" class="hidden">
  <div class="panel"><div class="stats"><div><span class="num k" id="pk">…</span><span class="lbl">محفوظة</span></div><div><span class="num h" id="ph">…</span><span class="lbl">مستبعدة</span></div><div><span class="num" id="pl">…</span><span class="lbl">باقية</span></div><div><span class="num" id="pp">…</span><span class="lbl">من المراجعة</span></div></div><div class="sbar" id="pbar"></div></div>
  <h2 class="h2">حسب المراجع</h2><div class="panel" id="pwho"></div>
  <h2 class="h2">آخر أسبوعين</h2><div class="panel"><div class="days" id="pdays"></div></div>
  <h2 class="h2">حسب السنة</h2><div class="panel" id="pyears"></div>
  <h2 class="h2">آخر الاختيارات</h2><div id="precent"></div>
</section>
<section id="v-lessons" class="hidden">
  <div class="panel"><h2>نشر الدروس الجديدة من تيليجرام</h2><div class="seg" role="group" aria-label="نشر الدروس الجديدة"><button type="button" data-lmode="auto" aria-pressed="false">تُنشر وحدها</button><button type="button" data-lmode="review" aria-pressed="false">بموافقتي</button></div>
  <p class="note" id="lsmode"></p><p class="note" id="lsupd"></p></div>
  <div id="lsbox" aria-live="polite"><p class="note">جارٍ التحميل…</p></div>
  <div id="lsbar" class="hidden"><button type="button" class="go wide" id="lssend">أرسل الاختيارات</button></div>
</section>
<section id="v-ppl" class="hidden">
  <div class="panel"><h2>مراجعو بوت تيليجرام</h2><p class="note">من في هذه القائمة يراجع في البوت. يجد كلُّ من يكتب إلى البوت رقمَه فيه، ويظهر هنا تحت «طلبات».</p><div id="plist"></div>
  <form id="padd" class="filters"><input id="pname" placeholder="الاسم" aria-label="الاسم" maxlength="60" required><input id="ptg" inputmode="numeric" placeholder="رقمه في تيليجرام" aria-label="رقمه في تيليجرام" pattern="[0-9]{3,15}" required><button class="go" type="submit">إضافة</button></form><p id="pmsg" class="note" aria-live="polite"></p></div>
  <div class="panel"><h2>طلبات</h2><p class="note">من كتب إلى البوت وليس مراجعًا (آخر ٢٠).</p><div id="pknock"></div></div>
  <div class="panel"><h2>المراجعة من المتصفح</h2><p class="note">من يدخل هذه الصفحة يُحدَّد في Cloudflare Access (أو بكلمتي المرور)، لا من هنا.</p></div>
</section>
<section id="v-stats" class="hidden">
  <div class="panel"><div class="stats"><div><span class="num" id="sv">…</span><span class="lbl">زيارة</span></div><div><span class="num" id="sp">…</span><span class="lbl">صفحة</span></div><div><span class="num" id="sl">…</span><span class="lbl">درس استُمع إليه</span></div><div><span class="num" id="so">…</span><span class="lbl">تغريدة فُتحت</span></div><div><span class="num" id="sq">…</span><span class="lbl">بحث</span></div>
    <div class="ctl"><select id="sdays" aria-label="المدة"><option value="7">آخر ٧ أيام</option><option value="30" selected>آخر ٣٠ يومًا</option><option value="90">آخر ٩٠ يومًا</option><option value="365">آخر سنة</option></select></div></div>
    <p class="note" id="snew"></p></div>
  <div class="seg sseg" role="group" aria-label="أقسام الإحصاءات"><button type="button" data-stab="over" aria-pressed="true">نظرة عامة</button><button type="button" data-stab="les" aria-pressed="false">الدروس</button><button type="button" data-stab="tw" aria-pressed="false">التغريدات</button><button type="button" data-stab="find" aria-pressed="false">البحث</button></div>
  <div data-spane="over">
    <h2 class="h2">الزيارات كل يوم</h2><div class="panel"><div class="days" id="sdaily"></div></div>
    <div class="sgrid"><div class="panel"><h2>من أين جاؤوا</h2><div id="sfrom"></div></div><div class="panel"><h2>أكثر الصفحات زيارة</h2><div id="spage"></div></div></div>
  </div>
  <div data-spane="les" class="hidden">
    <h2 class="h2">الاستماع كل يوم</h2><div class="panel"><div class="days" id="splayd"></div></div>
    <div class="sgrid"><div class="panel"><h2>السلاسل الأكثر استماعًا</h2><div id="sseries"></div></div><div class="panel"><h2>البث المتواصل ٢٤ ساعة</h2><p class="note" id="slive"></p></div></div>
    <h2 class="h2">أكثر الدروس استماعًا</h2><div class="panel" id="splay"></div>
    <h2 class="h2">سُمعت إلى آخرها</h2><div class="panel" id="sdone"></div>
    <h2 class="h2">أكثر الدروس تحميلًا</h2><div class="panel" id="sdl"></div>
    <h2 class="h2">المقاطع المرئية التي شُغّلت</h2><div class="panel" id="svplay"></div>
  </div>
  <div data-spane="tw" class="hidden">
    <div class="sgrid"><div class="panel"><h2>صفحات التغريدات</h2><div id="stwpage"></div></div><div class="panel"><h2>كيف شاركوا</h2><div id="sshare"></div></div></div>
    <h2 class="h2">أكثر التغريدات فتحًا</h2><div class="panel" id="sopen"></div>
    <h2 class="h2">أكثر التغريدات مشاركة</h2><div class="panel" id="sshared"></div>
    <h2 class="h2">أكثر التغريدات نسخًا</h2><div class="panel" id="scopy"></div>
    <h2 class="h2">أكثر المقاطع المرئية تشغيلًا</h2><div class="panel" id="stwplay"></div>
  </div>
  <div data-spane="find" class="hidden">
    <div class="sgrid"><div class="panel"><h2>البحث في المكتبة</h2><p class="note">من صفحة البحث ومربع البحث في الرئيسية (الدروس والتغريدات).</p><div id="sssearch"></div></div><div class="panel"><h2>بحث في المكتبة لم يجد درسًا ولا تغريدة</h2><div id="sssearch0"></div></div></div>
    <h2 class="h2">تغريدات فُتحت من البحث في المكتبة</h2><div class="panel" id="sstw"></div>
    <div class="sgrid"><div class="panel"><h2>البحث في التغريدات</h2><div id="ssearch"></div></div><div class="panel"><h2>بحث في التغريدات لم يجد شيئًا</h2><div id="ssearch0"></div></div></div>
  </div>
  <p class="note">عدّادات بلا أسماء ولا عناوين ولا ملفات تعريف: عدد لكل يوم فقط. الزيارات والدول والأجهزة كاملةً في Cloudflare Web Analytics.</p>
</section>
<section id="v-pub" class="hidden">
  <div class="panel"><h2>ما يظهر في الموقع</h2><div class="seg" role="group" aria-label="ما يظهر في الموقع"><button type="button" data-mode-site="approve" aria-pressed="true">المحفوظ فقط</button><button type="button" data-mode-site="hide" aria-pressed="false">الكل إلا المستبعد</button></div>
  <p class="note" id="modeinfo"></p></div>
  <div class="panel"><h2>تحديث الموقع</h2><p>يكتب اختياراتكم والطريقة المختارة في المستودع بتعديل واحد (مجلد tweets/)، فيُبنى الموقع من جديد بنصّها المعدّل وموضوعاتها. تظهر بعد بضع دقائق.</p>
  <p id="pubinfo" class="note"></p><button type="button" class="go" id="pub">تحديث الموقع</button><p id="pubmsg" aria-live="polite"></p></div>
  <div class="panel"><h2>بوت تيليجرام</h2><p>بعد نشر هذا العامل أول مرة، اضغطوا هنا ليرسل تيليجرام ضغطات الشيخ إلى هذا العنوان.</p><button type="button" class="sm" id="hook">ربط البوت</button><p id="hookmsg" aria-live="polite"></p></div>
</section>` : ""}
</main>
<div class="acts" id="acts"><div class="in">
  <div class="row"><button type="button" class="big keep" id="keep" disabled>${ICON_KEEP}<span>احتفظ</span></button><button type="button" class="big hide" id="hide" disabled>${ICON_HIDE}<span>استبعد</span></button></div>
  <div class="row"><button type="button" class="sm" id="undo" disabled>↩ تراجع</button><button type="button" class="sm" id="later" disabled>لاحقًا ←</button></div>
</div></div>
<div class="toast" id="toast" role="status"></div>
<script nonce="${nonce}">${SCRIPT}</script>${admin ? `<script nonce="${nonce}">${DESK}</script><script nonce="${nonce}" src="/lessons.js"></script>` : ""}</body></html>`;
}

export function loginPage({ nonce, error }) {
  return `${head(nonce, "الدخول: مراجعة التغريدات")}<body><header><div class="hin">${brand}</div></header>
<main><form class="login panel" method="post" action="/login"><label for="p">كلمة المرور</label><input type="password" id="p" name="p" autocomplete="current-password" required autofocus>
<button class="big" type="submit">دخول</button>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<p class="note">تبقون مسجّلين في هذا الهاتف ٩٠ يومًا.</p></form></main></body></html>`;
}

export const SCRIPT_SOURCE = SCRIPT, DESK_SOURCE = DESK;   // for tests (syntax check)
