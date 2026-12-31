#!/usr/bin/env python3
"""Audio files in R2 that no published lesson plays any more (hidden duplicates, hidden lessons) -> data/unused_audio.json.

    python tools/unused_audio.py              # rewrite data/unused_audio.json (no network)
    python tools/unused_audio.py --delete     # also delete those files from R2 and drop them from media.json (asks first)

A file is unused when its key in site/data/media.json belongs to no lesson of site/data/library.json (the published
library: hidden lessons are not in it). A file shared with a published lesson (same key) is never listed.
Rerun after hiding lessons; the daily jobs do not delete anything.
"""
import argparse, json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_audio as fa  # noqa: E402

ROOT = fa.ROOT
OUT = ROOT / "data" / "unused_audio.json"


def reasons():
    """source link -> why it is hidden, from the overrides and the video skip list."""
    why = {}
    ov = ROOT / "data" / "telegram_overrides.json"
    lessons = json.loads((ROOT / "data" / "telegram" / "lessons.json").read_text(encoding="utf-8")) if (ROOT / "data" / "telegram" / "lessons.json").exists() else []
    post = {l["id"]: l["posts"][0] for l in lessons if l.get("posts")}
    if ov.exists():
        for lid, o in json.loads(ov.read_text(encoding="utf-8")).items():
            if o.get("publish") is False and lid in post: why[post[lid]] = (lid, o.get("note") or ("same as " + o["same_as"] if o.get("same_as") else "hidden"))
    va = ROOT / "data" / "video_audio.json"
    if va.exists():
        for vid, w in json.loads(va.read_text(encoding="utf-8")).get("skip", {}).items():
            why[f"https://www.youtube.com/watch?v={vid}"] = ("yt-" + vid, w)
    return why


def unused(media, library):
    used = set()
    rv = ROOT / "data" / "telegram_review.json"      # lessons waiting on the review site keep their audio
    for x in (json.loads(rv.read_text(encoding="utf-8"))["items"] if rv.exists() else []):
        if x.get("tg") in media: used.add(media[x["tg"]]["key"])
    for l in library["lessons"]:
        for k in (l.get("tg"), f"https://www.youtube.com/watch?v={l['yt']}" if l.get("yt") else None, l.get("src")):
            if k in media: used.add(media[k]["key"])
    return {k: v for k, v in media.items() if v.get("key") and v["key"] not in used}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--delete", action="store_true", help="delete the listed files from R2 and from media.json")
    a = ap.parse_args(argv)
    media = fa.load_manifest()
    library = json.loads(fa.LIBRARY.read_text(encoding="utf-8"))
    un, why = unused(media, library), reasons()
    rows = [{"source": k, "lesson": why.get(k, ("", ""))[0], "why": why.get(k, ("", "not in the published library"))[1],
             "key": v["key"], "url": v["url"], "size": v.get("size", 0)} for k, v in sorted(un.items())]
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(rows)} unused files, {sum(r['size'] for r in rows) / 1e6:.1f} MB -> {OUT.relative_to(ROOT)}", file=sys.stderr)
    if not a.delete or not rows: return 0
    if input(f"Delete these {len(rows)} files from R2? Type yes: ").strip() != "yes": return 1
    fa.load_env()
    s3, bucket = fa.r2_client(), __import__("os").environ["R2_BUCKET"]
    for r in rows:
        s3.delete_object(Bucket=bucket, Key=r["key"]); media.pop(r["source"], None); print("  deleted", r["key"], r["source"], file=sys.stderr)
    fa.save(media)
    OUT.write_text("[]\n", encoding="utf-8")
    print("done -> send site/data/media.json", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
