# موقع فضيلة الشيخ الدكتور إبراهيم بن صالح المحيميد

An Arabic (right-to-left) static website that organises the lessons, lectures and talks of الشيخ د. إبراهيم بن صالح المحيميد حفظه الله into an audio archive. It is a fork of [yahyaaljabri](https://github.com/Mohamed-AH/yahyaaljabri): same engine, design system, hosting and tests; different content and its own look («Riwaq»: arches, indigo and terracotta).

The material comes from three Telegram channels: [t.me/mohaymid](https://t.me/mohaymid) (official), [t.me/alnfjeizpzofcj](https://t.me/alnfjeizpzofcj) and [t.me/Ibrahim_elmohaymid_cours](https://t.me/Ibrahim_elmohaymid_cours) (recordings), plus a [YouTube channel](https://www.youtube.com/channel/UCfrMyVMyuIGMiGBzs98rYRw). Today the site holds 1,095 lessons in 48 series, all playing from our own audio storage. **Preview stage:** search engines are asked to stay away until the Sheikh approves (`PUBLIC=1` opens it).

## Deploy the preview (Cloudflare, once)

1. Cloudflare dashboard → Workers & Pages → Create → **Import a repository** → `Mohamed-AH/ibrahim_elmohaymid`.
2. Build command `node scripts/build.mjs`, deploy command `npx wrangler deploy` (both are the defaults read from `wrangler.jsonc`). Production branch `main`.
3. The site appears at `https://almuhaymid.<your-subdomain>.workers.dev`; every push to `main` redeploys.

## How it works

```
Telegram Desktop JSON exports ── tools/telegram_lessons.py ──► lessons.json (merged, de-duplicated, titled, grouped)
                                                                   │  data/telegram_overrides.json (manual fixes)
                                  tools/import_telegram.py ◄────────┘
                                          ▼
                               site/data/library.json ──► scripts/build.mjs ──► dist/ (~1,900 HTML pages) ──► Cloudflare
```

- **Export.** In Telegram Desktop: channel → ⋮ → Export chat history → Format: JSON. Media can be left out (or capped at a size): the JSON still lists every post with its file name, size and duration. Convert each export to `data/telegram/<channel>.jsonl` (first line: the channel; one post per line).
- **Merge.** `python tools/telegram_lessons.py` collapses posts of the same file (size + duration) across the channels (mohaymid, alnfjeizpzofcj and Ibrahim_elmohaymid_cours), merges a voice note and an m4a of the same lesson, takes each title from the caption, the file name, or the describing post before/after the audio (checked against the length stated in it), and assigns a series from the `SERIES` patterns at the top of the file. Lessons it cannot title, or that look like another speaker, are flagged.
- **Import.** `python tools/import_telegram.py` writes `site/data/library.json`, leaving out flagged lessons. Fix or approve one in `data/telegram_overrides.json`: `{"mohaymid-1234": {"title": "…", "series": "bukhari", "publish": true}}`.
- **Audio.** Until a lesson's audio is in our own storage, its page links to the Telegram post («استمع على تيليجرام»). `tools/fetch_audio.py` downloads the files through your own Telegram account (or takes them from a Telegram Desktop export), converts them to mono AAC 48 kbps and uploads them to R2, recording post -> URL in `site/data/media.json`; the build then shows the player. Setup and usage: [docs/audio-hosting.md](docs/audio-hosting.md).
- **Books and articles.** `data/writings.json` (chosen by hand from the official channel) -> `tools/import_writings.py` -> `site/data/books.json` + `site/data/articles.json`; the PDFs are hosted with `tools/fetch_docs.py` (like the audio). Pages `/books/`, `/articles/`, `/article/<id>/`. See [docs/writings.md](docs/writings.md).
- **Announcements.** Lesson posters («إعلانات الدروس») come from a Telegram bot the team sends them to; an hourly GitHub Action saves them and redeploys. See [docs/announcements.md](docs/announcements.md).

## Run it locally

```bash
node scripts/build.mjs && (cd dist && python3 -m http.server 8000)   # http://localhost:8000
```

Tests (Playwright + axe-core; `CHROMIUM=/path/to/chromium` to use an installed browser):

```bash
node tests/e2e.mjs http://localhost:8000 && node tests/xss_check.mjs http://localhost:8000 && node tests/a11y_check.mjs http://localhost:8000
node tests/bot_check.mjs   # the announcements bot against a fake Telegram API
# the docked player, with hosted audio faked for the Bukhari series:
MEDIA_JSON=tests/fixtures/media.json node scripts/build.mjs && node tests/player_check.mjs http://localhost:8000   # rebuild without MEDIA_JSON afterwards
```

## Still to do

- The Sheikh's opinion on the preview; then «الموقع الرسمي», a domain, `PUBLIC=1` in the build.
- The daily Telegram sync (`.github/workflows-parked/telegram-sync.yml`, docs/telegram-sync.md).
- YouTube import («الدروس المرئية»): add the secret `YOUTUBE_API_KEY`, then run *YouTube sync* once (mode `pr`); see [docs/youtube-sync.md](docs/youtube-sync.md).
- Export of the private «التفسير الموضوعي» group; review of the series names and the 130 left-out recordings with the team.
- Bio (`site/data/bio.json`), lesson schedule (`SCHEDULE` in `site/js/core.js`).
