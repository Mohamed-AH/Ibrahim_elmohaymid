-- The review database (D1 "almuhaymid-review", binding DB in review/wrangler.jsonc). It holds only the choices: the tweets
-- themselves are read from this repo (tweets/collected/<year>.json on main), as on the sheikhmaher site. Nothing is deleted:
-- a tweet with no row here is "pending", and only "approved" ones are published.
--   npx wrangler d1 execute almuhaymid-review --remote --command "<this file's text>"  or  --file review/schema.sql
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,          -- tweet id
  year INTEGER NOT NULL,        -- the file it is in (Gregorian year)
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'skipped')),
  text TEXT,                    -- reworded by the owner, or NULL to keep the tweet as written
  topics TEXT,                  -- JSON array of topic keys chosen, or NULL to keep the suggestion
  at TEXT NOT NULL,             -- when (UTC)
  by TEXT                       -- tg:<Telegram id> | web:<email or role>
);
CREATE INDEX IF NOT EXISTS reviews_year ON reviews (year, status);
-- every choice, so the bot's «تراجع» can undo the last one
CREATE TABLE IF NOT EXISTS decisions (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, year INTEGER NOT NULL, status TEXT NOT NULL, prev TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS decisions_by ON decisions (by, n DESC);
-- where each bot user is: the year chosen (0 = newest with tweets left) and the last tweet shown
CREATE TABLE IF NOT EXISTS reviewers (who TEXT PRIMARY KEY, year INTEGER NOT NULL DEFAULT 0, cursor TEXT NOT NULL DEFAULT '', updated TEXT);
-- last publish, failed password attempts
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- bot reviewers added from the owner's page «المراجعون» (the REVIEWERS secret still counts too)
CREATE TABLE IF NOT EXISTS people (tg TEXT PRIMARY KEY, name TEXT NOT NULL, added TEXT NOT NULL, by TEXT);
-- the 20 latest people who wrote to the bot without being reviewers, so the owner can add them with one press
CREATE TABLE IF NOT EXISTS knocks (tg TEXT PRIMARY KEY, name TEXT NOT NULL, at TEXT NOT NULL);
