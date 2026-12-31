# Tweet review: the Sheikh keeps or leaves out his X tweets

Built like the sheikhmaher site's review desk, with one difference the owner asked for: **only tweets the Sheikh approves go on
the site** (sheikhmaher shows everything unless it is hidden). Nothing is ever deleted, on X or anywhere.

```
Apify export ─tools/tweets_merge.py─▶ tweets/collected/<year>.json ─┬─▶ review Worker (reads them from main on GitHub)
              tools/tweets_topics.py ▶ tweets/topics.json           │     ├ Telegram bot (the Sheikh)        review/bot.js
              tools/tweets_score.py  ▶ tweets/scores.json           │     └ review page (Sheikh, owner)     review/page.js
                                                                    │           choices in D1 (review/db.js)
                                       «تحديث الموقع» (owner) ──────┴─▶ tweets/approved.json, edits.json, topic_edits.json on main
                                                                          └▶ the site rebuilds: /tweets/ …  (scripts/build.mjs)
```

- **The tweets** live in this repo, one file per year: 5,337 from @njde8 (2012–2026). `tools/tweets_score.py` leaves out
  retweets, short replies («آمين», «جزاك الله») and lesson announcements, and marks the best 15% as featured, so **3,967** are
  offered for review. `tools/tweets_topics.py` suggests 1–2 of 11 topics for each (including «الدعوة في أفريقيا»).
- **Telegram bot** (for the Sheikh, light on a slow connection): one tweet per message, a year's featured ones first, then newest
  first, with «✅ احتفظ» and «✖️ استبعد»; «⏭ لاحقًا», «↩️ تراجع», «📅 السنوات», «📊 التقدم». Pictures come as Telegram's compressed copy
  of X's small size; a video is sent only when he taps «▶️ شاهد المقطع». It remembers where he stopped. Only the reviewers listed in
  «المراجعون» on the owner's page (or in the `REVIEWERS` secret) can use it.
- **Review page** `https://review.mohaymid.com/`: a light page with very large text (under 25 KB, no outside scripts; each choice is
  kept on the phone until it reaches the server). Two ways to read, remembered on the device: «واحدة واحدة» (one tweet with the next
  two under it and the last three choices, each can be changed) and «قائمة» (a list, each tweet with its own buttons; the default on
  wide screens). Fonts are the site's own Noto Naskh Arabic and Reem Kufi (one weight each, about 60 KB once, served by the Worker at
  `/fonts/` from `site/fonts/` on main and cached a year). The owner also gets «كل التغريدات», the sheikhmaher desk:
  a year at a time, filters, search, sort (featured first, newest, oldest, most liked), reword a tweet, change its topics, change any choice;
  «التقدم» (kept / left out / left overall and per year, each reviewer's counts and last activity, the last two weeks, the latest
  choices); «المراجعون» (add or remove the bot's reviewers by Telegram id and name, stored in D1; anyone who writes to the bot
  without being a reviewer is listed there to add with one press; the `REVIEWERS` secret still works); and «النشر» → «تحديث الموقع».
- **Pictures and videos (2026-12-29)**: the page and the bot show our copies from the private archive bucket `almuhaymid-x-archive`
  (binding `XMEDIA` in `review/wrangler.jsonc`, the same bucket as the site's), listed in `tweets/xmedia.json`
  (`tools/web_tweet_media.py`). The page loads them from `/x/<path>` on this Worker, after login, hidden tweets' too (the site's own `/x/`
  serves published tweets only): the 640 px picture first, the large one on tap, the light copy of a video on tap, with Range.
  The bot cannot give Telegram an address behind the login, so the Worker uploads the file to Telegram itself (streamed, at most
  50 MB; every light copy is smaller) and keeps Telegram's file id in D1, so the same picture or video is not uploaded twice.
  With no copy, or if ours fails, both fall back to X's own address as before.
- **Site**: `/tweets/` (by topic, by year, featured, newest), `/tweets/<topic>/`, `/tweets/<Hijri year>/`, `/tweet/<id>/`. Pictures and
  videos show from the archive (`worker/xmedia.js`, `tweets/xmedia.json`).
  Nothing changes on the site until the first «تحديث الموقع».

## Setup (once)

`npx wrangler` needs your Cloudflare login (`npx wrangler login`).

1. **Merge this pull request first.** The Worker reads the tweets from `main`. The merge changes nothing visible on the site.
2. **Database**: `npx wrangler d1 create almuhaymid-review` and put the printed `database_id` in `review/wrangler.jsonc`.
   The Worker makes its own tables on first use; no SQL file needs to be run.
3. **The bot**: @BotFather → `/newbot`, then `npx wrangler secret put REVIEW_BOT_TOKEN -c review/wrangler.jsonc`.
4. **Publishing**: a fine-grained GitHub token for this repo only, *Contents: read and write*:
   `npx wrangler secret put GH_TOKEN -c review/wrangler.jsonc`.
5. **Login**, one of:
   - **Cloudflare Access** (recommended): a Self-hosted application for `review.mohaymid.com`, login method *One-time PIN*, session
     1 month, *Allow* the Sheikh's (or his helper's) e-mail and yours; plus a second application for `review.mohaymid.com/tg` with
     a *Bypass* policy for *Everyone* (Telegram must reach the bot; it is checked by its own secret header). Then the secrets
     `ACCESS_TEAM` (`<team>.cloudflareaccess.com`), `ACCESS_AUD` (the application's AUD tag) and `ADMIN_EMAILS` (yours).
   - **Passwords**: the secrets `REVIEW_PASSWORD` (the Sheikh: review only), `ADMIN_PASSWORD` (you) and `SESSION_SECRET` (any long
     random text). One login lasts 90 days; 10 wrong passwords from one address lock it for 15 minutes.
6. **Deploy**: `npx wrangler deploy -c review/wrangler.jsonc`, open `https://review.mohaymid.com/`, tab «النشر», press «ربط البوت».
7. **Allow the bot's users**: each person sends /start to the bot, which answers with their Telegram id and lists them under
   «طلبات» in the tab «المراجعون»; press «إضافة» there (or type an id and a name). The `REVIEWERS` secret (ids, comma-separated)
   still works too. Send the Sheikh the bot's link.

## Publishing to the site

1. «النشر» → «ما يظهر في الموقع» chooses the way: **«المحفوظ فقط»** (default: only the tweets kept are published) or
   **«الكل إلا المستبعد»** (every tweet offered for review is published, except those left out, as on the sheikhmaher site).
   «تحديث الموقع» then commits `tweets/settings.json` (the way), `tweets/approved.json`, `tweets/hidden.json`, `tweets/edits.json`
   and `tweets/topic_edits.json` to `main` in one commit; the site rebuilds by itself. Pressing it again with nothing new makes
   no commit. Changing the way takes effect at the next «تحديث الموقع». Kept and left-out choices stay the same either way.
2. Pictures and videos: nothing to do; the site serves them from the archive (`tweets/xmedia.json`). For new posts, run
   `tools/archive_tweet_media.py` and `tools/web_tweet_media.py` again and commit `tweets/xmedia.json`.

## New lessons from Telegram («الدروس الجديدة», owner)

The Telegram sync (docs/telegram-sync.md) publishes ordinary new lessons by itself and leaves the rest here: listen, correct the
title or the series, «انشر» or «استبعد»; for a lesson already on the site, accept a change or keep it as it is. «أرسل الاختيارات»
makes one commit to `data/telegram_overrides.json`, which starts the sync job, and the site follows in a few minutes. The switch
«تُنشر وحدها / بموافقتي» makes every new lesson wait here. It uses the same `GH_TOKEN` as «تحديث الموقع».
Code: `review/lessons.js`, `review/lessons_page.js`.

## Hide one tweet fast («🔎 إخفاء تغريدة من الموقع»)

For a tweet already on the site that should come off now. On the review page, open «🔎 إخفاء تغريدة من الموقع» at the top, paste the
tweet's link (from X, or from mohaymid.com/tweet/…) or type a few words from it, then «أخفِها من الموقع الآن». In the bot, send the
link, or «ابحث» and words; each match comes with «🚫 أخفِها من الموقع الآن».

Either way the tweet is marked «مستبعدة» and one small commit goes to main with only `tweets/approved.json` (the id taken out) and
`tweets/hidden.json` (the id added). Nothing else waiting in «تحديث الموقع» is published by it. The site's build then runs as for any
commit, and the tweet is gone in a few minutes whichever way the site shows tweets. Without `GH_TOKEN` it is only marked, and leaves
with the next «تحديث الموقع». «أعِدها» puts it back among the kept ones; it shows again after «تحديث الموقع». Any logged-in
reviewer can do this. Code: `review/find.js` (`/api/find?q=`, `POST /api/hide-now {id, year}`), the page's `FIND` script (`/find.js`).

## Statistics («الإحصاءات», owner)

Every page of the site sends one small batch, when the page is hidden, to `/e` on the site itself (`worker/stats.js`, binding
`STATS` in `../wrangler.jsonc`: this same D1 database). Counted: visits (new or returning browser) and where they came from
(Google, WhatsApp, X, Telegram, a shared link …); the pages seen (home, the library, each section and series, the books, articles
and tweets pages; lesson pages together); each lesson started, heard to the end and downloaded, each lesson video played, and opens
of the 24-hour channel; each tweet opened, copied or shared and how (WhatsApp, X, Telegram, link, picture, the phone's own share);
and the words searched in the library (the search page and the home page's search box) and in the tweets, with those that found
nothing. The tab has four parts: نظرة عامة، الدروس، التغريدات، البحث. Lesson and series titles come from `site/data/library.json` on main.
Links shared from the tweets pages carry `?s=wa` (or `x`, `tg`, `link`, `more`, `copy`), so a visit from a share is counted as
such, and the page takes the parameter off the address. No cookies, IP addresses or identifiers: one count per Riyadh day and key,
only known kinds, at most five per visit for a key; rows older than 400 days are dropped. The table `stats` is made on first use.
`STATS=0 node scripts/build.mjs` builds the site without it. The tab reads `/api/stats?days=7|30|90|365`.

Each page view costs one Worker request and up to 40 D1 row writes (usually under 10): the free plan's 100,000 writes a day cover
about 10,000 page views a day. Countries and devices: Cloudflare → Analytics & Logs → Web Analytics → add mohaymid.com, then
build with `CF_BEACON_TOKEN=<its token>` (the security policy already allows its script).

## A newer export

`python3 -I tools/tweets_merge.py path/to/export.json`, then `python3 -I tools/tweets_topics.py` and `python3 -I tools/tweets_score.py`,
and commit `tweets/`. Tweets are matched by id; choices live in D1 and a merge never touches them.

## Tests

`node tests/review_check.mjs` (Node's own SQLite in place of D1, fake Telegram, GitHub and Access; also loads every real tweet) and
`node tests/tweets_check.mjs` (builds the site from a fixture tweets/ folder; run `node scripts/build.mjs` afterwards).
