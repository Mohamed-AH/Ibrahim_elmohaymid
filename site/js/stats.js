/* Anonymous counts, as on the sheikhmaher site: kept in memory and sent once, as one small request, when the page is hidden
   or closed, to /e on this site (worker/stats.js, <meta name="stats">). No cookies and no identifiers: the server keeps only a
   count per Riyadh day for each kind and key. The owner reads them in the review page's «الإحصاءات» tab.
     visit new|back · from <where the visit came from> · page <kind of page, section, series> · play / done / dl / vplay <lesson id>
     (started, heard to the end, downloaded, video played) · live open · open / copy / shared <tweet id> · share <channel> ·
     search / search0 <tweets search words, and those that found nothing> · ssearch / ssearch0 <the same for the library search,
     which shows tweets too> · stw <tweet id opened from the library search> · twplay <tweet id whose video was started>
   Links shared from the tweets pages carry ?s=<channel>, so a visit from a share is counted as such; the parameter is then taken
   off the address. */
const URL_ = document.querySelector('meta[name="stats"]')?.content || "";
const q = [];
export function track(kind, key) {
  if (!URL_ || key == null) return;
  q.push([kind, String(key).slice(0, 60)]);
  if (q.length >= 30) flush();   // a long visit (many pages, many lessons) sends in batches, each under the server's 40 events
}
const once = new Set();
export const trackOnce = (kind, key) => { if (once.has(kind + "\u0001" + key)) return; once.add(kind + "\u0001" + key); track(kind, key); };

/* searches: only the words someone settled on. Typing «عفو» passes through «عف»: while the next words start with (or are the start
   of) the last ones, they replace them. A search counts when a different one starts or the visitor leaves the page. */
const sq = {};   // kind ("search": the tweets, "ssearch": the library) -> the words being typed
export function trackSearch(words, found, kind = "search") {
  words = String(words || "").trim().replace(/\s+/g, " ");
  if (words.length < 3) return;
  const p = sq[kind];
  if (p && (words.startsWith(p.q) || p.q.startsWith(words))) { sq[kind] = { q: words, n: found }; return; }
  searchDone(kind); sq[kind] = { q: words, n: found };
}
function searchDone(kind) { const p = sq[kind]; if (!p) return; delete sq[kind]; if (/^ال.?$/.test(p.q)) return; track(kind, p.q); if (!p.n) track(kind + "0", p.q); }
/* the kind of page a path is (worker/stats.js KINDS.page): every lesson page counts as "lesson" (lessons count by play instead) */
export function pageKey(path) {
  const m = String(path || "/").match(/^\/(?:([a-z]+)\/(?:([^/]+)\/)?)?$/);
  if (!m) return "other";
  const [, a, b] = m, id = b ? decodeURIComponent(b) : "";
  if (!a) return "home";
  if (!b && /^(library|search|books|articles|about|schedule|announcements|tazkiyat|contact|tweets)$/.test(a)) return a;
  if (a === "section" && /^[a-z]{2,20}$/.test(id)) return "sec-" + id;
  if (a === "series" && /^[a-z0-9-]{2,40}$/.test(id)) return "ser-" + id;
  if (a === "article" && /^[a-z0-9-]{2,60}$/.test(id)) return "art-" + id;
  if (a === "lesson") return "lesson";
  return "other";
}

function flush() {
  for (const k of Object.keys(sq)) searchDone(k);
  if (!q.length || !URL_) return;
  const body = JSON.stringify({ e: q.splice(0) });
  try { if (!navigator.sendBeacon || !navigator.sendBeacon(URL_, new Blob([body], { type: "text/plain" }))) fetch(URL_, { method: "POST", body, keepalive: true }).catch(() => {}); } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
addEventListener("pagehide", flush);

/* once per page load: new or returning browser, and where the visit came from */
export function visit() {
  if (!URL_) return;
  let seen = false; try { seen = !!localStorage.getItem("seen"); localStorage.setItem("seen", "1"); } catch (e) {}
  const p = new URLSearchParams(location.search), s = p.get("s");
  let from = s && /^(wa|x|tg|link|img|more|copy)$/.test(s) ? s : "";
  if (!from) {
    let h = ""; try { h = new URL(document.referrer).hostname; } catch (e) {}
    from = !h ? "direct" : h === location.hostname ? "" : /(^|\.)google\./.test(h) ? "google" : /bing\.|duckduckgo|yandex|yahoo/.test(h) ? "bing"
      : /whatsapp/.test(h) ? "wa" : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h) ? "x" : /telegram|(^|\.)t\.me$/.test(h) ? "tg"
      : /facebook|instagram|snapchat|tiktok|youtube/.test(h) ? "social" : "other";
  }
  if (!from) return;   // a page opened from another page of the site: the visit was counted there
  track("visit", seen ? "back" : "new");
  track("from", from);
  if (s) { p.delete("s"); history.replaceState(history.state, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash); }
}
