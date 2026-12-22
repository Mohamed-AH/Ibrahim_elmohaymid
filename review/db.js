/* The review database (D1, review/schema.sql). Every query the bot and the page need, in one place.
   Order: newest post first. "Next" = the newest unreviewed post older than the reviewer's cursor; at the end it starts again at the
   top, so posts skipped with «لاحقًا» come back. */

const now = () => new Date().toISOString();
const ROW = "id, created, year, text, kind, media, quote, likes, status, decided_at, decided_by";
export const STATUSES = ["new", "kept", "hidden"];
const parse = r => r && { ...r, media: (() => { try { return JSON.parse(r.media || "[]"); } catch { return []; } })() };

export function store(DB) {
  const one = (sql, ...a) => DB.prepare(sql).bind(...a).first();
  const all = async (sql, ...a) => (await DB.prepare(sql).bind(...a).all()).results || [];
  const yearSql = y => (y ? " AND year = ?" : "");
  const yearArg = y => (y ? [y] : []);

  const api = {
    async post(id) { return parse(await one(`SELECT ${ROW} FROM posts WHERE id = ?`, String(id))); },

    async me(who) { return (await one("SELECT who, year, cursor FROM reviewers WHERE who = ?", who)) || { who, year: 0, cursor: "" }; },
    async setMe(who, { year, cursor }) {
      const m = await api.me(who);
      await DB.prepare("INSERT INTO reviewers (who, year, cursor, updated) VALUES (?, ?, ?, ?) ON CONFLICT(who) DO UPDATE SET year = excluded.year, cursor = excluded.cursor, updated = excluded.updated")
        .bind(who, year ?? m.year, cursor ?? m.cursor, now()).run();
    },

    /* the next unreviewed posts after `before` (ISO time; "" = from the newest; `from` instead: that time included),
       wrapping round to the top once */
    async next(year = 0, before = "", n = 1, from = false) {
      const q = (b) => all(`SELECT ${ROW} FROM posts WHERE status = 'new'${yearSql(year)}${b ? (from ? " AND created <= ?" : " AND created < ?") : ""} ORDER BY created DESC LIMIT ?`, ...yearArg(year), ...(b ? [b] : []), n);
      let rows = await q(before);
      if (rows.length < n && before) rows = [...rows, ...(await q("")).filter(r => !rows.some(x => x.id === r.id))].slice(0, n);
      return rows.map(parse);
    },

    async counts(year = 0) {
      const rows = await all(`SELECT status, COUNT(*) AS n FROM posts WHERE 1 = 1${yearSql(year)} GROUP BY status`, ...yearArg(year));
      const c = { new: 0, kept: 0, hidden: 0 };
      for (const r of rows) c[r.status] = r.n;
      return { ...c, total: c.new + c.kept + c.hidden };
    },
    async years() {
      return all("SELECT year, COUNT(*) AS total, SUM(status = 'new') AS left, SUM(status = 'kept') AS kept FROM posts GROUP BY year ORDER BY year DESC");
    },
    /* the place of a post among its year's (or all) posts, newest = 1 */
    async place(p, year = 0) {
      const r = await one(`SELECT COUNT(*) AS n FROM posts WHERE created > ?${yearSql(year)}`, p.created, ...yearArg(year));
      return (r ? r.n : 0) + 1;
    },

    /* keep / hide / back to new -> { prev, changed }, or null when the post does not exist */
    async decide(id, status, who) {
      if (!STATUSES.includes(status)) throw new Error("bad status");
      const p = await one("SELECT status FROM posts WHERE id = ?", String(id));
      if (!p) return null;
      if (p.status === status) return { prev: p.status, changed: false };
      const at = now();
      await DB.batch([
        DB.prepare("UPDATE posts SET status = ?, decided_at = ?, decided_by = ? WHERE id = ?").bind(status, status === "new" ? null : at, status === "new" ? null : who, String(id)),
        DB.prepare("INSERT INTO decisions (post, status, prev, by, at) VALUES (?, ?, ?, ?, ?)").bind(String(id), status, p.status, who, at),
      ]);
      return { prev: p.status, changed: true };
    },
    /* undo this reviewer's last choice: the post goes back to what it was. Returns the post, or null when there is nothing to undo. */
    async undo(who) {
      const d = await one("SELECT n, post, prev FROM decisions WHERE by = ? AND undone = 0 ORDER BY n DESC LIMIT 1", who);
      if (!d) return null;
      await DB.batch([
        DB.prepare("UPDATE posts SET status = ?, decided_at = CASE WHEN ? = 'new' THEN NULL ELSE decided_at END, decided_by = CASE WHEN ? = 'new' THEN NULL ELSE decided_by END WHERE id = ?").bind(d.prev, d.prev, d.prev, d.post),
        DB.prepare("UPDATE decisions SET undone = 1 WHERE n = ?").bind(d.n),
      ]);
      return api.post(d.post);
    },

    /* the owner's list: by status, year and words, newest first, 50 a page */
    async list({ status = "", year = 0, q = "", offset = 0, limit = 50 } = {}) {
      const where = ["1 = 1"], args = [];
      if (STATUSES.includes(status)) { where.push("status = ?"); args.push(status); }
      if (year) { where.push("year = ?"); args.push(year); }
      for (const w of String(q).split(/\s+/).filter(Boolean).slice(0, 5)) { where.push("text LIKE ? ESCAPE '\\'"); args.push("%" + w.replace(/[\\%_]/g, c => "\\" + c) + "%"); }
      const total = (await one(`SELECT COUNT(*) AS n FROM posts WHERE ${where.join(" AND ")}`, ...args)).n;
      const rows = await all(`SELECT ${ROW} FROM posts WHERE ${where.join(" AND ")} ORDER BY created DESC LIMIT ? OFFSET ?`, ...args, Math.min(limit, 100), Math.max(0, offset | 0));
      return { total, rows: rows.map(parse) };
    },
    async kept() { return (await all(`SELECT ${ROW} FROM posts WHERE status = 'kept' ORDER BY created DESC`)).map(parse); },

    async getMeta(k) { const r = await one("SELECT v FROM meta WHERE k = ?", k); return r ? r.v : ""; },
    async setMeta(k, v) { await DB.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(v)).run(); },
  };
  return api;
}
