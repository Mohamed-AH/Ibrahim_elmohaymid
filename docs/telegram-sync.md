# Telegram sync

Three times a day (06:35, 14:20 and 22:10 Riyadh; GitHub often starts these late) `.github/workflows/telegram-sync.yml`:

1. reads the new posts of t.me/mohaymid, t.me/alnfjeizpzofcj and t.me/Ibrahim_elmohaymid_cours (`tools/tg_sync.py`) and appends
   them to `data/telegram/<channel>.jsonl`. Older posts are never rewritten, except the «فهرس» posts: the team keeps editing them,
   and they decide a lesson's series and number, so an edited one is taken over;
2. imports them (`tools/telegram_lessons.py`, `tools/import_telegram.py`: the same rules, overrides and spelling fixes as by hand);
3. downloads, converts and uploads the new audio to R2 (`tools/fetch_audio.py`, for an hour a run, newest first; what is left or
   fails is done on the next run; *Run workflow* takes a longer time, 270 minutes for a big catch-up). A lesson is on the site only once its audio is hosted;
4. decides what may go live and what waits for a person (`tools/tg_gate.py`);
5. builds the site, runs `tests/e2e.mjs` and `tests/xss_check.mjs`, and pushes to `main` (which deploys);
6. sends a summary through a Telegram bot to the chats in `SYNC_NOTIFY` (optional).

## What waits, and where to decide

On the review site, https://review.mohaymid.com, tab «الدروس الجديدة»:

- the whole first catch-up, and any run that brings more than 30 new lessons at once;
- recordings with no title, or that may be another speaker's;
- a change to a lesson already on the site (title, series, number), usually from a new «فهرس»; it stays as it was meanwhile;
- an old lesson that would be folded into another recording, or disappear.

Everything else goes live by itself, also while other lessons wait. The switch «تُنشر وحدها / بموافقتي» makes every new lesson wait
(`data/telegram_settings.json`). Sending decisions makes one commit to `data/telegram_overrides.json`; that starts the job again
(without reading Telegram) and the site follows in a few minutes. The list itself is `data/telegram_review.json`, written by the job only.

The job stops without publishing, and the summary says why, when the build or a test fails or the Telegram login no longer works.
When Telegram asks it to wait more than two minutes it stops reading and continues on the next run. Only one run at a time.

## One-time setup

Until it is done each start ends at once with the note "not set up yet" (green, no failure e-mails).

1. **A reading-only Telegram account.** The one made for the al-Jabri site can be used, with a login line of its own: do not copy
   that site's line, because Telegram may cancel a login used from two places at once. It needs to join nothing: the channels are public.
2. **Its login line.** In this folder on your computer, with your `.env` (for `TG_API_ID` / `TG_API_HASH`): `python tools/tg_login.py`.
   Enter that account's phone number and the code Telegram sends to it. It prints one long line: that line is the login, like a password.
3. **GitHub secrets** (repository, Settings > Secrets and variables > Actions > *New repository secret*): `TG_API_ID`, `TG_API_HASH`,
   `TG_SESSION` (the line from step 2), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (from `.env`).
4. **The review site**: deploy it again for the new tab: `npx wrangler deploy -c review/wrangler.jsonc`. It needs the `GH_TOKEN` it
   already uses for «تحديث الموقع».
5. **Summaries (optional):** secret `TELEGRAM_BOT_TOKEN` (any bot you have pressed *Start* in) and, in the tab *Variables*,
   `SYNC_NOTIFY` = your Telegram user id (several: comma-separated).
6. Start the first run by hand: Actions > *Telegram sync* > *Run workflow*. Then open «الدروس الجديدة» on the review site.

## Stopping it

Actions > *Telegram sync* > ⋯ > *Disable workflow*. To cancel the login itself: in Telegram on the reading account,
Settings > Devices > end the session (the next run then stops and says so). A new login is step 2 again.

## Checking it offline

`pip install telethon && python tests/tg_sync_check.py`: post conversion (every stored post's text round-trips), appending only newer
posts, taking over an edited index, the gate's rules, the summary, and a real day with a new index. The review tab:
`node tests/review_check.mjs`.
