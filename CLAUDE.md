# CLAUDE.md — موقع فضيلة الشيخ الدكتور إبراهيم بن صالح المحيميد

Arabic audio archive for the lessons and lectures of **الشيخ د. إبراهيم بن صالح المحيميد حفظه الله** (أبو عبد الرحمن), from Madinah, who teaches a great deal in Africa. Fork of Mohamed-AH/yahyaaljabri (same engine, pipeline and tests); read `README.md` for the pipeline. That repo's CLAUDE.md explains the engine's conventions in full; the ones that matter here are repeated below.

## State (2026-12-04)
- **Preview stage**: built to show the Sheikh and get his opinion. Until he approves: the site says «موقع فضيلة الشيخ الدكتور», not «الموقع الرسمي» (`OFFICIAL_PRE` in `core.js`); `robots.txt` disallows everything (`PUBLIC=1` opens it); no domain yet (`SITE` = https://almuhaymid.emah84.workers.dev, `SITE_URL` overrides).
- Sources (Telegram Desktop JSON exports, metadata only, converted to `data/telegram/<channel>.jsonl`):
  - `mohaymid` — the official channel: announcements, live streams (not saved in it), ~95 recordings and short clips.
  - `alnfjeizpzofcj` — «تسجيلات الدروس الخاصة بالشيخ» (first recordings channel, a public supergroup), ~1,000 recordings since 2023-07.
  - `Ibrahim_elmohaymid_cours` — the second recordings channel (since 2026-07), ~480 recordings, mostly re-posts with indexes.
  - Not yet: the private «التفسير الموضوعي» group (t.me/+Q9l0ZFYtKjNiMjI0).
- Library: 1,114 lessons in 30 series (~800 hours). 130 left out: shorter than 5 min (voice notes to the group, «بث مباشر الآن»), untitled, or naming another scholar (العباد, الفوزان …) → `data/telegram_overrides.json` once a person decides.
- Audio is **not hosted yet**: `media.json` is empty, so the build shows every lesson with a link to its Telegram post (an empty media.json counts as "preview": once one file is hosted, only hosted lessons are published, as on the al-Jabri site). Hosting = R2 bucket + `tools/fetch_audio.py` (docs/audio-hosting.md).
- YouTube: channel UCfrMyVMyuIGMiGBzs98rYRw (`config.json`); not imported yet (needs `YOUTUBE_API_KEY`).
- Parked: `.github/workflows-parked/` (Telegram sync, posters bot, YouTube sync) and the Worker's R2 / contact / cron bindings (`wrangler.jsonc` comment). Move a workflow back to `.github/workflows/` once its secrets exist. The contact form is off (`CONTACT = false` in `core.js`: it needs Email Routing on a domain). Schedule, tazkiyat, bio: empty until the team supplies them (pages appear when filled).

## Series rules (`SERIES` in `tools/telegram_lessons.py`, drafted 2026-12-04, to review with the Sheikh's team)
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
