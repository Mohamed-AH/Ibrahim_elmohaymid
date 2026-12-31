/* «الدروس الجديدة» (owner 2026-12-31): the lessons from Telegram that wait for a person before they reach the site.
   tools/tg_gate.py (.github/workflows/telegram-sync.yml) writes data/telegram_review.json; the owner decides here, and each batch of
   decisions is one commit to data/telegram_overrides.json, which starts that job again: it publishes them and shortens the list.
     lessonsState    the waiting list, each item with `sent` once it is decided and the job has not run yet; the series; the mode
     decideLessons   [{ id, act: "yes" | "no", title?, series? }] -> the commit
     setLessonsMode  "auto" (ordinary lessons publish by themselves) | "review" (every new lesson waits) */
import { REPO } from "./data.js";

const REVIEW = "data/telegram_review.json", OVERRIDES = "data/telegram_overrides.json", SETTINGS = "data/telegram_settings.json", LIBRARY = "site/data/library.json";
export const LMODES = ["auto", "review"];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const OLD = ["changed", "replaced", "gone"];            // items about a lesson already on the site
const pretty = o => JSON.stringify(o, null, 1) + "\n";

/* straight from main through the API: raw.githubusercontent.com may be five minutes behind a decision just made */
async function read(env, path, dflt, fetcher) {
  const r = await fetcher(`https://api.github.com/repos/${REPO}/contents/${path}?ref=main`, { headers: { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github.raw+json",
    "user-agent": "almuhaymid-review", "x-github-api-version": "2022-11-28" } });
  if (r.status === 404) return dflt;
  if (!r.ok) throw new Error(`GitHub answered ${r.status} on ${path}`);
  return r.json();
}

/* is this item already decided in the overrides? (the job has not taken it off the list yet) */
function decided(x, ov) {
  const o = has(ov, x.id) ? ov[x.id] : null;
  if (!o) return "";
  if (OLD.includes(x.why)) return o.publish === false ? "yes" : (o.change || {})[x.key] === "ok" ? "yes" : (o.change || {})[x.key] === "no" ? "no" : "";
  return o.publish === true ? "yes" : o.publish === false ? "no" : "";
}

async function load(env, fetcher) {
  const [rv, ov, lib] = await Promise.all([read(env, REVIEW, { items: [] }, fetcher), read(env, OVERRIDES, {}, fetcher), read(env, LIBRARY, { series: [] }, fetcher)]);
  return { rv, ov, series: lib.series.map(s => ({ id: s.id, title: s.title })) };
}

export async function lessonsState(env, fetcher = fetch) {
  const [{ rv, ov, series }, st] = await Promise.all([load(env, fetcher), read(env, SETTINGS, {}, fetcher)]);
  return { updated: rv.updated || "", mode: LMODES.includes(st.mode) ? st.mode : "auto", series, items: rv.items.map(x => ({ ...x, sent: decided(x, ov) })) };
}

const cleanTitle = s => String(s || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);

/* the overrides after the decisions; throws { bad } when one cannot be published as it is */
export function applyDecisions(items, ov, series, list, today) {
  const by = new Map(items.map(x => [x.id, x])), out = { ...ov }, ids = new Set(series.map(s => s.id));
  const fail = m => { throw Object.assign(new Error(m), { bad: true }); };
  let yes = 0, no = 0;
  for (const d of list) {
    const x = by.get(String(d && d.id));
    if (!x || !["yes", "no"].includes(d.act)) fail("unknown lesson");
    const o = { ...(has(out, x.id) ? out[x.id] : {}) }, note = `review site, ${today}`;
    d.act === "yes" ? yes++ : no++;
    if (x.why === "changed" || (x.why === "replaced" || x.why === "gone") && d.act === "no") {
      out[x.id] = { ...o, change: { ...(o.change || {}), [x.key]: d.act === "yes" ? "ok" : "no" } };
      if (x.to && !x.to_live && d.act === "no") out[x.to] = { ...(has(out, x.to) ? out[x.to] : {}), publish: false, same_as: x.id, note };   // the old page stays, the second copy is hidden
    } else if (x.why === "replaced" || x.why === "gone") {
      out[x.id] = { ...o, publish: false, ...(x.to ? { same_as: x.to } : {}), note };                                      // its old link leads to the new one
      if (x.to) out[x.to] = { ...(has(out, x.to) ? out[x.to] : {}), publish: true, note };
    } else if (d.act === "no") out[x.id] = { ...o, publish: false, note };
    else {
      const title = cleanTitle(d.title) || x.title || "", sid = String(d.series || x.series || "");
      if (title.length < 3) fail("title");
      if (sid !== x.series && !ids.has(sid) || !sid) fail("series");
      out[x.id] = { ...o, publish: true, ...(title !== x.title ? { title } : {}),
        ...(sid !== x.series ? { series: sid, ...(sid.startsWith("af-") ? {} : { africa: false }) } : {}), note };           // the series picked by hand wins over the Africa rule
    }
  }
  return { overrides: out, yes, no };
}

export async function decideLessons(env, list, commit, fetcher = fetch) {
  if (!Array.isArray(list) || !list.length || list.length > 1000) throw Object.assign(new Error("bad request"), { bad: true });
  const { rv, ov, series } = await load(env, fetcher);
  const r = applyDecisions(rv.items, ov, series, list, new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10));
  await commit(env, { [OVERRIDES]: pretty(r.overrides) }, `Lessons: ${r.yes} accepted, ${r.no} left out (from the review page)`, fetcher);
  return { ok: true, yes: r.yes, no: r.no };
}

export async function setLessonsMode(env, mode, commit, fetcher = fetch) {
  await commit(env, { [SETTINGS]: pretty({ mode }) }, mode === "review" ? "Lessons: every new lesson waits for approval" : "Lessons: ordinary new lessons publish by themselves", fetcher);
  return { ok: true, mode };
}
