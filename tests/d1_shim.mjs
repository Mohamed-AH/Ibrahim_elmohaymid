/* A stand-in for a Cloudflare D1 binding over Node's built-in SQLite (node:sqlite), for tests of review/ (no network, no wrangler). */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

export function d1(schemaFile = "") {
  const db = new DatabaseSync(":memory:");
  if (schemaFile) db.exec(fs.readFileSync(schemaFile, "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: r.changes } }; },
    _run: () => db.prepare(sql).run(...args),
  });
  return {
    prepare: sql => stmt(sql),
    batch: async list => { db.exec("BEGIN"); try { const r = list.map(s => s._run()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } },
    exec: sql => db.exec(sql),
    raw: db,
  };
}
