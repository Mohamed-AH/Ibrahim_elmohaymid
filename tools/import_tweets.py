#!/usr/bin/env python3
"""The Sheikh's tweets (x.com/njde8) -> site/data/tweets.json, the «تغريدات الشيخ» page.

    python tools/import_tweets.py                       # Telegram reposts (+ data/x/tweets.jsonl if present) -> site/data/tweets.json
    python tools/import_tweets.py --archive <folder>    # first read an X data archive (the unzipped folder) into data/x/tweets.jsonl
    python tools/import_tweets.py --sheet out.xlsx      # also write the review sheet (every tweet: kept / held / left out, and why)
    python tools/import_tweets.py --check               # write nothing

Two sources (owner 2026-12-21: «Archive + Telegram reposts»):
  1. The tweets the official channel t.me/mohaymid reposts (data/telegram/mohaymid.jsonl): a post signed «تويتر / فضيلة الشيخ …»
     or one that links x.com/njde8/status/<id>. A post that is only the link has no text here and waits for the archive.
  2. The X data archive (Settings -> Your account -> Download an archive of your data), requested by whoever holds the account.
     --archive reads only data/tweets.js and data/note-tweet.js (the full text of long posts) and keeps the public fields of the
     account's own tweets in data/x/tweets.jsonl; the zip itself (it also holds private messages) is never committed.

Rules (docs/tweets.md): only the Sheikh's own words. Left out: retweets, replies to other accounts, tweets with no text of their own
(a link, a hashtag), lesson announcements, and tweets already published as an article (data/writings.json). His own threads are
joined into one entry. Held for a person: current events, politics, named groups or people (HOLD below) - they stay off the site
until data/tweet_overrides.json says {"publish": true}. Overrides are keyed by the tweet id (or "tg<post id>" for a Telegram post
with no tweet link): {"publish": true|false, "note": "..."}.
The text is published as written: decorations, links and the channel's promotion lines are removed (as for the articles), nothing
is reworded.
"""
import argparse, json, re, sys, unicodedata
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_writings import DECOR, LEAD, PROMO, TWEET_SIG, text_of   # the same cleaning as the articles

CHANNEL = "mohaymid"
ACCOUNT = "njde8"
TG = ROOT / "data" / "telegram" / f"{CHANNEL}.jsonl"
XDATA = ROOT / "data" / "x" / "tweets.jsonl"
OVERRIDES = ROOT / "data" / "tweet_overrides.json"
WRITINGS = ROOT / "data" / "writings.json"
OUT = ROOT / "site" / "data" / "tweets.json"

STATUS = re.compile(r"(?:twitter|x)\.com/" + ACCOUNT + r"/status/(\d{6,25})", re.I)
TWEET_LINE = re.compile(r"رابط التغريدة|عبر التويتر|حساب الشيخ.*(?:تويتر|إكس)|^التغريدة\s*:?$|^تذكير$|تعيين تذكير|تغريدة منقولة|^جديد[\s_.]*التغريدات|^#")
# A lesson announcement, not a tweet to keep (the lessons are on the site): «بث مباشر»، «درس اليوم»، «يبدأ الدرس» …
ANNOUNCE = re.compile(r"إعلان عن (?:محاضرة|درس|دورة)|المساحة الصوتية|بث مباشر|البث المباشر|درس اليوم|يبدأ الدرس|موعد الدرس|رابط الدرس|سيقام|يقام بإذن الله|تنبيه\s*:?\s*(?:الدرس|تأجيل)|تأجيل الدرس|إلغاء الدرس")
# Held for a person: current events, politics, states and named groups. Deliberately wide (the owner: «be careful»).
HOLD = re.compile("|".join([
    r"الحوثي", r"إيران", r"ايران", r"طهران", r"غزة", r"فلسطين", r"اليهود", r"إسرائيل", r"اسرائيل", r"الصهاين", r"الصهيون", r"أمريكا", r"امريكا",
    r"الإخوان", r"الاخوان", r"حماس", r"حزب الله", r"الثورة", r"الثورات", r"المظاهرات", r"مظاهرة", r"الانتخابات", r"الانقلاب",
    r"السودان", r"سوريا", r"اليمن", r"ليبيا", r"مصر", r"تركيا", r"أردوغان", r"قطر", r"الجزيرة", r"العراق", r"لبنان",
    r"ولي العهد", r"خادم الحرمين", r"الملك", r"ولاة", r"ولاتها", r"ولي الأمر", r"ولي أمر", r"الحكام", r"الحاكم", r"الحكومة", r"الدولة السعودية", r"بلاد التوحيد", r"بلادنا",
    r"المخابرات", r"الإعلام", r"الاعلام", r"قناة\s", r"صحيفة", r"مقطع\s*لـ?", r"وصلني مقطع", r"انتشر", r"يتداول", r"تداول", r"الحرب", r"القصف", r"الشهداء", r"الجهاد",
    r"الإمارات", r"السعودية", r"اليوم الوطني", r"مباراة", r"كأس", r"@\w",
]))
# a repost introduced in the channel's own words («غرّد شيخنا … قائلا»): the wording around his tweet is not his
RELAYED = re.compile(r"غرّ?د (?:شيخنا|الشيخ|فضيلة)|قال شيخنا|يقول شيخنا|لشيخنا|من حساب شيخنا")
AR = re.compile(r"[\u0600-\u06FF]")
AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")


def snowflake_date(tid):
    """the tweet's own date, from its id (X ids carry their creation time), Riyadh day"""
    ms = (int(tid) >> 22) + 1288834974657
    return datetime.fromtimestamp(ms / 1000 + 3 * 3600, tz=timezone.utc).strftime("%Y-%m-%d")


def tweet_body(raw):
    """-> the text as published: one line = one paragraph; links, decorations, signature and promotion lines removed."""
    lines = []
    for ln in unicodedata.normalize("NFC", raw or "").replace("\r", "").split("\n"):
        ln = DECOR.sub("", ln)
        ln = re.sub(r"https?://\S+|\bt\.co/\S+", "", ln)
        ln = LEAD.sub("", ln).strip()
        ln = re.sub(r"\s{2,}", " ", ln).strip()
        if not ln or PROMO.search(ln) or TWEET_SIG.search(ln) or TWEET_LINE.search(ln): continue
        if not re.search(r"[\u0600-\u06FF0-9٠-٩A-Za-z]", ln): continue   # ornaments only
        lines.append(ln)
    return "\n".join(lines)


def letters(s):
    return len(AR.findall(s))


def key_text(s):
    """for matching the same tweet across sources: Arabic letters only, without hamza/ta-marbuta/alef-maqsura differences"""
    s = re.sub(r"[^\u0621-\u064A]", "", unicodedata.normalize("NFC", s))
    return s.translate(str.maketrans("أإآؤئةى", "اااوءهي"))[:80]


# ───────── source 1: the Telegram reposts ─────────
def telegram_tweets(skip_tg):
    out = []
    if not TG.exists(): return out
    for ln in TG.read_text(encoding="utf-8").splitlines()[1:]:
        m = json.loads(ln)
        if m.get("type") != "message": continue
        raw = text_of(m)
        sid = STATUS.search(raw)
        if not sid and not any(TWEET_SIG.search(DECOR.sub("", l).strip(" •·>»-–—_*#'.،:\u200f")) for l in raw.split("\n")): continue
        tg = f"{CHANNEL}/{m['id']}"
        media = "video" if m.get("media_type") in ("video_file", "animation") else "photo" if m.get("photo") else ""
        e = {"id": sid.group(1) if sid else f"tg{m['id']}", "text": tweet_body(raw), "date": snowflake_date(sid.group(1)) if sid else m["date"][:10],
             "tg": "https://t.me/" + tg, "src": "telegram", **({"x": f"https://x.com/{ACCOUNT}/status/{sid.group(1)}"} if sid else {}), **({"media": media} if media else {})}
        if tg in skip_tg: e["article"] = skip_tg[tg]
        out.append(e)
    return out


# ───────── source 2: the X data archive ─────────
def read_ytd(f):
    """window.YTD.<name>.part0 = [ ... ]  ->  the list"""
    t = f.read_text(encoding="utf-8")
    return json.loads(t[t.index("["):])


def read_archive(folder):
    folder = Path(folder)
    d = folder / "data" if (folder / "data").is_dir() else folder
    acct = read_ytd(d / "account.js")[0]["account"] if (d / "account.js").exists() else {}
    me = acct.get("accountId", "")
    if acct.get("username") and acct["username"].lower() != ACCOUNT: sys.exit(f"the archive is @{acct['username']}'s, not @{ACCOUNT}'s")
    files = sorted(d.glob("tweets.js")) + sorted(d.glob("tweets-part*.js")) or sorted(d.glob("tweet.js")) + sorted(d.glob("tweet-part*.js"))
    if not files: sys.exit(f"no tweets.js in {d}")
    notes = []
    for f in sorted(d.glob("note-tweet*.js")):
        for x in read_ytd(f):
            n = x.get("noteTweet", x)
            notes.append((n.get("createdAt", ""), (n.get("core") or {}).get("text", "")))
    out = []
    for f in files:
        for x in read_ytd(f):
            t = x.get("tweet", x)
            text = t.get("full_text") or t.get("text") or ""
            when = datetime.strptime(t["created_at"], "%a %b %d %H:%M:%S %z %Y")
            # a long post: tweets.js holds its first 280 characters; note-tweet.js the whole text (same minute, same start)
            for c, nt in notes:
                try: cw = datetime.fromisoformat(c.replace("Z", "+00:00"))
                except ValueError: continue
                if abs((cw - when).total_seconds()) < 90 and key_text(nt).startswith(key_text(text)[:30]): text = nt; break
            ents = t.get("extended_entities") or t.get("entities") or {}
            media = [m.get("type", "photo") for m in ents.get("media", [])]
            out.append({"id": t["id_str"], "created": when.astimezone(timezone.utc).isoformat(), "text": text,
                        "reply_to_user": t.get("in_reply_to_user_id_str") or "", "reply_to": t.get("in_reply_to_status_id_str") or "",
                        "retweet": bool(t.get("retweeted")) or text.startswith("RT @"), "quote": bool(t.get("is_quote_status")) or bool(t.get("quoted_status_id_str")),
                        "media": "video" if any(m in ("video", "animated_gif") for m in media) else "photo" if media else "", "me": me})
    out.sort(key=lambda r: int(r["id"]))
    XDATA.parent.mkdir(parents=True, exist_ok=True)
    XDATA.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out), encoding="utf-8")
    print(f"{len(out)} tweets from the archive -> {XDATA}")


def archive_tweets():
    if not XDATA.exists(): return []
    rows = [json.loads(l) for l in XDATA.read_text(encoding="utf-8").splitlines() if l.strip()]
    by = {r["id"]: r for r in rows}
    out, joined = [], set()
    for r in rows:
        if r["id"] in joined: continue
        e = {"id": r["id"], "text": tweet_body(r["text"]), "date": snowflake_date(r["id"]), "x": f"https://x.com/{ACCOUNT}/status/{r['id']}", "src": "archive",
             **({"media": r["media"]} if r.get("media") else {})}
        if r.get("retweet"): e["skip"] = "إعادة نشر لتغريدة غيره"
        elif r.get("reply_to_user") and r["reply_to_user"] != r.get("me") : e["skip"] = "رد على حساب آخر"
        elif r.get("reply_to") and r["reply_to"] in by: continue   # part of his own thread: joined below into its first tweet
        if r.get("quote") and letters(e["text"]) < 60: e["skip"] = "اقتباس لتغريدة غيره بلا نص يُذكر"
        # his own thread: the tweets that answer this one, one after another
        nxt, cur = True, r["id"]
        while nxt:
            nxt = next((x for x in rows if x.get("reply_to") == cur and x.get("reply_to_user") == r.get("me") and not x.get("retweet")), None)
            if nxt: e["text"] += "\n" + tweet_body(nxt["text"]); joined.add(nxt["id"]); cur = nxt["id"]
        out.append(e)
    return out


# ───────── rules ─────────
def decide(e, ov):
    o = ov.get(e["id"]) or {}
    if e.get("article"): return "out", f"منشورة مقالًا ({e['article']})"
    if e.get("skip"): return "out", e["skip"]
    if letters(e["text"]) < 20: return "out", "لا نص لها هنا (رابط فقط): تنتظر أرشيف إكس" if e["src"] == "telegram" else "لا نص لها (رابط أو وسم فقط)"
    if o.get("publish") is False: return "out", "مستبعدة: " + o.get("note", "بقرار المراجع")
    if o.get("publish") is True: return "keep", "معتمدة: " + o.get("note", "بقرار المراجع")
    if ANNOUNCE.search(e["text"]): return "out", "إعلان درس"
    if re.match(r"\s*تفريغ", e["text"]): return "out", "تفريغ درس (مكانه الكتب والرسائل)"
    if RELAYED.search(e["text"][:200]): return "held", "تنتظر المراجعة (بصياغة الناشر لا الشيخ)"
    h = HOLD.search(e["text"])
    if h: return "held", f"تنتظر المراجعة (أحداث جارية أو أشخاص أو دول: «{h.group(0).strip()}»)"
    return "keep", ""


def merge(tg, ar):
    """one entry per tweet: the archive's full text wins; a Telegram post with no tweet link is matched to the archive by its text"""
    by_id, by_text = {}, {}
    for e in ar:
        by_id[e["id"]] = e
        if letters(e["text"]) >= 20: by_text.setdefault(key_text(e["text"])[:40], e)
    out = list(ar)
    for e in tg:
        a = by_id.get(e["id"]) or (by_text.get(key_text(e["text"])[:40]) if letters(e["text"]) >= 20 else None)
        if a:
            a.setdefault("tg", e["tg"])
            if e.get("article"): a["article"] = e["article"]
            if e["id"].startswith("tg"): a.setdefault("aka", e["id"])   # its old link /tweet/tg<n>/ keeps working
            continue
        out.append(e)
    # the same tweet reposted twice in the channel: keep the first
    seen, uniq = {}, []
    for e in sorted(out, key=lambda e: (e["date"], e["id"])):
        k = e["id"] if not e["id"].startswith("tg") else None
        t = key_text(e["text"])[:60] if letters(e["text"]) >= 20 else None
        if (k and k in seen) or (t and t in seen):
            first = seen.get(k) or seen.get(t)
            if first.get("tg") is None and e.get("tg"): first["tg"] = e["tg"]
            if letters(e["text"]) > letters(first["text"]): first["text"] = e["text"]
            if e.get("article"): first["article"] = e["article"]
            continue
        if k: seen[k] = e
        if t: seen[t] = e
        uniq.append(e)
    return uniq


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--archive", help="unzipped X data archive (folder) to read first")
    ap.add_argument("--sheet", help="write the review sheet (.xlsx, needs openpyxl) or .csv")
    ap.add_argument("--check", action="store_true", help="write nothing")
    a = ap.parse_args(argv)
    if a.archive: read_archive(a.archive)
    w = json.loads(WRITINGS.read_text(encoding="utf-8")) if WRITINGS.exists() else {}
    arts = {x["tg"]: x["id"] for x in w.get("articles", [])}
    ov = json.loads(OVERRIDES.read_text(encoding="utf-8")) if OVERRIDES.exists() else {}
    ov = {k: v for k, v in ov.items() if not k.startswith("_")}
    entries = merge(telegram_tweets(arts), archive_tweets())
    rows, kept = [], []
    for e in entries:
        st, why = decide(e, ov)
        rows.append((st, why, e))
        if st == "keep":
            kept.append({"id": e["id"], "body": e["text"], "date": e["date"], **{k: e[k] for k in ("x", "tg", "media", "aka") if e.get(k)}})
    kept.sort(key=lambda t: (t["date"], t["id"]), reverse=True)   # newest first
    n = {s: sum(1 for r in rows if r[0] == s) for s in ("keep", "held", "out")}
    print(f"{len(rows)} tweets: {n['keep']} published, {n['held']} held for review, {n['out']} left out")
    if not a.check:
        OUT.write_text(json.dumps({"tweets": kept}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"-> {OUT.relative_to(ROOT)}")
    if a.sheet: write_sheet(a.sheet, rows)
    return 0


def write_sheet(path, rows):
    label = {"keep": "تُنشر", "held": "تنتظر المراجعة", "out": "لا تُنشر"}
    order = {"held": 0, "keep": 1, "out": 2}
    rows = sorted(rows, key=lambda r: (order[r[0]], r[2]["date"]), reverse=False)
    head = ["المعرف (للاستثناءات)", "الحالة", "السبب", "التاريخ", "النص", "وسائط", "على إكس", "على تيليجرام", "قرارك (نشر / عدم نشر)", "ملاحظة"]
    data = [[e["id"], label[s], why, e["date"], e["text"], {"photo": "صورة", "video": "مقطع"}.get(e.get("media", ""), ""), e.get("x", ""), e.get("tg", ""), "", ""] for s, why, e in rows]
    if path.endswith(".csv"):
        import csv
        with open(path, "w", newline="", encoding="utf-8-sig") as f: csv.writer(f).writerows([head, *data])
    else:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.worksheet.datavalidation import DataValidation
        wb = Workbook(); ws = wb.active; ws.title = "التغريدات"; ws.sheet_view.rightToLeft = True
        ws.append(head)
        for c in ws[1]: c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="16224A")
        for r in data: ws.append(r)
        fills = {"تُنشر": "E3F1E8", "تنتظر المراجعة": "FCEBD9", "لا تُنشر": "EEEEEE"}
        for row in ws.iter_rows(min_row=2):
            row[1].fill = PatternFill("solid", fgColor=fills[row[1].value])
            for c in row: c.alignment = Alignment(wrap_text=True, vertical="top")
        for col, wd in zip("ABCDEFGHIJ", (22, 14, 36, 12, 90, 8, 18, 18, 18, 24)): ws.column_dimensions[col].width = wd
        dv = DataValidation(type="list", formula1='"نشر,عدم نشر"', allow_blank=True); ws.add_data_validation(dv); dv.add(f"I2:I{len(data) + 1}")
        ws.freeze_panes = "C2"; ws.auto_filter.ref = ws.dimensions
        wb.save(path)
    print(f"review sheet -> {path}")


if __name__ == "__main__":
    sys.exit(main())
