#!/usr/bin/env python3
"""Summary of the daily Telegram job (.github/workflows/telegram-sync.yml), after tools/tg_gate.py:

    python tools/tg_report.py BEFORE_LIBRARY.json SYNC.json [--out FILE]
what went live, what waits for its audio (tried again on the next run), and how many wait on the review site.
"""
import argparse, collections, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tg_gate import LIBRARY, MEDIA, REVIEW, load  # noqa: E402

SITE = "https://mohaymid.com"
DESK = "https://review.mohaymid.com"
WHY = {"all": "new", "first": "new (first catch-up)", "many": "new, many at once", "untitled": "no title", "speaker": "maybe another speaker",
       "changed": "changes to old lessons", "replaced": "old lessons replaced", "gone": "old lessons that would disappear"}


def summary(before, after, media, sync, items):
    b = {l["id"] for l in before["lessons"]}
    had = {l["id"] for l in before["lessons"] if l.get("tg") in (before.get("_media") or media)}
    new = [l for l in after["lessons"] if l["id"] not in b or (before.get("_media") is not None and l["id"] not in had)]
    live = [l for l in new if l.get("tg") in media]
    wait = [l for l in after["lessons"] if l["id"] not in b and l.get("tg") not in media]
    n = sum(len(v) for v in (sync.get("added") or {}).values())
    lines = [f"mohaymid.com, Telegram sync: {n} new posts, {len(live)} lessons live, {len(wait)} waiting for audio, {len(items)} waiting for you"]
    if sync.get("stopped"): lines.append(f"Reading stopped early: {sync['stopped']} (the next run continues)")
    lines += [f"+ {l['title']}  {SITE}/lesson/{l['id']}/" for l in live[:20]]
    if len(live) > 20: lines.append(f"+ and {len(live) - 20} more")
    lines += [f"… audio not hosted yet: {l['title']}  {l['tg']}" for l in wait[:10]]
    if items:
        c = collections.Counter(x["why"] for x in items)
        lines.append("To review: " + ", ".join(f"{k} {WHY.get(w, w)}" for w, k in c.most_common()) + f"  {DESK}/#lessons")
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("before")
    ap.add_argument("sync")
    ap.add_argument("--media-before", help="media.json before the run: old lessons whose audio arrived now count as live too")
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    before = load(a.before)
    if a.media_before: before["_media"] = load(a.media_before, {})
    text = summary(before, load(LIBRARY), load(MEDIA, {}), load(a.sync, {}), (load(REVIEW) or {"items": []})["items"])
    print(text)
    if a.out: Path(a.out).write_text(text + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
