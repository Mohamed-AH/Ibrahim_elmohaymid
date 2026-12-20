#!/usr/bin/env python3
"""The Sheikh's books, articles and transcripts: data/writings.json (chosen by hand) + the official channel's export -> site/data.

    python tools/import_writings.py            # writes site/data/books.json and site/data/articles.json
    python tools/import_writings.py --check    # only checks data/writings.json against the export

data/writings.json lists, by Telegram post (t.me/<channel>/<id>):
  books     PDFs, each with a group (مؤلفات الشيخ، مقالات الشيخ، شروح وتعليقات، تفريغات) and one or more files. The file itself is
            hosted by tools/fetch_docs.py (R2, keyed by the post link in site/data/media.json); the build publishes a book only
            once one of its files is hosted, like the audio.
  articles  text posts the Sheikh signed (كتبه …، or his tweets reposted with «تويتر / فضيلة الشيخ …»). The article is the post's
            own text: decorations (emoji, bullets), links and the channel's promotion lines are removed, nothing is reworded. A
            tweet's signature line becomes the article's source line.
Titles in writings.json come from the post (its caption or first line) or, for an untitled post, from its own words.
"""
import argparse, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WRITINGS, EXPORTS = ROOT / "data" / "writings.json", ROOT / "data" / "telegram"
OUT_BOOKS, OUT_ARTICLES = ROOT / "site" / "data" / "books.json", ROOT / "site" / "data" / "articles.json"
POST = re.compile(r"^([A-Za-z0-9_]{4,32})/(\d+)$")
ID = re.compile(r"^[a-z0-9][a-z0-9-]{1,59}$")
AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")


def text_of(m):
    t = m.get("text", "")
    return "".join(x if isinstance(x, str) else x.get("text", "") for x in t) if isinstance(t, list) else t


def load_posts(channels):
    posts = {}
    for ch in channels:
        f = EXPORTS / f"{ch}.jsonl"
        if not f.exists(): sys.exit(f"{f} is missing (the channel's export, see README)")
        for ln in f.read_text(encoding="utf-8").splitlines()[1:]:
            m = json.loads(ln)
            if m.get("type") == "message": posts[f"{ch}/{m['id']}"] = m
    return posts


# Decorations the channel puts around the text: emoji, keycap digits (1️⃣), arrows, bullets and boxes. Never the Arabic
# ligatures ﷺ / ﷲ or the Qur'an brackets ﴿﴾ (all in U+FB50–U+FDFF / U+FE70–U+FEFF, untouched here).
DECOR = re.compile("[0-9]\uFE0F?\u20E3|[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF\u25A0-\u25FF\u2022\u2023\u2043\uFE0F\u200D\u200E\u200F\u202A-\u202E\u2066-\u2069]")
LEAD = re.compile(r"^[\s•·>»\-–—_*#'.،:]+(?=\S)")   # leading bullets / arrows («•••» text», «•••> text»); a real » never starts a line, « is kept
PROMO = re.compile(r"https?://|t\.me/|لمتابعة|على التويتر|على الفايسبوك|على الفيسبوك|اليوتيوب\s*:|مجموعة فوائد|رابط القناة|أسهم في النشر")
TWEET_SIG = re.compile(r"^(?:ل?)?تويتر\s*/\s*(?:ل?فضيلة)?\s*الشيخ.*المحيميد")


def article_body(raw):
    """-> (body, source). One line = one paragraph (site/js/core.js parseBody)."""
    lines, source = [], ""
    for ln in unicodedata.normalize("NFC", raw).replace("\r", "").split("\n"):
        ln = DECOR.sub("", ln)
        ln = LEAD.sub("", ln).strip()
        ln = re.sub(r"\s{2,}", " ", ln)
        if not ln or PROMO.search(ln): continue
        if TWEET_SIG.search(ln): source = "من تغريدات الشيخ على حسابه في إكس (تويتر)"; continue
        if not re.search(r"[\u0600-\u06FF0-9٠-٩]", ln): continue   # a line of ornaments only
        lines.append(ln)
    return "\n".join(lines), source


def size_label(n):
    if not n: return ""
    mb = n / 1e6
    return (f"{mb:.1f}" if mb < 10 else f"{mb:.0f}").translate(AR_DIGITS).replace(".", "٫") + " م.ب" if mb >= 1 else f"{max(1, round(n / 1e3))}".translate(AR_DIGITS) + " ك.ب"


def build(w, posts):
    errors, books, articles, seen = [], [], [], set()
    groups = {g["id"]: g for g in w.get("groups", [])}
    for b in w.get("books", []):
        if not ID.match(b.get("id", "")) or b["id"] in seen: errors.append(f"book id {b.get('id')!r}: bad or repeated"); continue
        seen.add(b["id"])
        if b.get("group") not in groups: errors.append(f"{b['id']}: unknown group {b.get('group')!r}"); continue
        files = []
        for f in b.get("files", []):
            m = posts.get(f.get("tg", ""))
            if not POST.match(f.get("tg", "")) or not m: errors.append(f"{b['id']}: post {f.get('tg')} not in the export"); continue
            if m.get("mime_type") != "application/pdf": errors.append(f"{b['id']}: post {f['tg']} has no PDF"); continue
            files.append({"label": f.get("label", ""), "url": "https://t.me/" + f["tg"], "size": m.get("file_size") or 0, "kb": size_label(m.get("file_size")),
                          **({"lang": f["lang"]} if f.get("lang") else {}), "date": m["date"][:10]})
        if not files: errors.append(f"{b['id']}: no file"); continue
        books.append({"id": b["id"], "title": b["title"], "group": groups[b["group"]]["title"], **{k: b[k] for k in ("desc", "note") if b.get(k)}, "files": files})
    for a in w.get("articles", []):
        if not ID.match(a.get("id", "")) or a["id"] in seen: errors.append(f"article id {a.get('id')!r}: bad or repeated"); continue
        seen.add(a["id"])
        m = posts.get(a.get("tg", ""))
        if not POST.match(a.get("tg", "")) or not m: errors.append(f"{a['id']}: post {a.get('tg')} not in the export"); continue
        if m.get("mime_type") or m.get("photo"): errors.append(f"{a['id']}: post {a['tg']} is not a text post"); continue
        body, source = article_body(text_of(m))
        if len(body) < 200: errors.append(f"{a['id']}: text too short ({len(body)} characters)"); continue
        articles.append({"id": a["id"], "title": a["title"], "body": body, "date": m["date"][:10], "tg": "https://t.me/" + a["tg"], **({"source": source} if source else {})})
    articles.sort(key=lambda a: a["date"], reverse=True)   # newest first
    bgroups = [{"title": g["title"], **({"note": g["note"]} if g.get("note") else {})} for g in w.get("groups", []) if any(b["group"] == g["title"] for b in books)]
    return books, bgroups, articles, errors


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="only check, write nothing")
    a = ap.parse_args(argv)
    w = json.loads(WRITINGS.read_text(encoding="utf-8"))
    chans = {POST.match(x["tg"]).group(1) for x in [*w.get("articles", []), *(f for b in w.get("books", []) for f in b.get("files", []))] if POST.match(x.get("tg", ""))}
    books, bgroups, articles, errors = build(w, load_posts(sorted(chans)))
    for e in errors: print("!!", e, file=sys.stderr)
    if errors: return 1
    if not a.check:
        OUT_BOOKS.write_text(json.dumps({"bookGroups": bgroups, "books": books}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        OUT_ARTICLES.write_text(json.dumps({"articles": articles}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    n_files = sum(len(b["files"]) for b in books)
    print(f"{len(books)} books ({n_files} PDF files, {sum(f['size'] for b in books for f in b['files']) / 1e6:.0f} MB) and {len(articles)} articles"
          + ("" if a.check else " -> site/data/books.json, site/data/articles.json"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
