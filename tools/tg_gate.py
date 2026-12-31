#!/usr/bin/env python3
"""What the daily Telegram job may publish by itself, and what waits for a person on the review site («الدروس الجديدة»).

    python tools/tg_gate.py BEFORE_LIBRARY.json SYNC.json
        BEFORE_LIBRARY.json   the library on main (what is published now)
        SYNC.json             the ids tools/tg_sync.py added in this run ({"added": {channel: [ids]}})
Run after tools/import_telegram.py, whose library.json is the candidate. Rewrites
    site/data/library.json       the published library: BEFORE, plus what may go live
    data/telegram_review.json    {"updated", "items": [...]}: everything that waits, read by the review site

Goes live by itself: a new lesson on an ordinary day; a missing number, Hijri date or length filled in on an old lesson.
Waits (an item's "why"):
    all       data/telegram_settings.json says {"mode": "review"}: every new lesson waits
    first     the first run: the whole catch-up waits
    many      more than MAX_NEW new lessons at once
    untitled  no title                    speaker   maybe another scholar's (or forwarded from elsewhere)
    changed   an old lesson would get another title, series or number (a new «فهرس»): it stays as it was meanwhile
    replaced  an old lesson would be folded into another recording ("to")      gone   an old lesson would disappear
A waiting item stays until a person decides, even on quieter days. Decisions are in data/telegram_overrides.json, which only
people (or the review site for them) write, never this job:
    {"publish": true|false, "title", "series", "same_as"}      {"change": {"<key>": "ok"|"no"}} for an old lesson
"""
import hashlib, json, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT / "site" / "data" / "library.json"
MEDIA = ROOT / "site" / "data" / "media.json"
LESSONS = ROOT / "data" / "telegram" / "lessons.json"
OVERRIDES = ROOT / "data" / "telegram_overrides.json"
REVIEW = ROOT / "data" / "telegram_review.json"
SETTINGS = ROOT / "data" / "telegram_settings.json"
MAX_NEW = 30


def load(p, default=None):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def key(d):
    return hashlib.sha256(json.dumps(d, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]


def differs(a, b):
    return {k: b.get(k) for k in {*a, *b} if a.get(k) != b.get(k)}


def only_fills(a, diff):
    """The change only adds what was missing (or the «تاريخ النشر» label that follows from it)."""
    return all(k == "pd" or (k in ("n", "hd", "duration") and not a.get(k) and v) for k, v in diff.items())


def gate(before, after, lessons, overrides, media, queue=None, added=(), mode="auto", max_new=MAX_NEW):
    """-> (library, items). queue: the items waiting until now (None on the first run); added: t.me links new in this run."""
    b, a = {l["id"]: l for l in before["lessons"]}, {l["id"]: l for l in after["lessons"]}
    raw = {l["id"]: l for l in lessons}
    first, waiting, added = queue is None, {x["id"]: x for x in queue or []}, set(added)
    titles = {s["id"]: s["title"] for lib in (before, after) for s in lib["series"]}
    items, out = [], {}

    def item(lid, l, why, **kw):
        r = raw.get(lid, {})
        items.append({k: v for k, v in {
            "id": lid, "why": why, "title": l.get("title") or "", "series": l.get("series") or "",
            "series_title": titles.get(l.get("series")) or r.get("series_title") or "", "n": l.get("n"), "hd": l.get("hd"),
            "date": l.get("date"), "duration": l.get("duration") or int((r.get("duration_min") or 0) * 60), "tg": l.get("tg") or (r.get("posts") or [""])[0],
            "src": media.get(l.get("tg") or "", {}).get("url"), "caption": r.get("caption"), **kw}.items() if v not in (None, "", 0)})

    # old lessons: they stay exactly as they are until a person accepts a change
    replaces = {}
    for lid, l in b.items():
        o = overrides.get(lid, {})
        said = o.get("change") or {}
        if lid in a:
            diff = differs(l, a[lid])
            k = key(diff)
            if not diff or only_fills(l, diff) or said.get(k) == "ok": out[lid] = a[lid]
            else:
                out[lid] = l
                if said.get(k) != "no":
                    now = {f: a[lid].get(f) for f in ("title", "series", "n") if f in diff}
                    if "series" in now: now["series_title"] = titles.get(now["series"], "")
                    item(lid, l, "changed", key=k, now=now or {f: v for f, v in diff.items()})
        elif o.get("publish") is False: continue                                    # a person took it off
        else:
            out[lid] = l
            to = next((x["id"] for x in lessons if x["id"] != lid and l.get("tg") in x.get("posts", []) and x["id"] in a), None)
            if to and to not in b: replaces[to] = lid
            if said.get("gone") == "no": continue
            item(lid, l, "replaced" if to else "gone", key="gone", **({"to": to, "to_title": a[to]["title"], "to_live": int(to in b), "to_src": media.get(a[to].get("tg"), {}).get("url")} if to else {}))

    # new lessons
    new = [l for lid, l in a.items() if lid not in b]
    fresh = [l for l in new if not overrides.get(l["id"], {}).get("publish") and l["id"] not in waiting and l["id"] not in replaces]
    hold = "all" if mode == "review" else "first" if first else "many" if len(fresh) > max_new else ""
    for l in new:
        if overrides.get(l["id"], {}).get("publish"): out[l["id"]] = l
        elif l["id"] in replaces: continue                                          # decided together with the lesson it replaces
        elif l["id"] in waiting:
            w = waiting[l["id"]]["why"]
            item(l["id"], l, w if w in ("all", "first", "many", "untitled", "speaker") else "many")
        elif hold: item(l["id"], l, hold)
        else: out[l["id"]] = l

    # recordings the importer leaves out because of a flag: only this run's (older ones were gone through by hand)
    for r in lessons:
        fl = r.get("flags") or []
        if r["id"] in a or r["id"] in b or not fl or "short" in fl or "publish" in overrides.get(r["id"], {}): continue
        if r["id"] not in waiting and not added & set(r.get("posts", [])): continue
        other = [f.split(" ", 1)[1] for f in fl if f.startswith("mentions ")] + [f for f in fl if f.startswith("forwarded ")]
        item(r["id"], {"title": r.get("title"), "series": r.get("series") if r.get("series") in titles else "", "n": r.get("lesson_number"), "hd": r.get("hijri"),
                       "date": r.get("date"), "tg": r["posts"][0]}, "speaker" if other else "untitled", who="، ".join(other))

    order = [lid for lid in a if lid in out] + [lid for lid in b if lid in out and lid not in a]
    ls = [out[i] for i in order]
    used = {l["series"] for l in ls}
    # a series keeps the importer's title and place; one only an unmoved old lesson still needs comes from the old library
    series = [s for s in after["series"] if s["id"] in used]
    series += [s for s in before["series"] if s["id"] in used and s["id"] not in {x["id"] for x in series}]
    return {**after, "series": series, "lessons": ls}, items


def main(argv=None):
    before_file, sync_file = (argv or sys.argv[1:])[:2]
    before, sync, old = load(before_file), load(sync_file, {}), load(REVIEW)
    added = [f"https://t.me/{ch}/{i}" for ch, ids in (sync.get("added") or {}).items() for i in ids]
    lib, items = gate(before, load(LIBRARY), load(LESSONS, []), load(OVERRIDES, {}), load(MEDIA, {}), old and old["items"], added,
                      load(SETTINGS, {}).get("mode", "auto"))
    LIBRARY.write_text(json.dumps(lib, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # a run that did not read Telegram (a push) is not the first run: the file appears with the catch-up
    if (old is None and (sync.get("added") or items)) or (old is not None and old["items"] != items):
        REVIEW.write_text(json.dumps({"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "items": items}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    ids = {l["id"] for l in before["lessons"]}
    print(f"{sum(l['id'] not in ids for l in lib['lessons'])} new lessons go live, {len(items)} wait on the review site", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
