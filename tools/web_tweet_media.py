#!/usr/bin/env python3
r"""Make the site's light copies of the Sheikh's X media, from the archive in R2, and write tweets/xmedia.json, the list the site
build uses to show each tweet's pictures and videos. Run on YOUR computer, once tools/archive_tweet_media.py has finished, with the
same .env (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, ARCHIVE_BUCKET; docs/tweet-archive.md).

    python -m pip install boto3 pillow truststore
    python tools/web_tweet_media.py --dry-run     # what it would make (reads the archive's list in R2)
    python tools/web_tweet_media.py               # make and upload the copies, write tweets/xmedia.json (Ctrl+C any time)
    git add tweets/xmedia.json && git commit -m "Tweets: pictures and videos from the archive" && git push

What it makes, in the same private bucket, under archive/x/web/ (the originals under archive/x/media/ are not touched):
  web/<post id>/<name>-640.jpg, -1200.jpg   each picture and each video's still picture, 640 and 1200 px wide (JPEG), for the
                                            cards and the tweet pages. A picture already that small is used as it is.
  web/<post id>/<media id>-light.mp4        for each video whose archived copy is heavier than 1.1 Mbit/s (720p, 1080p): the
                                            lighter file X offers for it (the one tools/tweets_merge.py chose), so the video plays
                                            on slow connections. If X no longer has it, the site plays the archived copy.
The site (worker/xmedia.js) serves these files from the bucket at /x/..., and only for tweets that are on the site: a hidden tweet's
pictures and videos stop being served at the next build. Every tweet in tweets/collected/ is covered, so showing a tweet later
needs no new run. Resumable: what is already in R2 is not made again (its size is read back from R2).
"""
import argparse, io, json, os, sys, tempfile, time
from pathlib import Path

try:  # use Windows' own certificate store (works behind antivirus / company HTTPS inspection); pip install truststore
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_audio import ROOT, load_env   # noqa: E402
import archive_tweet_media as A          # noqa: E402  (its download with resume, Gone, r2(), head())

TWEETS = ROOT / "tweets"
OUT = TWEETS / "xmedia.json"
WIDTHS = (640, 1200)
LIGHT_BPS = 1_100_000          # a video heavier than this gets a light copy
CACHE = "public, max-age=31536000, immutable"


def rest(key, prefix):
    return key[len(prefix):] if key.startswith(prefix) else key


def web_key(prefix, orig_key, suffix):
    """archive/x/media/<post>/<name>.jpg -> archive/x/web/<post>/<name><suffix>"""
    r = rest(orig_key, prefix)
    post, name = r.split("/")[-2], r.split("/")[-1].rsplit(".", 1)[0]
    return f"{prefix}web/{post}/{name}{suffix}"


def collected_media():
    """every picture and video of tweets/collected/<year>.json: [(kind, url, video url or None, seconds)]"""
    out, seen = [], set()
    for f in sorted(TWEETS.joinpath("collected").glob("[0-9]*.json")):
        for t in json.loads(f.read_text(encoding="utf-8")):
            for m in t.get("media") or []:
                u = m.get("url")
                if not u or u in seen: continue
                seen.add(u)
                out.append((m.get("type"), u, m.get("video") if m.get("type") == "video" else None, m.get("dur") or 0))
    return out


def index(files):
    """the archive's list: every X address (the file copied, and for videos every other variant) -> its entry"""
    idx = {}
    for u, e in files.items():
        idx.setdefault(u, e)
        if e.get("from"): idx.setdefault(e["from"], e)
        for v in e.get("other_variants") or []: idx.setdefault(v, e)
    return idx


def read_manifest(s3, bucket, prefix, local):
    if local:
        return json.loads(Path(local).expanduser().read_text(encoding="utf-8")).get("files", {})
    body = s3.get_object(Bucket=bucket, Key=prefix + "manifest.json")["Body"].read()
    return json.loads(body).get("files", {})


def resize(raw, width):
    """JPEG bytes of the picture `width` px wide (or None when it is already that narrow and a JPEG), and the original size"""
    from PIL import Image, ImageOps
    im = Image.open(io.BytesIO(raw)); fmt = (im.format or "").upper()
    im = ImageOps.exif_transpose(im)
    w, h = im.size
    if w <= width and fmt == "JPEG": return None, (w, h)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA"); bg = Image.new("RGB", im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[-1]); im = bg
    elif im.mode != "RGB": im = im.convert("RGB")
    if w > width: im = im.resize((width, max(1, round(h * width / w))), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=80, optimize=True, progressive=True)
    return b.getvalue(), (w, h)


def main(argv=None, s3=None, fetch=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="only count what would be made")
    ap.add_argument("--manifest", help="read the archive's list from this file instead of R2 (e.g. ~/x-archive/manifest.json)")
    ap.add_argument("--only", nargs="+", choices=["photo", "video"], help="only pictures, or only videos (their still picture and light copy)")
    ap.add_argument("--limit", type=int, help="stop after this many pictures or videos (to try it)")
    ap.add_argument("--no-light", action="store_true", help="make no light video copies (the site then plays the archived copies)")
    ap.add_argument("--work", default=str(Path.home() / "x-archive"), help="folder for half-downloaded videos (default ~/x-archive)")
    a = ap.parse_args(argv)
    load_env()
    prefix = os.environ.get("ARCHIVE_PREFIX", "archive/x/").strip("/") + "/"
    bucket = os.environ.get("ARCHIVE_BUCKET") or os.environ.get("R2_BUCKET", "")
    if not a.dry_run or not a.manifest: s3 = s3 or A.r2()
    idx = index(read_manifest(s3, bucket, prefix, a.manifest))
    items = [x for x in collected_media() if x[0] in ("photo", "video") and (not a.only or x[0] in a.only)]
    old = json.loads(OUT.read_text(encoding="utf-8")).get("m", {}) if OUT.exists() else {}

    todo, missing = [], []
    for kind, u, vu, secs in items:
        pic, vid = idx.get(u), idx.get(vu) if vu else None
        if not pic or (kind == "video" and not vid): missing.append(u); continue
        todo.append((kind, u, vu, secs, pic, vid))
    heavy = [x for x in todo if x[0] == "video" and (x[5].get("bitrate") or 0) > LIGHT_BPS and x[2] != x[5].get("from")]
    if a.dry_run:
        print(f"{len(items)} pictures and videos in tweets/collected; in the archive: {len(todo)}; not in the archive: {len(missing)}")
        print(f"  pictures {sum(1 for x in todo if x[0] == 'photo')}, videos {sum(1 for x in todo if x[0] == 'video')}"
              f" (light copies to make: {0 if a.no_light else len(heavy)}, about"
              f" {0 if a.no_light else sum(LIGHT_BPS / 8 * (x[3] or x[5].get('secs') or 0) for x in heavy) / 1e9:.1f} GB at most)")
        for u in missing[:20]: print("   not in the archive:", u)
        return 0

    work = Path(a.work).expanduser(); work.mkdir(parents=True, exist_ok=True)
    fetch = fetch or A.download
    out, made, n = dict(old), 0, 0

    def save():
        doc = {"note": "X media address -> our copies in the private archive bucket (paths under archive/x/, served by the site at /x/). Written by tools/web_tweet_media.py.",
               "m": dict(sorted(out.items()))}
        tmp = OUT.with_suffix(".tmp"); tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=0), encoding="utf-8"); tmp.replace(OUT)

    have = lambda key: A.head(s3, bucket, key)

    def picture(orig):
        """the 640 and 1200 copies of one archived picture -> {s, l, w, h}"""
        keys = {wd: web_key(prefix, orig["key"], f"-{wd}.jpg") for wd in WIDTHS}
        heads = {wd: have(k) for wd, k in keys.items()}
        meta = next((h.get("Metadata") or {} for h in heads.values() if h), {})
        if all(heads.values()) and meta.get("w") and meta.get("h"):
            return {"s": rest(keys[640], prefix), "l": rest(keys[1200], prefix), "w": int(meta["w"]), "h": int(meta["h"])}
        raw = s3.get_object(Bucket=bucket, Key=orig["key"])["Body"].read()
        res = {}
        for wd in WIDTHS:
            body, (w, h) = resize(raw, wd)
            if body is None: res[wd] = rest(orig["key"], prefix); continue
            s3.put_object(Bucket=bucket, Key=keys[wd], Body=body, ContentType="image/jpeg", CacheControl=CACHE, Metadata={"w": str(w), "h": str(h)})
            res[wd] = rest(keys[wd], prefix)
        return {"s": res[640], "l": res[1200], "w": w, "h": h}

    try:
        for kind, u, vu, secs, pic, vid in todo:
            if a.limit and n >= a.limit: break
            n += 1
            want_light = kind == "video" and not a.no_light and (vid.get("bitrate") or 0) > LIGHT_BPS and vu != vid.get("from")
            o = old.get(u)
            if o and o.get("s") and (kind == "photo" or (o.get("v") and (not want_light or o.get("lt")))): continue   # done in an earlier run
            try:
                rec = picture(pic)
                if kind == "video":
                    rec.update({"v": rest(vid["key"], prefix), "vb": vid.get("size") or 0, "d": round(secs or vid.get("secs") or 0)})
                    if want_light:
                        lk = web_key(prefix, vid["key"], "-light.mp4")
                        h = have(lk)
                        if not h:
                            part = work / ("light-" + lk.rsplit("/", 1)[-1] + ".part")
                            try:
                                fetch(vu, part)
                                if A.sniff(part)[0] != "mp4": raise A.Gone("not an MP4")
                                A.upload(s3, str(part), bucket, lk, {"ContentType": "video/mp4", "CacheControl": CACHE})
                                h = {"ContentLength": part.stat().st_size}
                                part.unlink(missing_ok=True)
                            except A.Gone as e:
                                print(f"  light copy not on X any more ({e}): the site plays the archived copy of {vid['key']}", file=sys.stderr)
                                part.unlink(missing_ok=True)
                        if h: rec.update({"lt": rest(lk, prefix), "lb": h.get("ContentLength") or 0})
                out[u] = rec; made += 1
            except (OSError, ValueError) as e:
                print(f"  skipped {u}: {type(e).__name__} {e}", file=sys.stderr)
            if made % 25 == 0: save()
            print(f"\r  {n} of {len(todo)}", end="", file=sys.stderr, flush=True)
    finally:
        save()
    print(f"\n{made} written to tweets/xmedia.json; not in the archive: {len(missing)}.")
    print("Now: git add tweets/xmedia.json && git commit -m \"Tweets: pictures and videos from the archive\" && git push")
    return 0


if __name__ == "__main__":
    sys.exit(main())
