#!/usr/bin/env node
/* Load the Sheikh's X posts into the review database (D1 "almuhaymid-review", review/schema.sql).

     node tools/import_tweets.mjs <export.json> <out-dir>
     npx wrangler d1 execute almuhaymid-review --remote --file review/schema.sql -c review/wrangler.jsonc
     for f in <out-dir>/posts-*.sql; do npx wrangler d1 execute almuhaymid-review --remote --file "$f" -c review/wrangler.jsonc; done

   <export.json>: the Apify twitter-scraper output (one array, e.g. own_posts.json). Reposts and replies are left out.
   <out-dir> gets posts-001.sql … (400 posts each) and summary.txt. Keep it OUT of this repository: the repo is public and posts the
   Sheikh hides must never leave the database. Running the files again is safe: decisions already made are kept (review/posts.js). */
import fs from "node:fs";
import path from "node:path";
import { toPost, upsertSql } from "../review/posts.js";

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: node tools/import_tweets.mjs <export.json> <out-dir>"); process.exit(2); }
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
if (path.resolve(out).startsWith(repo + path.sep)) { console.error("refusing to write inside the repository (it is public): choose a folder outside it"); process.exit(2); }

const rows = JSON.parse(fs.readFileSync(src, "utf8"));
if (!Array.isArray(rows)) { console.error("expected a JSON array"); process.exit(2); }
const seen = new Map();
for (const r of rows) { const p = toPost(r); if (p && !seen.has(p.id)) seen.set(p.id, p); }
const posts = [...seen.values()].sort((a, b) => b.created.localeCompare(a.created));
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (/^posts-\d+\.sql$/.test(f)) fs.rmSync(path.join(out, f));
const N = 400;
for (let i = 0; i < posts.length; i += N)
  fs.writeFileSync(path.join(out, `posts-${String(i / N + 1).padStart(3, "0")}.sql`), posts.slice(i, i + N).map(upsertSql).join("\n") + "\n");
const by = (k) => posts.reduce((m, p) => (m[p[k]] = (m[p[k]] || 0) + 1, m), {});
const summary = `${posts.length} posts (of ${rows.length} rows; reposts, replies and duplicates left out)\n`
  + `kinds: ${JSON.stringify(by("kind"))}\nHijri years: ${JSON.stringify(by("year"))}\n`
  + `newest ${posts[0] ? posts[0].created : "-"}, oldest ${posts.length ? posts[posts.length - 1].created : "-"}\n`;
fs.writeFileSync(path.join(out, "summary.txt"), summary);
console.log(summary + `-> ${Math.ceil(posts.length / N)} SQL files in ${out}`);
