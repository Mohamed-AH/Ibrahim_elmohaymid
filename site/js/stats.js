/* Anonymous counts, as on the sheikhmaher site: kept in memory and sent once, as one small request, when the page is hidden
   or closed, to /e on this site (worker/stats.js, <meta name="stats">). No cookies and no identifiers: the server keeps only a
   count per Riyadh day for each kind and key. The owner reads them in the review page's «الإحصاءات» tab.
     visit new|back · from <where the visit came from> · page <tweets page> · open <tweet id> · copy <id> · share <channel> ·
     shared <id> · search <words> · search0 <words that found nothing>
   Links shared from the tweets pages carry ?s=<channel>, so a visit from a share is counted as such; the parameter is then taken
   off the address. */
const URL_ = document.querySelector('meta[name="stats"]')?.content || "";
const q = [];
export function track(kind, key) { if (URL_ && key != null && q.length < 40) q.push([kind, String(key).slice(0, 60)]); }
const once = new Set();
export const trackOnce = (kind, key) => { if (once.has(kind + "\u0001" + key)) return; once.add(kind + "\u0001" + key); track(kind, key); };

/* searches: only the words someone settled on. Typing «عفو» passes through «عف»: while the next words start with (or are the start
   of) the last ones, they replace them. A search counts when a different one starts or the visitor leaves the page. */
let sq = null;
export function trackSearch(words, found) {
  words = String(words || "").trim().replace(/\s+/g, " ");
  if (words.length < 3) return;
  if (sq && (words.startsWith(sq.q) || sq.q.startsWith(words))) { sq = { q: words, n: found }; return; }
  searchDone(); sq = { q: words, n: found };
}
function searchDone() { if (!sq) return; const p = sq; sq = null; if (/^ال.?$/.test(p.q)) return; track("search", p.q); if (!p.n) track("search0", p.q); }

function flush() {
  searchDone();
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
