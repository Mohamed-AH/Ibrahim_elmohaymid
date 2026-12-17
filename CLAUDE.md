# CLAUDE.md — موقع فضيلة الشيخ الدكتور إبراهيم بن صالح المحيميد

Arabic audio archive for the lessons and lectures of **الشيخ د. إبراهيم بن صالح المحيميد حفظه الله** (أبو عبد الرحمن), from Madinah, who teaches a great deal in Africa. Fork of Mohamed-AH/yahyaaljabri (same engine, pipeline and tests); read `README.md` for the pipeline. That repo's CLAUDE.md explains the engine's conventions in full; the ones that matter here are repeated below.

## State (2026-12-04)
- **Preview stage**: built to show the Sheikh and get his opinion. Until he approves: the site says «الموقع الرسمي لفضيلة الشيخ الدكتور» (owner 2026-12-04; `OFFICIAL_PRE` in `core.js`); `robots.txt` disallows everything (`PUBLIC=1` opens it); domain **mohaymid.com** (owner 2026-12-04; `SITE` in `core.js`, `SITE_URL` overrides; the workers.dev address still works). Audio bucket can go on `media.mohaymid.com` (`fetch_audio.py --relink`); Email Routing on the domain would allow the contact form.
- Sources (Telegram Desktop JSON exports, metadata only, converted to `data/telegram/<channel>.jsonl`):
  - `mohaymid` — the official channel: announcements, live streams (not saved in it), ~95 recordings and short clips.
  - `alnfjeizpzofcj` — «تسجيلات الدروس الخاصة بالشيخ» (first recordings channel, a public supergroup), ~1,000 recordings since 2023-07.
  - `Ibrahim_elmohaymid_cours` — the second recordings channel (since 2026-07), ~480 recordings, mostly re-posts with indexes.
  - Not yet: the private «التفسير الموضوعي» group (t.me/+Q9l0ZFYtKjNiMjI0).
- Library: 1,176 lessons in 49 series in library.json, 1,095 of them published (2026-12-17: 81 Madagascar recordings that `merge_same_title` had joined under the generic caption are separate again and wait for upload; series `juz-amma` «التفسير الموضوعي لجزء عم» (africa) holds alnfjeizpzofcj-1186 and -1226, owner); before: 1,095 lessons in 48 series (one more re-post hidden); before: 1,096 lessons in 48 series (1,108 after the 2026-12-04 audit, less 12 re-posts hidden 2026-12-15/16; before: 1,114 in 30 series) (~800 hours). 130 left out: shorter than 5 min (voice notes to the group, «بث مباشر الآن»), untitled, or naming another scholar (العباد, الفوزان …) → `data/telegram_overrides.json` once a person decides.
- Audio: **all 1,096 lessons hosted** (2026-12-16 evening; 1,009 that afternoon, 684 on 2026-12-15 evening, 564 that morning, 379 on 2026-12-14; files shared by two lessons are re-posts: hide one with `same_as` in overrides; media.json from the owner's run, files on media.mohaymid.com; the Worker's R2 binding `MEDIA` → `almuhaymid-media` for `/dl/`). The rest is uploaded by the owner with `tools/fetch_audio.py` on his computer (bucket `almuhaymid-media`, docs/audio-hosting.md; t.me is blocked from cloud sessions). **Only hosted lessons are published (owner 2026-12-17: «publish after upload is complete»):** `scripts/build.mjs` leaves out lessons with no file in media.json (and series with none hosted); `SHOW_UNHOSTED=1` shows them, `MEDIA_JSON` test builds keep all. New lessons appear once the owner runs `fetch_audio.py` and commits media.json.
- **Pre-release audit (2026-12-17, owner-approved fixes):** report in the project's Claude Docs («Pre-release audit»). Re-posted lessons carry `pd` and show «تاريخ النشر» (second channel, or ≥6 lessons of a series posted one day; `import_telegram.py`); a date-shaped audio title tag (`tag_date`) is the recording date. Uthmani Quran text is made plain in `clean()` (`plain_quran`). Titles get `tidy()` in the importer (hamza list, «أبي داود», spacing) and `data/title_spelling.json`. Madagascar lessons take their audio tag as title where it names the lesson (after the merges, so ids stay). Repeated titles in a series get a number/date suffix at render (`l.dis`, `init()`). Counts use `counted()` (درس واحد، درسان، ٣ دروس، ١١ درسًا). No /announcements/ page while there are no posters. `merge_same_title` no longer joins lessons titled with the generic Madagascar caption (`MG_GENERIC`): it had hidden 81 distinct recordings. `tests/player_check.mjs` / `playlist_check.mjs` still use the al-Jabri fixture ids and do not run here.
- Accounts (`LINKS`): Telegram ×3, YouTube, X njde8, TikTok njde8388nt3, Instagram ibrrahimmohaymid, WhatsApp channel (all called the Sheikh's own in the official channel). Not added: TikTok ab_mohanad1/ab_mohanad51 (the student who broadcasts), fan pages (إرشاد المريد on Facebook, AlqnatAldktwr on X).
- YouTube: channel UCfrMyVMyuIGMiGBzs98rYRw (`config.json`); not imported yet (needs `YOUTUBE_API_KEY`).
- **Home-screen icon (2026-12-15, owner chose «الباب», the doorway, from three drafts):** `tools/make_icons.mjs` draws it and writes `site/apple-touch-icon.png` (180, opaque), `site/icons/icon-*.png` + `maskable-*.png` (192/512), `favicon.ico` and `favicon.svg`; rerun it after a design change and commit the PNGs. `scripts/build.mjs` writes `manifest.webmanifest` (name `OFFICIAL_NAME`, short name `SHORT_NAME` «المحيميد», ar/rtl, standalone, indigo). `shell.html` has the apple-* tags; the status bar is `black-translucent`, so `.top` and `.drawer-h` pad by `env(safe-area-inset-top)`. No service worker (not needed for Add to Home Screen).
- Parked: `.github/workflows-parked/` (Telegram sync, posters bot, YouTube sync) and the Worker's R2 / contact / cron bindings (`wrangler.jsonc` comment). Move a workflow back to `.github/workflows/` once its secrets exist. The contact form is off (`CONTACT = false` in `core.js`: it needs Email Routing on a domain). Schedule, tazkiyat, bio: empty until the team supplies them (pages appear when filled).

## Series rules (`SERIES` in `tools/telegram_lessons.py`, drafted 2026-12-04, to review with the Sheikh's team)
- **Channel indexes decide first** (`tools/channel_indexes.py`, audit 2026-12-04): the «فهرس/فهرسة» posts give series + number (the label's number or ordinal; the place in the list when the index does not number) and, for «فهرس محاضرات», the title. `python tools/channel_indexes.py` lists them. Links to the private channel t.me/c/2096489988 (part of اللؤلؤ والمرجان, the Spanish بلوغ المرام) are not exported.
- Re-posted copies (same series + number, same length or one unknown) merge (`merge_copies`). Length alone is NOT a copy test (tried: many unrelated recordings share a length within 2 s).
- A book taught again (`split_cycles`): lesson 1/2 again, or after 180 days without a lesson → `<id>-2`, `<id>-3` with the Hijri year in the title; indexed lessons never split.
- Review sheet with open questions (رياض الصالحين joint sessions, missing مسند numbers …): `/mnt/project-files/almuhaymid-preview/series-audit.xlsx`.
- مختصر صحيح البخاري: the Friday sessions in Jeddah and the ones streamed on Telegram are one series (owner 2026-12-04): numbered 1–127 by the second channel's index and titles, then the unnumbered sessions of the recordings channel by date.
- The title decides, the post around it is the fallback. Titles come from the caption's lines up to the speaker line (`caption_title`), without «جديد …» banners, hashtags and emoji; «محاضرة بعنوان: X» → «محاضرة: X».
- Madagascar lessons (مركز المهاجرين والأنصار، with Malagasy translation) are one series `madagascar` in section «دروس أفريقيا» (`africa`), whatever the book.
- A دورة's lessons stay together in `dawrat`; numbered books get `n` (`NUMBERED` in `import_telegram.py`; `ordinal()` reads «السابع والثمانون», «الخامس بعد المائة»).
- One-off clips and talks with no book go to «فوائد وتوجيهات» (`misc`).

## Design: "Riwaq" (the arcade), 2026-12-04 — the owner asked for a look of its own, not the al-Jabri site's
- Arches of the Madinah arcades as the recurring shape: the mark (`STAR` in `core.js`, an arch with a star at its keystone), series covers (`.art`, arched doorways), the home hero's tall arch framing the latest lesson, and the dark bands' lower edge (`--edge`, a row of arcade openings).
- Palette: parchment `#f3ead9` light, Saharan indigo `#16224a` for bands and header, terracotta `#a63f17` / `#ec8a52` as the one sharp accent, Madinah palm green `#1f6b4a` only for «حفظه الله» and one cover colour. Lattice of interlocking circles as the pattern.
- Fonts (Fontsource, OFL, in `site/fonts/`): Reem Kufi (headings, titles, buttons), Noto Naskh Arabic (reading text), Aref Ruqaa (the Sheikh's name only).
- Motion: the hero arch rises (clip-path), hero lines and section chips stagger in, the band lattice drifts slowly; all off under `prefers-reduced-motion`.
- The overrides live in the "Riwaq layer" at the end of `styles.css`; the home band has the class `band-hero` (light, unlike other bands).

## Conventions (from the engine, keep)
- Arabic, RTL; Arabic text never gets `letter-spacing`; Hijri dates only; digits in titles Arabic-Indic.
- Name: «الشيخ د. إبراهيم بن صالح المحيميد» + «حفظه الله».
- URLs are real paths (`/series/<id>/`, `/lesson/<id>/` …); build links with `href.*`.
- Old iOS Safari support; every external string through `esc()`, user input through `cleanQuery()`, URLs through `safeUrl()`.
- Icons: Lucide (+ Simple Icons brand marks). No third-party scripts. Never commit secrets.

## Content integrity (important)
- Do not invent biographical or scholarly content. Bio and wording come from the Sheikh's team.
- Only the Sheikh's own lessons: flagged ones (other speakers) stay out until a person approves them.
- Fix data in the importer or `data/telegram_overrides.json`, never by hand-editing `site/data/library.json`.

## Testing
`node tests/e2e.mjs`, `node tests/xss_check.mjs`, `node tests/a11y_check.mjs` against a served `dist/` (Playwright; `CHROMIUM=/opt/pw-browsers/chromium`). 2026-12-04: e2e 25/25, xss pass; a11y: the newest axe-core reports `label-content-name-mismatch` on links whose aria-label adds a count to the visible text (brand, series tiles) — review.
