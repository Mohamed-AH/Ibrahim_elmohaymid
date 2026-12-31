# Daily YouTube sync

A GitHub Action (`.github/workflows/youtube-sync.yml`) runs three times a day (05:47, 13:23 and 21:41 Riyadh; a run with nothing new changes nothing), and on demand from the Actions tab → *YouTube sync* → *Run workflow*.

**What it does**
1. Reads the channel through the YouTube Data API (about 40 quota units a day; the limit is 10,000).
2. Adds new videos to `data/videos.jsonl`, rebuilds `site/catalogue.json`, checks the site still builds, and publishes the change. Cloudflare then redeploys.
3. Writes a summary on the run page: new lessons, lessons that disappeared, how many videos wait for review.

**What gets published automatically:** it is the Sheikh's own channel, so every video is published unless:
- its title names another speaker (a known scholar without the Sheikh, «لفضيلة الشيخ …» someone else, or a «ثناء/تزكية» clip where another scholar speaks about him);
- it is shorter than a minute or tagged `#shorts` (promos, Shorts);
- it is still live or a premiere that has not started (it appears on the next run);
- its id is listed in `config.json` → `held_videos`.

Titles lose the speaker («للشيخ الفاضل إبراهيم بن صالح المحيميد حفظه الله ورعاه»), emoji, bullets and hashtags; «محاضرة بعنوان X» becomes «محاضرة: X», as on the audio side. Series come from the title with the same patterns as the Telegram audio (`tools/telegram_lessons.py`), as video series (`v-<id>`) in «الدروس المرئية». Videos no pattern knows whose titles differ only in a part number («… الجزء 1», «… الجزء 2», «… الدرس السابع») become a numbered series of their own; the rest go to «محاضرات وكلمات مرئية».

**Live streams (owner 2026-12-17).** The weekly streams are titled only «القناة الرسمية للشيخ إبراهيم المحيميد». Such a video takes the title, series and number of the Telegram recording of the same session: an audio lesson in `site/data/library.json` dated from the day the stream began (Riyadh time; a day earlier is allowed) to two days later, at most 2 min longer than the stream and at most a quarter (at least 10 min) shorter (the stream includes the waiting before the lesson). The length comes from `library.json`, else from `media.json`. **What was taught comes first** (2026-12-31): when the video's description names a book («مختصر صحيح البخاري الشيخ الدكتور/…», `described()`), or the official channel's «يبث الآن …» post within 30 minutes of the stream's start does, or a post of the two days before that links this video (`announced()`, `data/telegram/mohaymid.jsonl`), only a recording of that book can be its session; with none, a stream of at least 15 min takes the book's name, and the recording takes over if it comes later. The books are listed in `ANNOUNCED` / `DESCRIBED` (today only مختصر صحيح البخاري). Any other stream is **held back** and listed in the run summary («HELD»); it appears by itself once its recording is imported, or give it a title by hand: `python manage.py edit <id> --title-ar "…" --series <series>`.

**Video and audio.** Any video that is the same session as an audio lesson (a stream matched as above, or a titled upload of the same length to 3 % within 3 days) records it as `"audio"` in `site/catalogue.json`: the video page shows «الاستماع إلى الدرس الصوتي» and the audio page «مشاهدة على يوتيوب».

Playlists that `config.json` maps to a series (`playlist_series`: playlist id → series id) fill in lessons whose title no pattern recognises; disagreements between title and playlist are listed in the run summary, never applied silently (see `docs/data-formats.md`).
Videos deleted/made private on YouTube are marked `REMOVED` and disappear from the site. Your manual curation (series, lesson number, Arabic title, approvals/rejections) is never overwritten.
Safety stops: if more than 3 lessons would vanish, or YouTube answers only partly, the run fails and **publishes nothing** (you get GitHub's failure email).

## One-time setup (owner)
1. GitHub repo → Settings → Secrets and variables → Actions:
   - **Secrets → New repository secret:** `YOUTUBE_API_KEY` = your key. (Your local `.env` is not visible to GitHub.) In Google Cloud, restrict the key to *YouTube Data API v3*.
   - The channel is set in `config.json` (`channel_id`: UCfrMyVMyuIGMiGBzs98rYRw); no variable is needed.
2. Settings → Actions → General → Workflow permissions → **Read and write permissions** (needed to commit).
3. Run it once by hand (Actions → YouTube sync → Run workflow; mode `pr` to review the first import as a pull request) and read the summary.
4. If you turn on branch protection for `main` later, the Action can no longer push directly: add the repository variable `SYNC_MODE` = `pr` (and tick "Allow GitHub Actions to create pull requests" in the same Actions settings page). It then opens a daily pull request that you merge.

## Your side of the workflow
`data/videos.jsonl` (text) is now the source of truth; `videos.db` is a local working copy.
- After `git pull`: `python tools/videos_text.py load` rebuilds your local `videos.db`.
- After curating with `manage.py`: `python tools/videos_text.py dump`, then `python build_catalogue.py`, then commit `data/videos.jsonl` and `site/catalogue.json`.
- Once, when convenient: `git rm --cached videos.db` and commit (keeps your local file, stops tracking the binary).
