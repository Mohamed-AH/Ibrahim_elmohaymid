-- The review database (D1 "almuhaymid-review", binding DB in review/wrangler.jsonc). Nothing is ever deleted:
-- a post is "new" until the Sheikh (or the owner) keeps or hides it, and only "kept" posts are ever published.
--   npx wrangler d1 execute almuhaymid-review --remote --file review/schema.sql -c review/wrangler.jsonc
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,                    -- the X status id
  created TEXT NOT NULL,                  -- ISO time, UTC
  year INTEGER NOT NULL,                  -- Hijri year (review one year at a time)
  text TEXT NOT NULL,
  kind TEXT NOT NULL,                     -- text | photo | video
  media TEXT NOT NULL DEFAULT '[]',       -- JSON, see review/posts.js
  quote TEXT NOT NULL DEFAULT '',         -- link to the post it quotes
  likes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'kept', 'hidden')),
  decided_at TEXT,
  decided_by TEXT                         -- tg:<Telegram id> | web:<email or role>
);
CREATE INDEX IF NOT EXISTS posts_queue ON posts (status, created DESC);
CREATE INDEX IF NOT EXISTS posts_year ON posts (year, status, created DESC);

-- every choice, so a choice can be undone and the owner can see who decided what
CREATE TABLE IF NOT EXISTS decisions (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  post TEXT NOT NULL,
  status TEXT NOT NULL,
  prev TEXT NOT NULL,
  by TEXT NOT NULL,
  at TEXT NOT NULL,
  undone INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS decisions_by ON decisions (by, n DESC);

-- where each reviewer is: the year chosen (0 = all) and the last post shown (so the bot starts where he stopped)
CREATE TABLE IF NOT EXISTS reviewers (
  who TEXT PRIMARY KEY,
  year INTEGER NOT NULL DEFAULT 0,
  cursor TEXT NOT NULL DEFAULT '',
  updated TEXT
);

-- small settings: last publish, failed password attempts
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
