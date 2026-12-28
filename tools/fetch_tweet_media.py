#!/usr/bin/env python3
r"""SUPERSEDED (2026-12-28): the site now shows the media from the private archive (tools/web_tweet_media.py, docs/tweet-archive.md).
Kept for reference only.

Copy the pictures and videos of the Sheikh's approved X posts into our R2 bucket (the audio's bucket). Run on YOUR machine,
with the same .env as tools/fetch_audio.py (R2_*, MEDIA_BASE; docs/audio-hosting.md). No Telegram login is needed.

    git pull                                   # first: the tweets/approved.json that «تحديث الموقع» on the review page committed
    python tools/fetch_tweet_media.py --dry-run
    python tools/fetch_tweet_media.py          # download from X, upload, record in site/data/media.json
    git add site/data/media.json && git commit -m "Tweets: host media" && git push

Only the media of tweets the Sheikh approved (tweets/approved.json) are copied. Each file goes to R2 as
tweets/<sha16>.<jpg|mp4> (cached forever) and  X's URL -> our URL  is recorded in site/data/media.json; the build then shows the
picture or video on the site instead of a link to X. Pictures are taken in X's "large" size (2048 px at most), videos as the file
tools/tweets_merge.py chose for the site (≤ 1.1 Mbit/s). Resumable (Ctrl+C any time; the next run carries on).
"""
import argparse, json, os, sys, tempfile, time, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_audio import ROOT, load_env, load_manifest, r2_client, save, sha256, upload   # noqa: E402

TWEETS = ROOT / "tweets"
HOSTS = ("https://pbs.twimg.com/", "https://video.twimg.com/")
MAX_BYTES = 200e6


def todo_list(manifest):
    approved = set(json.loads((TWEETS / "approved.json").read_text(encoding="utf-8"))) if (TWEETS / "approved.json").exists() else set()
    out, seen = [], set()
    for f in sorted((TWEETS / "collected").glob("[0-9]*.json")) if approved else []:
        for t in json.loads(f.read_text(encoding="utf-8")):
            if t.get("id") not in approved: continue
            for m in t.get("media", []):
                for kind, u in (("photo", m.get("url")), ("video", m.get("video") if m.get("type") == "video" else None)):
                    if u and u.startswith(HOSTS) and u not in manifest and u not in seen:
                        seen.add(u); out.append({"url": u, "kind": kind, "post": t["id"]})
    return out


def download(url, dst, tries=4):
    src = url + ("?name=large" if url.startswith("https://pbs.twimg.com/") and "?" not in url else "")
    for n in range(tries):
        try:
            req = urllib.request.Request(src, headers={"user-agent": "Mozilla/5.0 (almuhaymid media copy)"})
            with urllib.request.urlopen(req, timeout=60) as r, open(dst, "wb") as f:
                size = 0
                while chunk := r.read(1 << 16):
                    size += len(chunk)
                    if size > MAX_BYTES: raise ValueError("file too large")
                    f.write(chunk)
                return r.headers.get("content-type", "")
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 410): raise   # gone from X: retrying will not help
            if n == tries - 1: raise
        except Exception:
            if n == tries - 1: raise
        time.sleep(2 ** n)


def main(argv=None, s3=None, fetch=download):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    load_env()
    manifest = load_manifest()
    todo = todo_list(manifest)
    print(f"{len(todo)} pictures and videos of approved posts not hosted yet", file=sys.stderr)
    if a.dry_run:
        for t in todo: print(f"  {t['kind']:5} post {t['post']:20} {t['url']}")
        return 0
    if not todo: return 0
    s3 = s3 or r2_client()
    bucket, base = os.environ.get("R2_BUCKET", ""), os.environ.get("MEDIA_BASE", "").rstrip("/")
    done, failed = 0, []
    with tempfile.TemporaryDirectory(prefix="tweet_media_") as work:
        for i, t in enumerate(todo, 1):
            raw = Path(work) / "in"
            try:
                print(f"  [{i}/{len(todo)}] {t['kind']} of {t['post']}", file=sys.stderr, flush=True)
                ctype = fetch(t["url"], str(raw)) or ""
                with open(raw, "rb") as fh: head = fh.read(12)
                if t["kind"] == "video":
                    if head[4:8] != b"ftyp": raise ValueError("not an MP4 file")
                    ext, ctype = "mp4", "video/mp4"
                elif head[:3] == b"\xff\xd8\xff": ext, ctype = "jpg", "image/jpeg"
                elif head[:8] == b"\x89PNG\r\n\x1a\n": ext, ctype = "png", "image/png"
                elif head[:4] == b"RIFF" and head[8:12] == b"WEBP": ext, ctype = "webp", "image/webp"
                else: raise ValueError(f"not a picture ({ctype})")
                sha, size = sha256(raw), raw.stat().st_size
                key = f"tweets/{sha[:16]}.{ext}"
                upload(s3, str(raw), bucket, key, {"ContentType": ctype, "CacheControl": "public, max-age=31536000, immutable", "Metadata": {"source": t["url"][:900], "sha256": sha}})
                manifest[t["url"]] = {"url": f"{base}/{key}", "key": key, "sha256": sha, "size": size}
                save(manifest); done += 1
            except Exception as e:
                failed.append((t["url"], f"{type(e).__name__}: {e}")); print(f"  FAILED {t['url']}: {e}", file=sys.stderr)
            finally:
                if raw.exists(): raw.unlink()
    print(f"\nhosted {done} files, failed {len(failed)}  -> commit site/data/media.json")
    for u, w in failed: print(f"   {u}  {w}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
