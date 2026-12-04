#!/usr/bin/env python3
"""Audio of the Sheikh's YouTube videos that have no Telegram audio -> R2 -> site/data/media.json (owner 2026-12-03).

RETIRED 2026-12-04: the owner meant Telegram video posts (telegram_lessons.is_video). The 11 lessons it made stay;
do not run it again.

    python tools/fetch_video_audio.py --dry-run          # what would be fetched, and the uncertain matches held for review
    python tools/fetch_video_audio.py --limit 3          # try a few
    python tools/fetch_video_audio.py                    # all of them (resumable: run again to continue)

Needs yt-dlp, ffmpeg and boto3, and the R2 settings of tools/fetch_audio.py (.env). YouTube refuses GitHub's servers
("Sign in to confirm you're not a bot"), so this runs where YouTube answers, e.g. Cloud Shell.

A video gets audio when it is at least MIN_SECONDS long and no Telegram lesson matches it (a lesson of the same series
within DAYS days, lengths within 6 s, or within a minute with a matching title; or a lesson of any series within
14 days whose title names the same talk, since a Telegram «خطبتا الجمعة» holds both khutbas and the video only one). A near match (length within 10 %) is not
fetched but listed for a person (data/video_audio.json "skip" / "fetch" decide it). The file is converted exactly like
the Telegram audio and recorded in media.json under https://www.youtube.com/watch?v=<id>; tools/import_telegram.py
then adds it to the library as an audio lesson in the matching audio series (id yt-<video id>).
"""
import argparse, json, subprocess, sys, tempfile, shutil
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_audio as fa  # noqa: E402
from telegram_lessons import clean as fa_clean  # noqa: E402

ROOT = fa.ROOT
CATALOGUE = ROOT / "site" / "catalogue.json"
DECISIONS = ROOT / "data" / "video_audio.json"   # {"skip": {"<video id>": "why"}, "fetch": {"<video id>": "why"}}
MIN_SECONDS, DAYS = 300, 10   # YouTube copies often go up a week after the Telegram audio


def watch(vid): return f"https://www.youtube.com/watch?v={vid}"


def _day(s):
    try: return date.fromisoformat(str(s)[:10])
    except ValueError: return None


def audio_series(video_series, known):
    """The audio series a video belongs to: v-<id> -> <id> when the library has it, else «محاضرات وكلمات» (lectures)."""
    sid = str(video_series or "")[2:] if str(video_series or "").startswith("v-") else ""
    return sid if sid in known else "lectures"


STOP = set("خطبة خطبتا جمعة الجمعة بعنوان محاضرة كلمة درس الدرس شرح كتاب في من عن على إلى و ت هـ".split())


def words(t):
    import re
    return {w for w in re.findall(r"[\u0621-\u064A]+", fa_clean(t)) if len(w) > 1 and w not in STOP}


def same_talk(v, a):
    """The video and the Telegram lesson are one recording: lengths within 6 s, or within a minute with a matching title."""
    diff = abs(a["duration"] - v["duration"])
    if diff <= 6: return True
    w1, w2 = words(v["title"]), words(a["title"])
    return diff <= max(60, 0.03 * v["duration"]) and bool(w1 and w2) and len(w1 & w2) / min(len(w1), len(w2)) >= 0.5


def same_title(v, a):
    """The video's title and the Telegram lesson's name the same talk (the Telegram copy may hold both khutbas, so any length)."""
    w1, w2 = words(v["title"]), words(a["title"])
    return len(w1) >= 2 and len(w2) >= 2 and len(w1 & w2) / min(len(w1), len(w2)) >= 0.5


def classify(catalogue, library, decisions=None):
    """-> (wanted, near): videos to fetch, and near matches [(video, telegram lesson)] held for a person."""
    decisions = decisions or {}
    skip, force = decisions.get("skip", {}), decisions.get("fetch", {})
    known = {s["id"] for s in library["series"]}
    by_day, any_series = {}, {}
    for a in library["lessons"]:
        if a["id"].startswith("yt-"): continue          # our own earlier imports from videos
        d = _day(a.get("date"))
        if d and a.get("duration"): by_day.setdefault((a["series"], d), []).append(a)
        if d: any_series.setdefault(d, []).append(a)

    wanted, near = [], []
    for v in catalogue["lessons"]:
        vid, secs, d = v["id"], v.get("duration") or 0, _day(v.get("date"))
        if vid in skip or secs < MIN_SECONDS or not d: continue
        if vid in force: wanted.append(v); continue
        sid = audio_series(v.get("series"), known)
        around = lambda n: (a for k in range(-n, n + 1) for a in by_day.get((sid, d + timedelta(days=k)), []))  # noqa: E731
        if any(same_talk(v, a) for a in around(DAYS)): continue
        if any(same_title(v, a) for k in range(-14, 15) for a in any_series.get(d + timedelta(days=k), [])): continue
        close = [a for a in around(DAYS) if abs(a["duration"] - secs) <= 0.10 * secs]
        if close: near.append((v, min(close, key=lambda a: abs(a["duration"] - secs)))); continue
        wanted.append(v)
    return wanted, near


def download(vid, folder):
    """bestaudio of one video into folder -> path. Raises on failure (no file)."""
    r = subprocess.run([sys.executable, "-m", "yt_dlp", "-q", "--no-warnings", "--no-playlist", "--socket-timeout", "30",
                        "--retries", "3", "-f", "bestaudio/best", "-o", str(Path(folder) / "in.%(ext)s"), watch(vid)],
                       capture_output=True, text=True, timeout=1800)
    got = sorted(Path(folder).glob("in.*"))
    if r.returncode or not got: raise RuntimeError((r.stderr or r.stdout or "yt-dlp failed").strip().splitlines()[-1][:200])
    return got[0]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--limit", type=int, default=0, help="stop after N videos")
    ap.add_argument("--max-gb", type=float, default=0, help="stop once this much has been downloaded (0 = no limit)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--review-out", help="write the near matches here (Markdown) for a person")
    a = ap.parse_args(argv)
    fa.load_env()
    cat = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    lib = json.loads(fa.LIBRARY.read_text(encoding="utf-8"))
    decisions = json.loads(DECISIONS.read_text(encoding="utf-8")) if DECISIONS.exists() else {}
    manifest = fa.load_manifest()
    wanted, near = classify(cat, lib, decisions)
    todo = [v for v in wanted if watch(v["id"]) not in manifest]
    todo.sort(key=lambda v: str(v.get("date", "")), reverse=True)   # newest first
    hours = sum(v["duration"] for v in todo) / 3600
    print(f"{len(todo)} videos to fetch ({hours:.1f} h); {len(wanted) - len(todo)} already hosted; {len(near)} near matches held for review",
          file=sys.stderr)
    if a.review_out:
        rows = ["| Video | Length | Telegram lesson | Length |", "|---|---|---|---|"]
        for v, t in near:
            rows.append(f"| {v['date']} [{v['title'].replace('|', '/')}]({watch(v['id'])}) | {v['duration'] // 60} min "
                        f"| {t['date']} [{t['title'].replace('|', '/')}](https://yaljabri.com/lesson/{t['id']}/) | {t['duration'] // 60} min |")
        Path(a.review_out).write_text("\n".join(rows) + "\n", encoding="utf-8")
    if a.dry_run:
        for v in todo[:20]: print(f"  {v['date']}  {v['id']}  {v['duration'] // 60:>3} min  {v['title'][:70]}")
        return 0
    if not shutil.which("ffmpeg"): sys.exit("ffmpeg is not installed:  sudo apt-get install -y ffmpeg")
    try: import yt_dlp  # noqa: F401
    except ImportError: sys.exit("yt-dlp is not installed:  pip install -U yt-dlp")
    s3 = fa.r2_client()
    import os
    bucket, base = os.environ.get("R2_BUCKET", ""), os.environ.get("MEDIA_BASE", "").rstrip("/")
    done, got, failed = 0, 0, []
    for i, v in enumerate(todo, 1):
        if a.limit and done >= a.limit: break
        if a.max_gb and got >= a.max_gb * 1e9: print(f"reached --max-gb {a.max_gb}", file=sys.stderr); break
        work = Path(tempfile.mkdtemp(prefix="video_audio_"))
        try:
            print(f"  [{i}/{len(todo)}] {v['id']}  {v['title'][:60]}", file=sys.stderr, flush=True)
            raw = download(v["id"], work); got += raw.stat().st_size
            out = work / "out.m4a"
            secs, kbps = fa.convert(str(raw), str(out))
            sha, size = fa.sha256(out), out.stat().st_size
            key = f"audio/{sha[:16]}.m4a"
            fa.upload(s3, str(out), bucket, key, {"ContentType": "audio/mp4", "CacheControl": "public, max-age=31536000, immutable",
                                                  "Metadata": {"source": watch(v["id"]), "sha256": sha}})
            manifest[watch(v["id"])] = {"url": f"{base}/{key}", "key": key, "sha256": sha, "size": size, "duration": secs,
                                        "src_size": raw.stat().st_size}
            fa.save(manifest); done += 1
            print(f"    done: {raw.stat().st_size / 1e6:.1f} -> {size / 1e6:.1f} MB ({kbps} kbps), {secs // 60} min", file=sys.stderr, flush=True)
        except Exception as e:
            failed.append((v["id"], f"{type(e).__name__}: {e}")); print(f"  FAILED {v['id']}: {e}", file=sys.stderr)
            if "confirm you" in str(e) and not done: print("  YouTube refuses this machine: stopping", file=sys.stderr); break
        finally:
            shutil.rmtree(work, ignore_errors=True)
    print(f"\nhosted {done} videos' audio ({got / 1e9:.2f} GB downloaded), failed {len(failed)}  -> send site/data/media.json", file=sys.stderr)
    for vid, w in failed: print(f"   {vid}  {w}", file=sys.stderr)
    return 1 if failed and not done else 0


if __name__ == "__main__":
    try: sys.exit(main())
    except KeyboardInterrupt: sys.exit("\ninterrupted - everything hosted so far is in site/data/media.json; run again to continue")
