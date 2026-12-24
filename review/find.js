/* Finding one tweet fast, and taking it off the site at once (owner 2026-12-24: «if a particular tweet needs to be hidden we
   should make it easy to find and hide it»). Used by the review page's «🔎 إخفاء تغريدة» box and by the bot, where the Sheikh
   can paste a link.
     parseRef(q)   a tweet id from a link on X (x.com/…/status/<id>, twitter.com, mobile.twitter.com), a link on the site
                   (mohaymid.com/tweet/<id>/), or the bare id
     findTweets    by link or id (its year comes from the id), else by words over every year (Arabic letters unified)
     hideNow       marks it «مستبعدة» and commits only that change to main (out of approved.json, into hidden.json), so it
                   leaves the site in a few minutes whichever way the site shows tweets, without publishing anything else */
import { REPO } from "./data.js";

export function parseRef(q) {
  const s = String(q || "").trim();
  const m = s.match(/(?:x\.com|twitter\.com)\/[^\s/]+\/status(?:es)?\/(\d{5,25})/i) || s.match(/\/tweet\/(\d{5,25})(?:\/|$|[?#])/) || s.match(/^(\d{5,25})$/);
  return m ? m[1] : "";
}
/* the Gregorian year an X id was made in (ids since 2010 carry their time) */
export const idYear = id => { try { return new Date(Number(BigInt(id) >> 22n) + 1288834974657).getUTCFullYear(); } catch { return 0; } };
const norm = s => String(s || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

/* -> { list: [{ id, year, date, text, feat, media, status }], byLink } (newest first; at most `limit`) */
export async function findTweets(data, db, q, limit = 20) {
  const id = parseRef(q), out = [];
  const withStatus = async list => { const rv = {}; for (const y of new Set(list.map(t => t.year))) Object.assign(rv, await db.reviews(y)); return list.map(t => ({ ...t, ...(rv[t.id] && rv[t.id].text ? { text: rv[t.id].text } : {}), status: rv[t.id] ? rv[t.id].status : "pending" })); };
  if (id) {
    const y = idYear(id), years = (await data.years()).map(x => x.year);
    for (const yr of years.includes(y) ? [y, ...years.filter(x => x !== y)] : years) { const t = (await data.year(yr)).find(x => x.id === id); if (t) { out.push(t); break; } }
    return { list: await withStatus(out), byLink: true, id };
  }
  const terms = norm(q).split(/\s+/).filter(w => w.length > 1).slice(0, 8);
  if (!terms.length) return { list: [], byLink: false };
  const edited = {};
  for (const r of Object.entries(await db.reviews())) if (r[1].text) edited[r[0]] = norm(r[1].text);
  for (const { year } of await data.years()) {
    for (const t of await data.year(year)) if (terms.every(w => norm(t.text).includes(w) || (edited[t.id] || "").includes(w))) out.push(t);
  }
  out.sort((a, b) => b.date.localeCompare(a.date));
  return { list: await withStatus(out.slice(0, limit)), byLink: false, total: out.length };
}

/* -> { changed, committed } ; committed false when GH_TOKEN is missing (it then leaves at the next «تحديث الموقع») */
export async function hideNow(env, db, t, who, commit, fetcher = fetch) {
  await db.decide(t.id, t.year, "skipped", who);
  if (!env.GH_TOKEN) return { changed: true, committed: false };
  const read = async path => {
    const r = await fetcher(`https://api.github.com/repos/${REPO}/contents/${path}?ref=main`, { headers: { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github.raw+json", "user-agent": "almuhaymid-review", "x-github-api-version": "2022-11-28" } });
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`GitHub answered ${r.status} on ${path}`);
    const j = await r.json().catch(() => []); return Array.isArray(j) ? j.map(String) : [];
  };
  const [approved, hidden] = await Promise.all([read("tweets/approved.json"), read("tweets/hidden.json")]);
  const a = approved.filter(x => x !== t.id), h = [...new Set([...hidden, t.id])].sort();
  const r = await commit(env, { "tweets/approved.json": JSON.stringify(a, null, 1) + "\n", "tweets/hidden.json": JSON.stringify(h, null, 1) + "\n" },
    `Tweets: hide ${t.id} now (review page or bot)`, fetcher);
  return { changed: r.changed, committed: true };
}
