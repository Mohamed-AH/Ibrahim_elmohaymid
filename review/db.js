/* The choices (D1, review/schema.sql): one row per tweet decided. The tweets themselves come from the repo (review/data.js).
   The Worker creates its tables itself on first use, so setup needs no SQL file run against the remote database. */

const now = () => new Date().toISOString();
export const STATUSES = ["pending", "approved", "skipped"];
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, year INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'skipped')), text TEXT, topics TEXT, at TEXT NOT NULL, by TEXT)",
  "CREATE INDEX IF NOT EXISTS reviews_year ON reviews (year, status)",
  "CREATE TABLE IF NOT EXISTS decisions (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, year INTEGER NOT NULL, status TEXT NOT NULL, prev TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS decisions_by ON decisions (by, n DESC)",
  "CREATE TABLE IF NOT EXISTS reviewers (who TEXT PRIMARY KEY, year INTEGER NOT NULL DEFAULT 0, cursor TEXT NOT NULL DEFAULT '', updated TEXT)",
  "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
];
const ready = new WeakMap();
export const ensureSchema = DB => { if (!ready.has(DB)) ready.set(DB, DB.batch(SCHEMA.map(s => DB.prepare(s))).catch(e => { ready.delete(DB); throw e; })); return ready.get(DB); };

export function store(DB) {
  const one = (sql, ...a) => DB.prepare(sql).bind(...a).first();
  const all = async (sql, ...a) => (await DB.prepare(sql).bind(...a).all()).results || [];
  const api = {
    /* { id: { status, text, topics, at, by } } for one year (or every year) */
    async reviews(year = 0) {
      const rows = year ? await all("SELECT id, status, text, topics, at, by FROM reviews WHERE year = ?", year) : await all("SELECT id, status, text, topics, at, by FROM reviews");
      return Object.fromEntries(rows.map(r => [r.id, { ...r, topics: r.topics ? JSON.parse(r.topics) : null }]));
    },
    /* decided counts per year: { 2021: { approved, skipped } } */
    async counts() {
      const out = {};
      for (const r of await all("SELECT year, status, COUNT(*) AS n FROM reviews WHERE status != 'pending' GROUP BY year, status")) (out[r.year] ||= { approved: 0, skipped: 0 })[r.status] = r.n;
      return out;
    },
    /* save a choice; text / topics: undefined keeps what is there, null clears it. -> { prev, changed } */
    async decide(id, year, status, who, { text, topics } = {}) {
      if (!STATUSES.includes(status)) throw new Error("bad status");
      const cur = await one("SELECT status, text, topics FROM reviews WHERE id = ?", String(id)), prev = cur ? cur.status : "pending";
      const t = text === undefined ? (cur ? cur.text : null) : text, tp = topics === undefined ? (cur ? cur.topics : null) : topics ? JSON.stringify(topics) : null;
      const changed = prev !== status || (cur ? cur.text : null) !== t || (cur ? cur.topics : null) !== tp;
      if (!changed) return { prev, changed: false };
      const at = now();
      await DB.batch([
        DB.prepare("INSERT INTO reviews (id, year, status, text, topics, at, by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(id) DO UPDATE SET status = ?3, text = ?4, topics = ?5, at = ?6, by = ?7")
          .bind(String(id), year, status, t, tp, at, who),
        DB.prepare("INSERT INTO decisions (id, year, status, prev, by, at) VALUES (?, ?, ?, ?, ?, ?)").bind(String(id), year, status, prev, who, at),
      ]);
      return { prev, changed: true };
    },
    /* undo this reviewer's last choice -> { id, year } of the tweet, or null */
    async undo(who) {
      const d = await one("SELECT n, id, year, prev FROM decisions WHERE by = ? AND undone = 0 ORDER BY n DESC LIMIT 1", who);
      if (!d) return null;
      await DB.batch([
        DB.prepare("UPDATE reviews SET status = ?, at = ?, by = ? WHERE id = ?").bind(d.prev, now(), who, d.id),
        DB.prepare("UPDATE decisions SET undone = 1 WHERE n = ?").bind(d.n),
      ]);
      return { id: d.id, year: d.year };
    },
    async all() { return all("SELECT id, year, status, text, topics FROM reviews"); },

    async me(who) { return (await one("SELECT who, year, cursor FROM reviewers WHERE who = ?", who)) || { who, year: 0, cursor: "" }; },
    async setMe(who, { year, cursor }) {
      const m = await api.me(who);
      await DB.prepare("INSERT INTO reviewers (who, year, cursor, updated) VALUES (?, ?, ?, ?) ON CONFLICT(who) DO UPDATE SET year = excluded.year, cursor = excluded.cursor, updated = excluded.updated")
        .bind(who, year ?? m.year, cursor ?? m.cursor, now()).run();
    },
    async getMeta(k) { const r = await one("SELECT v FROM meta WHERE k = ?", k); return r ? r.v : ""; },
    async setMeta(k, v) { await DB.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(v)).run(); },
  };
  return api;
}

/* The review queue, shared by the bot and the simple page: the next pending tweets after `after` (a tweet id) in a year's review
   order, wrapping round once (so «لاحقًا» comes back last); year 0 = the newest year that still has tweets left.
   -> { year, list: [tweet…], left: pending in that year } */
export async function nextPending(data, db, year, after = "", n = 1, from = false) {   // from: start at `after` itself (resuming)
  const years = (await data.years()).map(y => y.year);
  for (const y of year ? [year] : years) {
    const list = await data.year(y), done = await db.reviews(y);
    const pend = list.filter(t => !done[t.id] || done[t.id].status === "pending");
    if (!pend.length && !year) continue;
    const j = after ? list.findIndex(t => t.id === after) - (from ? 1 : 0) : -1;
    const rest = after && j >= -1 && list.some(t => t.id === after) ? [...pend.filter(t => list.indexOf(t) > j), ...pend.filter(t => list.indexOf(t) <= j)] : pend;
    return { year: y, list: rest.slice(0, n), left: pend.length };
  }
  return { year, list: [], left: 0 };
}
