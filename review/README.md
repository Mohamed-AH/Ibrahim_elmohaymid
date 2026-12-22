# Tweet review: the Sheikh keeps or hides his X posts

The Sheikh's account on X (`njde8`) has about 4,000 posts of his own (2012–2026; reposts and replies left out). Only the ones
**he keeps** go on his site. Nothing is ever deleted, on X or here: a post he does not keep simply stays in this database.

```
own_posts.json ──tools/import_tweets.mjs──▶ D1 "almuhaymid-review" ◀── Telegram bot (the Sheikh)     review/bot.js
                                              │                    ◀── review page (owner, Sheikh)   review/page.js
                                              │ «نشر» (owner): the kept posts only
                                              ▼
                              site/data/tweets.json on main ──▶ the site redeploys ──▶ /tweets/ …
                              tools/fetch_tweet_media.py copies their pictures and videos to R2 (media.json)
```

- **Telegram bot** (for the Sheikh, light on a slow connection): one post per message, newest first, with «✅ احتفظ» and
  «✖️ استبعد»; «⏭ لاحقًا», «↩️ تراجع», «📅 السنوات» (review one Hijri year), «📊 التقدم». Pictures come as Telegram's compressed copy of
  X's small size; a video is sent only when he taps «▶️ شاهد المقطع». It remembers where he stopped. Only Telegram ids in
  `REVIEWERS` can use it; anyone else is told their id and sees nothing.
- **Review page** `https://review.mohaymid.com/`: the same, in the browser, with very large text and buttons. About 10 KB, no fonts,
  no outside scripts; a choice is saved on the phone at once and sent when the connection allows (retried by itself).
  The owner also gets «كل التغريدات» (search, filter, change any choice) and «النشر».
- **Site**: `/tweets/` (newest 30 and the years), `/tweets/<Hijri year>/`, `/tweet/<id>/`. A post appears once its pictures and
  videos are in our R2 bucket. Until something is published, the site is unchanged.

## Setup (once, on your computer, in the repo)

Nothing here is created yet. `npx wrangler` needs your Cloudflare login (`npx wrangler login`).

1. **Database**
   ```
   npx wrangler d1 create almuhaymid-review            # put the printed database_id in review/wrangler.jsonc
   npx wrangler d1 execute almuhaymid-review --remote --file review/schema.sql -c review/wrangler.jsonc
   node tools/import_tweets.mjs /path/to/own_posts.json ~/tweets-import          # a folder OUTSIDE this repo (it is public)
   for f in ~/tweets-import/posts-*.sql; do npx wrangler d1 execute almuhaymid-review --remote --file "$f" -c review/wrangler.jsonc; done
   ```
   Importing again later (a newer export) adds new posts and keeps every decision already made.

2. **The bot**: in Telegram, @BotFather → `/newbot` (for example «مراجعة تغريدات الشيخ»). Keep it separate from the announcements bot.
   ```
   npx wrangler secret put REVIEW_BOT_TOKEN -c review/wrangler.jsonc    # the token BotFather gives
   npx wrangler secret put REVIEWERS -c review/wrangler.jsonc           # Telegram user ids, comma-separated: the Sheikh's, yours
   ```
   To learn an id: after step 5, have the person send /start to the bot; it answers with their id. Add it and put the secret again.

3. **Publishing**: a fine-grained GitHub token for this repo only, *Contents: read and write* (the posters bot's GH_TOKEN works too).
   `npx wrangler secret put GH_TOKEN -c review/wrangler.jsonc`

4. **Login to the page**, one of:
   - **Cloudflare Access** (recommended; free up to 50 people): Zero Trust → Access → Applications → *Self-hosted*,
     domain `review.mohaymid.com`, login method *One-time PIN* (a code by email), session duration 1 month, policy *Allow* the
     e-mails of the Sheikh (or his helper) and yours. Add a second application for `review.mohaymid.com/tg` with a *Bypass* policy
     for *Everyone* (Telegram must reach the bot; it is checked by its own secret header). Then:
     ```
     npx wrangler secret put ACCESS_TEAM -c review/wrangler.jsonc     # <team>.cloudflareaccess.com
     npx wrangler secret put ACCESS_AUD -c review/wrangler.jsonc      # the application's "Application Audience (AUD) Tag"
     npx wrangler secret put ADMIN_EMAILS -c review/wrangler.jsonc    # your e-mail: you get «كل التغريدات» and «النشر»
     ```
     The Worker checks Access's signed token itself, so the page cannot be reached around Access.
   - **Passwords** (if Access is not wanted): `REVIEW_PASSWORD` (the Sheikh: review only), `ADMIN_PASSWORD` (you), and
     `SESSION_SECRET` (any long random text, e.g. `openssl rand -hex 32`). One login keeps the phone signed in for 90 days;
     10 wrong passwords from one address lock it for 15 minutes.

5. **Deploy and connect the bot**
   ```
   npx wrangler deploy -c review/wrangler.jsonc
   ```
   Open `https://review.mohaymid.com/`, tab «النشر», press «ربط البوت» once. Then send the Sheikh the bot's link (t.me/<bot name>).

## Publishing to the site

1. «النشر» → «نشر في الموقع»: commits `site/data/tweets.json` (kept posts only: id, time, text, media links; no counts, no names) to
   `main`, which redeploys the site. Pressing it again with nothing new makes no commit.
2. `git pull && python tools/fetch_tweet_media.py` (same `.env` as `tools/fetch_audio.py`), then commit `site/data/media.json`.
   Posts appear on the site once their pictures and videos are hosted; text-only posts appear at once.

## Tests

`node tests/review_check.mjs` (add `REVIEW_EXPORT=/path/own_posts.json` to load the whole export too) and `node tests/tweets_check.mjs`.
They use Node's own SQLite in place of D1 and fake Telegram, GitHub and Access servers; no network, no wrangler.
