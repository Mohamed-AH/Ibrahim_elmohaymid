#!/usr/bin/env python3
"""Build site/catalogue.json from videos.db (the Sheikh's YouTube channel).

Series come from the title, with the same patterns as the Telegram audio (tools/telegram_lessons.py SERIES), so a video
of «شرح كتاب التوحيد» lands in the video series «شرح كتاب التوحيد» (id "v-tawhid", section «الدروس المرئية»).
Values set manually in videos.db (series, subject, lesson_number, title_ar) always win.

Included (his own channel): every video, unless MANUAL_REJECTED / REJECTED / REMOVED, shorter than a minute (Shorts,
promos), or its title names another speaker (a known scholar without the Sheikh, «لفضيلة الشيخ …» someone else, or a
«ثناء/تزكية» clip, where another scholar speaks about him). MANUAL_APPROVED is always included.

Live streams (owner 2026-12-17): the weekly streams are titled only «القناة الرسمية للشيخ …». Such a video takes the title
and series of the Telegram recording of the same session (site/data/library.json: dated the stream's day to two days
later, of about the same length); one with no such recording is held back and listed in the report until a person gives it
a title with manage.py. Any video that is the same session as an audio lesson records it ("audio"), so the two pages link
to each other.
"""
import hashlib, json, os, re, sqlite3, sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "tools"))
from telegram_lessons import SERIES as AUDIO_SERIES, OTHER_SCHOLARS, clean as tg_clean, lesson_no  # noqa: E402

OUT = Path(os.environ.get("CATALOGUE_OUT") or BASE / "site" / "catalogue.json")
PLAYLISTS = Path(os.environ.get("PLAYLISTS_JSON") or BASE / "data" / "playlists.json")   # written by ingest.py
LIBRARY = Path(os.environ.get("LIBRARY_JSON") or BASE / "site" / "data" / "library.json")   # the Telegram audio lessons
MEDIA = Path(os.environ.get("MEDIA_JSON") or BASE / "site" / "data" / "media.json")         # their lengths, where hosted
POSTS = Path(os.environ.get("CHANNEL_POSTS") or BASE / "data" / "telegram" / "mohaymid.jsonl")   # the official channel's announcements
CONFIG = json.loads((BASE / "config.json").read_text(encoding="utf-8"))
CHANNEL = "https://www.youtube.com/channel/" + CONFIG["channel_id"]
MIN_SECONDS = 60   # Shorts and promos («حضور كبير لدورة الشيخ …», 45 s) are not lessons

AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def norm(s):
    s = re.sub(r"[ً-ٰٟـ]", "", s or "")
    return s.translate(str.maketrans("أإآىةی", "ااايهي"))


ALIASES = [norm(a) for a in CONFIG.get("speaker_aliases") or [] if a.strip()]
OTHERS = [o for o in OTHER_SCHOLARS if o not in ("البخاري حفظه",)]
HELD = set(CONFIG.get("held_videos") or [])   # video ids a person asked to keep off the site for now
BY = re.compile(r"لفضيلة[^|،]{0,45}")   # "لفضيلة الشيخ X": the speaker. Any X but the Sheikh marks another speaker's video
PRAISE = re.compile(r"^\W*(?:ثناء|تزكية)")   # «ثناء الشيخ صالح السحيمي على الشيخ …»: the other scholar is the speaker
# What a stream's title says when it says nothing but the channel: «القناة الرسمية للشيخ إبراهيم المحيميد»,
# «بدأت قناة "…" بثًا مباشرًا», «بث مباشر»
FILLER = {"القناه", "الرسميه", "قناه", "للشيخ", "الشيخ", "لفضيله", "فضيله", "الدكتور", "د", "بث", "مباشر", "بثا", "مباشرا",
          "بدات", "حفظه", "الله", "ورعاه", "ابو", "ابي", "عبد", "الرحمن", "بن", "صالح", "ابراهيم", "المحيميد", "مع", "في", "على"}


def names_sheikh(t):
    return any(a in norm(t) for a in ALIASES)


def other_speaker(title):
    """True when the title names another scholar as speaker (a known name, «لفضيلة الشيخ …» someone else, a praise clip)."""
    t = tg_clean(title)
    if PRAISE.search(t): return True
    if any(o in title for o in OTHERS) and not names_sheikh(t): return True
    return any(not names_sheikh(m.group(0)) for m in BY.finditer(t))


def untitled(title):
    """True for a title that only names the channel or the Sheikh (the weekly live streams)."""
    words = re.findall(r"[\u0621-\u064A]+", norm(tg_clean(title)))
    return len([w for w in words if w not in FILLER]) < 2

# (series id, title, subject, description, matcher on the title) - the audio library's series, as video series
SUBJECT = {"tafsir": "التفسير", "hadith": "الحديث", "aqeedah": "العقيدة", "fiqh": "الفقه", "khutab": "الخطب",
           "lectures": "المحاضرات", "tilawa": "التلاوات", "sira": "السيرة", "africa": "دروس أفريقيا"}
SERIES = [("v-" + sid, title, SUBJECT.get(sec, "عام"), "", re.compile(rx)) for sid, title, sec, rx in AUDIO_SERIES]
SECTION_OF = {}            # every video series lives in «الدروس المرئية» ("duroos")
MISC = ("v-misc", "محاضرات وكلمات مرئية", "المحاضرات", "")


def num(s):
    return int(s.translate(AR_DIGITS))


def number_of(t):
    m = re.search(r"(?:المجلس|الدرس|الحلقة|الجزء|جزء|المقطع)\s*(?:رقم)?\s*[-–(\[]?\s*([0-9٠-٩]+)", t)
    return num(m.group(1)) if m else lesson_no(re.sub(r"(?:ال)?(?:جزء|مقطع)(?=\s)", "الدرس", t))   # «المقطع الثالث»


def section_of(sid, t):
    return None


# The speaker as the channel writes him: «للشيخ الفاضل الدكتور أبي عبد الرحمن إبراهيم بن صالح المحيميد حفظه الله ورعاه»,
# «بقلم الشيخ د.إبراهيم المحيميد», «من الشيخ …» (with the word before it when it only introduces him)
SPEAKER = re.compile(r"(?:\s(?:من|بقلم))?[\s|/\\•\-–:]*(?:(?:ل?فضيلة|ل?ل?شيخ(?:نا)?|الشيخ|العلامة|العالم|السلفي|الرحالة|الفاضل|ال?دكتور|د\s*\.|"
                     r"أ\s*\.\s*د|أب[وي]\s*عبد\s*الرحمن)[\s\-–:.]*)+[إا]براهيم(?:\s*بن\s*صالح)?\s*(?:ال)?محيميد"
                     r"(?:\s*حفظه\s*(?:الله|ﷲ)(?:\s*(?:ورعاه|تعالى))?)?")
SEPARATOR = re.compile(r"\s*(?:\|\||\||//|\s/\s|^/|\s[-–]\s)\s*")


def unwrap(p):
    """«( خطورة الشائعات )», «« وصايا الشباب »» -> the words inside."""
    m = re.fullmatch(r"\s*[(«]\s*([^()«»]+?)\s*[)»]\s*", p)
    return m.group(1) if m else p


def clean(t):
    """The video's title for the site: without the speaker («للشيخ الفاضل إبراهيم … حفظه الله»), emoji, bullets and hashtags."""
    t = SPEAKER.sub(" ", t or "")
    t = re.sub(r"#([^\s#|]+)", lambda m: m.group(1).replace("_", " "), t)              # «#كلام_قيّم» -> «كلام قيّم»
    t = re.sub(r"[\U0001F000-\U0001FAFF\u2600-\u27BF•●▪◾◽️]+", " ", t)                 # 🔹 🔻 • …
    t = re.sub(r"(?:ال)?جزء\s*[-–:]?\s*0*([0-9٠-٩]+)", r"الجزء \1", t)                # «الجزء - 02», «جزء 02» -> «الجزء 2»
    t = re.sub(r"\s[-–](?=\S)", " - ", t)
    parts = [unwrap(p.strip(" -–|/:.")) for p in SEPARATOR.split(t)]
    parts = [p for p in parts if p and p not in ("درس قيم", "كلام قيم", "كلام قيّم", "محاضرة نافعة", "ورعاه")]
    t = " - ".join(parts)
    t = re.sub(r"^(محاضرة|كلمة)(?:\s*(?:مختصرة|قيمة|نافعة))?\s*بعنوان\s*[-–:]*\s*", r"\1: ", t)   # as the audio: «محاضرة: …»
    t = re.sub(r"^بعنوان\s*[-–:]*\s*", "", t)
    t = re.sub(r"^((?:محاضرة|كلمة): )(.*)$", lambda m: m.group(1) + unwrap(m.group(2)), t)
    t = unwrap(re.sub(r"\s+", " ", t).strip(" -–|/"))
    return t or None


def stem(t):
    """A title without its part: «محاضرة: فوائد من قصة الهدهد - الجزء 2» -> «محاضرة: فوائد من قصة الهدهد»."""
    t = re.sub(r"\s*[-–]?\s*(?:الجزء|الدرس|المجلس|الحلقة|المقطع)\s+\S+\s*$", "", t)
    t = re.sub(r"^(?:الجزء|الدرس|المجلس|الحلقة|المقطع)\s+\S+\s+(?:في\s+)?", "", t)
    return re.sub(r"^سلسلة\s+", "", t).strip(" -–")


def riyadh_date(ts):
    """YouTube gives UTC; the Sheikh teaches in Saudi Arabia (UTC+3), and the Hijri day follows local time."""
    if not ts: return ""
    return (datetime.strptime(ts[:19], "%Y-%m-%dT%H:%M:%S") + timedelta(hours=3)).date().isoformat()


def duration(iso):
    m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
    if not m: return 0
    h, mi, s = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + s


def playlist_series():
    """video id -> built-in series id, from the playlists that config.json maps to series (empty if not available)."""
    try:
        mapping = json.loads((BASE / "config.json").read_text(encoding="utf-8")).get("playlist_series") or {}
        members = json.loads(PLAYLISTS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    known = {s[0] for s in SERIES}
    out = {}
    for pid, sid in mapping.items():
        sid = sid if sid.startswith("v-") else "v-" + sid       # config may name the audio series id
        if sid in known:
            for vid in members.get(pid, []): out.setdefault(vid, sid)
    return out


def reviewed_conflicts():
    """Video ids whose title/playlist disagreement a person already looked at (config.json playlist_conflicts_reviewed): not reported again."""
    try:
        return set(json.loads((BASE / "config.json").read_text(encoding="utf-8")).get("playlist_conflicts_reviewed") or {})
    except (OSError, ValueError):
        return set()


def audio_lessons():
    """The Telegram audio lessons (site/data/library.json) with a known length: what a video can be matched to."""
    try:
        lib = json.loads(LIBRARY.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [], {}
    try:
        media = json.loads(MEDIA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        media = {}
    out = []
    for l in lib.get("lessons") or []:
        secs = l.get("duration") or (media.get(l.get("tg") or "") or {}).get("duration") or 0
        if l.get("kind", "audio") == "audio" and secs and l.get("date"):
            out.append({**l, "secs": secs, "day": date.fromisoformat(l["date"])})
    return out, {s["id"]: s for s in lib.get("series") or []}


def match_audio(day, secs, pool, used, loose):
    """The audio lesson that is the same session as a video of `secs` seconds that began on `day` (Riyadh), or None.
    loose (an untitled stream): the recording is posted that day or up to two days later (a day earlier allowed for a
    late-night stream), and the stream may run up to a quarter (at least 10 min) longer for the waiting before it starts.
    Otherwise (a titled upload, only to link the two pages): within 3 days and the same length to 3 % (at least 1 min)."""
    def fits(a):
        days = (a["day"] - day).days
        if loose: return -1 <= days <= 2 and -120 <= secs - a["secs"] <= max(600, a["secs"] // 4)
        return abs(days) <= 3 and abs(secs - a["secs"]) <= max(60, secs * 3 // 100)
    cands = [a for a in pool if a["id"] not in used and fits(a)]
    return min(cands, key=lambda a: (abs(secs - a["secs"]), abs((a["day"] - day).days)), default=None)


# What an untitled stream taught, as the video's own description or the official channel's announcement of it says, for the books
# listed here (what the regex finds, title, audio series). The regex reads norm()-ed text.
ANNOUNCED = [(re.compile(r"مختصر\s+(?:صحيح\s+)?البخاري"), "التعليق على مختصر صحيح البخاري", "bukhari")]
DESCRIBED = [(re.compile(r"(?:مختصر|صحيح)\s+البخاري"), *ANNOUNCED[0][1:])]   # a description is only about its video: «صحيح البخاري» is enough
LIVE_NOW = re.compile(r"يبث\s+ال[اٱ]ن|ال[اٱ]ن\s+بث\s+مباشر|يبدا\s+درس")   # «يبث الآن», «الآن بث مباشر», «يبدأ درس شيخنا … بعد قليل»
MIN_ANNOUNCED = 15 * 60   # shorter untitled streams are broken-off attempts: the session went on in another stream


def channel_posts():
    """(UTC time, text) of the official channel's posts that name one of the ANNOUNCED books."""
    out = []
    try:
        lines = POSTS.read_text(encoding="utf-8").splitlines()
    except OSError:
        return out
    for line in lines:
        m = json.loads(line)
        t = m.get("text") or ""
        if isinstance(t, list): t = "".join(x if isinstance(x, str) else f"{x.get('text', '')} {x.get('href') or ''}" for x in t)
        if m.get("date_unixtime") and any(rx.search(norm(t)) for rx, _, _ in ANNOUNCED):
            out.append((datetime.fromtimestamp(int(m["date_unixtime"]), timezone.utc).replace(tzinfo=None), t))
    return out


def described(text):
    """(title, audio series) of the book an untitled stream's description names («مختصر صحيح البخاري الشيخ الدكتور/…»), or None."""
    return next(((title, sid) for rx, title, sid in DESCRIBED if rx.search(norm(text))), None)


def of_book(a, book):
    """True for a recording of that book (its series, a repeat of it, or its title): the only ones such a stream may be matched to."""
    return re.sub(r"-\d+$", "", a["series"]) == book[1] or any(sid == book[1] and rx.search(norm(a["title"])) for rx, _, sid in ANNOUNCED)


def announced(vid, start, posts):
    """(title, audio series) of an untitled stream from the channel's posts, or None: a «now live» post within 30 minutes of its
    start, or a post of the two days before it that links this very video. A link in a later post proves nothing (the weekly
    announcement often repeats an old link)."""
    if not start: return None
    at = datetime.strptime(start[:19], "%Y-%m-%dT%H:%M:%S")
    for when, text in posts:
        gap = when - at
        if (abs(gap) <= timedelta(minutes=30) and LIVE_NOW.search(norm(text))) or (vid in text and timedelta(days=-2) <= gap <= timedelta(0)):
            return next((title, sid) for rx, title, sid in ANNOUNCED if rx.search(norm(text)))
    return None


def main():
    db = sqlite3.connect(os.environ.get("VIDEOS_DB") or BASE / "videos.db")
    db.row_factory = sqlite3.Row
    rows = db.execute("SELECT * FROM videos WHERE speaker_status NOT IN ('MANUAL_REJECTED', 'REJECTED', 'REMOVED') ORDER BY published_at DESC, youtube_id").fetchall()

    series_info = {s[0]: {"id": s[0], "title": s[1], "subject": s[2], "description": s[3]} for s in SERIES}
    series_info[MISC[0]] = {"id": MISC[0], "title": MISC[1], "subject": MISC[2], "description": MISC[3]}
    custom = {}
    lessons = []
    by_playlist, conflicts, reviewed = playlist_series(), [], reviewed_conflicts()
    pool, audio_series = audio_lessons()
    used, held, posts, by_post = set(), [], channel_posts(), 0
    for r in rows:
        secs = duration(r["duration_iso"])
        if secs == 0:   # live now / premiere not started: it appears on the next run, once it has a length
            continue
        title = (r["title_ar"] or "").strip() or r["title_original"]
        manual_ok = r["speaker_status"] == "MANUAL_APPROVED"
        # His own channel: every video is taken as his unless the title names another speaker
        if r["youtube_id"] in HELD or (not manual_ok and other_speaker(r["title_original"])):
            continue
        if not manual_ok and (secs < MIN_SECONDS or "#shorts" in (r["title_original"] + " " + (r["description_original"] or "")).lower()):
            continue
        manual = (r["series"] or "").strip()
        start = (r["live_start"] if "live_start" in r.keys() else "") or r["published_at"]
        day = riyadh_date(start)
        bare = not (r["title_ar"] or "").strip() and not manual and untitled(r["title_original"])
        # The day may have several recordings of about the same length: when the description or the channel says which book the
        # stream taught, only a recording of that book can be the same session (2026-12-31: nine streams had another lesson's title)
        book = (described(r["description_original"]) or announced(r["youtube_id"], r["live_start"] if "live_start" in r.keys() else "", posts)) if bare else None
        audio = match_audio(date.fromisoformat(day), secs, [a for a in pool if of_book(a, book)] if book else pool, used, bare) if day else None
        if bare:   # a stream titled only with the channel's name: the Telegram recording of that session names it
            if not audio and (not book or secs < MIN_ANNOUNCED):
                held.append({"kind": "held", "id": r["youtube_id"], "title": r["title_original"], "date": day, "duration": secs}); continue
            title = audio["title"] if audio else book[0]
            by_post += not audio
        if audio: used.add(audio["id"])
        t = tg_clean(title)
        sid = None
        if manual:  # manual curation wins. A built-in series id or title joins that series; any other text makes a custom series.
            builtin = next((x[0] for x in SERIES if manual in (x[0], x[1])), None)
            if builtin: sid = builtin
            else:
                sid = custom.setdefault(manual, "c-%d" % (len(custom) + 1))
                series_info.setdefault(sid, {"id": sid, "title": manual, "subject": r["subject"] or "عام", "description": ""})
        elif not bare:
            for s in SERIES:
                if s[4].search(t) or s[4].search(t.replace(" ", "")):
                    sid = s[0]; break
        # Precedence: manual > title pattern > audio lesson > playlist > general lectures. A playlist only fills gaps; when it
        # disagrees with a title pattern nothing changes and the case is reported (set CATALOGUE_REPORT to a file to receive the list).
        # An untitled stream goes where its recording is (the audio series may come from the channel's index, not a pattern).
        from_audio = audio["series"] if audio else book[1] if bare else None
        if from_audio and not sid:
            sid = "v-" + from_audio
            a = audio_series.get(from_audio) or {}
            series_info.setdefault(sid, {"id": sid, "title": a.get("title") or from_audio, "subject": SUBJECT.get(a.get("sec"), "عام"), "description": ""})
        pl = by_playlist.get(r["youtube_id"])
        if pl and not sid: sid = pl
        elif pl and sid != pl and not manual and r["youtube_id"] not in reviewed: conflicts.append({"id": r["youtube_id"], "title": title, "title_series": sid, "playlist_series": pl})
        sid = sid or MISC[0]
        n = r["lesson_number"] if r["lesson_number"] is not None else (number_of(title) if sid != MISC[0] else None)
        if audio and sid == "v-" + audio["series"] and (bare or n is None): n = audio.get("n", n)
        item = {
            "id": r["youtube_id"], "title": clean(title) or title,
            "series": sid, "subject": r["subject"] or series_info[sid]["subject"],
            "date": day, "duration": secs,
        }
        if n is not None: item["n"] = n
        if audio: item["audio"] = audio["id"]
        sec = section_of(sid, title)
        if sec: item["section"] = sec
        lessons.append(item)

    # A lecture in parts or a short series that no rule knows (in v-misc): the videos whose titles differ only in their part
    # number make a series of their own, named by that title (id from the title, so it stays the same from run to run)
    stems = {}
    for l in lessons:
        if l["series"] == MISC[0] and number_of(l["title"]) is not None: stems.setdefault(stem(l["title"]), []).append(l)
    for st, ls in stems.items():
        if not st or len({number_of(l["title"]) for l in ls}) < 2: continue
        gid = "v-g" + hashlib.sha1(st.encode("utf-8")).hexdigest()[:6]
        series_info[gid] = {"id": gid, "title": st, "subject": MISC[2], "description": ""}
        for l in ls: l.update(series=gid, n=number_of(l["title"]))

    lessons.sort(key=lambda l: l["date"], reverse=True)
    used = {l["series"] for l in lessons}
    series = []
    for sid, info in series_info.items():
        if sid not in used: continue
        ls = [l for l in lessons if l["series"] == sid]
        info.update(sec=SECTION_OF.get(sid, "duroos"), count=len(ls), seconds=sum(l["duration"] for l in ls),
                    first=min(l["date"] for l in ls), last=max(l["date"] for l in ls))
        series.append(info)
    series.sort(key=lambda s: (s["id"] == MISC[0], -s["count"]))

    updated = date.today().isoformat()
    try:   # keep the old date when nothing changed, so the daily sync does not commit a no-op every day
        old = json.loads(OUT.read_text(encoding="utf-8"))
        if old.get("lessons") == lessons and old.get("series") == series: updated = old.get("updated", updated)
    except (OSError, ValueError): pass
    out = {"updated": updated, "channel": CHANNEL,
           "subjects": sorted({s["subject"] for s in series}), "series": series, "lessons": lessons}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(lessons)} lessons in {len(series)} series -> {OUT}")
    if os.environ.get("CATALOGUE_REPORT"):
        Path(os.environ["CATALOGUE_REPORT"]).write_text(json.dumps(conflicts + held, ensure_ascii=False), encoding="utf-8")
    linked = sum(1 for l in lessons if l.get("audio"))
    print(f"  {linked} videos linked to their audio lesson; {by_post} streams named by their description or the channel's announcement; {len(held)} untitled streams held back (nothing says what was taught, or under 15 min)")
    for h in held: print(f"    HELD {h['id']} {h['date']} {h['duration'] // 60} min  {h['title'][:60]}")
    if conflicts: print(f"  {len(conflicts)} videos where the title and the playlist name different series (nothing changed; see the sync report)")
    for s in series: print(f"  {s['count']:4}  {s['title']}")


if __name__ == "__main__":
    main()
