#!/usr/bin/env python3
r"""Back up every picture and video of the Sheikh's own X posts (njde8) into R2, at the best quality X keeps, so nothing is lost
if the account closes. Run on YOUR computer, with the same .env as tools/fetch_audio.py (R2_*; docs/tweet-archive.md).

    python tools/archive_tweet_media.py ~/x-export --dry-run      # counts and estimated size, needs no keys
    python tools/archive_tweet_media.py ~/x-export                # download from X, upload to R2 (Ctrl+C any time)
    python tools/archive_tweet_media.py ~/x-export --verify       # compare what is in R2 with the list

~/x-export is the folder with the exported post files (merged_all.json, own_posts.json, raw/...), or the files themselves.
Reposts are left out (other people's media); his replies are kept. What gets copied, under archive/x/ in the bucket:
  posts/<file>.json                      the post files themselves, as given
  media/<post id>/<media id>.mp4         each video, the highest-bitrate MP4 (the sound is inside the file)
  media/<post id>/<media id>-thumb.jpg   its thumbnail, original size
  media/<post id>/<name>.jpg|png         each picture, original size (?name=orig)
  profile/...                            his profile picture (original size) and banner
  manifest.json                          X link -> R2 key, size, sha256, posts (also kept locally in --work)
Nothing on X is changed and nothing in R2 is deleted. Resumable: a half-downloaded video carries on where it stopped, and what
is already in R2 is never downloaded again (checked in the list, then in R2 itself, so a lost list costs no downloads).
"""
import argparse, hashlib, json, os, random, re, socket, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

try:  # use Windows' own certificate store (works behind antivirus / company HTTPS inspection); pip install truststore
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_audio import load_env, sha256, upload   # noqa: E402

ACCOUNT = "njde8"
HOSTS = ("https://pbs.twimg.com/", "https://video.twimg.com/")
ORIGIN = {}            # tests point X's hosts at a local server: {"https://pbs.twimg.com/": "http://127.0.0.1:port/pbs/"}
TRIES, TIMEOUT, CHUNK = 8, 60, 1 << 16
EST_MB = {"photo": 0.35, "thumb": 0.08, "profile": 0.3, "banner": 0.3}   # rough sizes for --dry-run (videos: bitrate x length)
ORDER = {"profile": 0, "banner": 0, "photo": 1, "thumb": 2, "video": 3}


class Gone(Exception):
    """X answers 403/404/410 for this address: retrying will not help, try the next size or variant."""


# ---------------------------------------------------------------- what to copy

def is_repost(t):
    return bool(t.get("isRetweet")) or (t.get("fullText") or t.get("text") or "").startswith("RT @")


def json_files(paths):
    out = []
    for p in paths:
        p = Path(p).expanduser()
        if p.is_dir(): out += sorted(q for q in p.rglob("*.json") if q.is_file() and q.name != "manifest.json")
        elif p.is_file(): out.append(p)
        else: sys.exit(f"not found: {p}")
    return out


def load_posts(files, account=ACCOUNT):
    posts = {}
    for f in files:
        try: data = json.loads(f.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError): continue
        if isinstance(data, dict): data = data.get("tweets") or data.get("items") or []
        for t in data if isinstance(data, list) else []:
            if not isinstance(t, dict) or not t.get("id") or is_repost(t): continue
            who = ((t.get("author") or {}).get("userName") or "").lower()
            if who and who != account.lower(): continue
            old = posts.get(str(t["id"]))
            if not old or len(json.dumps(t)) > len(json.dumps(old)): posts[str(t["id"])] = t    # keep the fullest copy
    return posts


def _media_id(url):
    m = re.search(r"/(?:ext_tw_video|amplify_video|tweet_video|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)/(\d+)/", url)
    return m.group(1) if m else hashlib.sha1(url.encode()).hexdigest()[:16]


def _ext(url, default):
    m = re.search(r"\.(jpe?g|png|webp|gif|mp4)(?:\?|$)", url.split("?")[0] + "?")
    return {"jpeg": "jpg"}.get(m.group(1), m.group(1)) if m else default


def _sizes(url, names):
    if "?" in url: return [url]
    return [f"{url}?name={n}" for n in names] + [url]


def _when(t):
    try: return parsedate_to_datetime(t.get("createdAt", "")).timestamp()
    except (TypeError, ValueError): return 0.0


def _profile_key(it):
    tail = it["cands"][0].split("profile_images/")[-1]           # 826477338565156864/7IzFnbam.jpg
    return "profile/" + re.sub(r"[^\w.]+", "-", tail).strip("-")


def plan(posts, prefix):
    items = {}

    def add(url, kind, post, key_fn, cands, est, extra=None):
        if not url or not url.startswith(HOSTS): return
        it = items.get(url)
        if it:
            if post and post not in it["posts"]: it["posts"].append(post)
            return
        items[url] = it = {"url": url, "kind": kind, "posts": [post] if post else [], "cands": cands, "est": est, "key_fn": key_fn,
                           "date": _when(posts[post]) if post else 0.0, **(extra or {})}

    for pid, t in posts.items():
        for v in t.get("videos") or []:
            mp4 = sorted((x for x in v.get("variants") or [] if x.get("contentType") == "video/mp4" and x.get("url")),
                         key=lambda x: x.get("bitrate") or 0, reverse=True)
            if not mp4: continue
            best = mp4[0]
            secs = (v.get("durationMillis") or 0) / 1000
            add(best["url"], "video", pid, lambda it: f"media/{it['key_post']}/{_media_id(it['url'])}.mp4",
                [x["url"] for x in mp4], (best.get("bitrate") or 1_000_000) / 8 * secs / 1e6,
                {"secs": secs, "bitrates": {x["url"]: x.get("bitrate") or 0 for x in mp4}})
        for u in t.get("media") or []:
            if not isinstance(u, str): continue
            if "_video_thumb/" in u:
                add(u, "thumb", pid, lambda it: f"media/{it['key_post']}/{_media_id(it['url'])}-thumb.{_ext(it['url'], 'jpg')}",
                    _sizes(u, ["orig", "large"]), EST_MB["thumb"])
            else:
                name = u.split("?")[0].rsplit("/", 1)[-1].rsplit(".", 1)[0]
                add(u, "photo", pid, lambda it, name=name: f"media/{it['key_post']}/{name}.{_ext(it['url'], 'jpg')}",
                    _sizes(u, ["orig", "4096x4096", "large"]), EST_MB["photo"])
        a = t.get("author") or {}
        pic, ban = a.get("profilePicture"), a.get("coverPicture")
        if pic:
            big = re.sub(r"_(normal|bigger|mini|x96|200x200|400x400)(\.\w+)$", r"\2", pic)
            add(pic, "profile", None, _profile_key, list(dict.fromkeys([big, re.sub(r"(\.\w+)$", r"_400x400\1", big), pic])),
                EST_MB["profile"])
        if ban:
            add(ban, "banner", None, lambda it: "profile/banner-" + re.sub(r"\W+", "-", it["url"].split("profile_banners/")[-1]) + ".jpg",
                [ban + "/1500x500", ban], EST_MB["banner"])
    out = []
    for it in items.values():
        it["posts"].sort(key=lambda p: (len(p), p))
        it["key_post"] = it["posts"][0] if it["posts"] else ""
        it["key"] = prefix + it.pop("key_fn")(it)
        out.append(it)
    # small things first (most files saved soonest), then videos, newest post first
    out.sort(key=lambda it: (ORDER[it["kind"]], -it["date"]))
    return out


# ---------------------------------------------------------------- download

def _real(url):
    for k, v in ORIGIN.items():
        if url.startswith(k): return v + url[len(k):]
    return url


def download(url, dst, say=lambda s: None):
    """Download url into dst (a .part file), carrying on from what is already in dst. Returns the content type."""
    dst = Path(dst)
    for n in range(TRIES):
        have = dst.stat().st_size if dst.exists() else 0
        hdr = {"user-agent": "Mozilla/5.0 (almuhaymid archive copy)"}
        if have: hdr["range"] = f"bytes={have}-"
        try:
            with urllib.request.urlopen(urllib.request.Request(_real(url), headers=hdr), timeout=TIMEOUT) as r:
                if r.status == 206:
                    m = re.search(r"/(\d+)$", r.headers.get("content-range", ""))
                    total = int(m.group(1)) if m else None
                    mode = "ab"
                else:
                    total = int(r.headers["content-length"]) if r.headers.get("content-length") else None
                    mode, have = "wb", 0
                got, last = have, time.monotonic()
                with open(dst, mode) as f:
                    while chunk := r.read(CHUNK):
                        f.write(chunk); got += len(chunk)
                        if time.monotonic() - last > 2:
                            say(f"{got / 1e6:.1f}" + (f" of {total / 1e6:.1f}" if total else "") + " MB"); last = time.monotonic()
                if total is not None and got != total: raise ConnectionError(f"connection ended at {got} of {total} bytes")
                return r.headers.get("content-type", "")
        except urllib.error.HTTPError as e:
            if e.code == 416 and have:     # the .part file is already complete (or wrong): start again once
                dst.unlink(); continue
            if e.code in (403, 404, 410): raise Gone(f"HTTP {e.code}")
            err = e
        except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError) as e:
            err = e
        if n == TRIES - 1: raise err
        wait = min(300, 5 * 2 ** n) * (0.8 + 0.4 * random.random())
        say(f"{type(err).__name__}, trying again in {wait:.0f} s")
        time.sleep(wait)


def sniff(path):
    with open(path, "rb") as f: h = f.read(12)
    if h[4:8] == b"ftyp": return "mp4", "video/mp4"
    if h[:3] == b"\xff\xd8\xff": return "jpg", "image/jpeg"
    if h[:8] == b"\x89PNG\r\n\x1a\n": return "png", "image/png"
    if h[:4] == b"RIFF" and h[8:12] == b"WEBP": return "webp", "image/webp"
    if h[:4] == b"GIF8": return "gif", "image/gif"
    return None, None


# ---------------------------------------------------------------- R2

def r2():
    need = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]
    miss = [k for k in need if not os.environ.get(k)]
    if miss: sys.exit("missing in .env: " + ", ".join(miss) + " (see docs/tweet-archive.md)")
    if not (os.environ.get("ARCHIVE_BUCKET") or os.environ.get("R2_BUCKET")): sys.exit("missing in .env: R2_BUCKET (or ARCHIVE_BUCKET)")
    import boto3
    from botocore.config import Config
    return boto3.client("s3", region_name="auto", aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
                        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
                        endpoint_url=os.environ.get("R2_ENDPOINT") or f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
                        config=Config(retries={"max_attempts": 10, "mode": "adaptive"}, connect_timeout=30, read_timeout=120))


def head(s3, bucket, key):
    try: return s3.head_object(Bucket=bucket, Key=key)
    except Exception as e:
        code = str(getattr(e, "response", {}).get("Error", {}).get("Code", ""))
        if code in ("404", "NoSuchKey", "NotFound"): return None
        raise


class Manifest:
    def __init__(self, path, s3=None, bucket=None, key=None):
        self.path, self.s3, self.bucket, self.key = Path(path), s3, bucket, key
        self.files, self.dirty = {}, 0
        if self.path.exists():
            self.files = json.loads(self.path.read_text(encoding="utf-8")).get("files", {})
        elif s3:                       # another computer, or the local list was lost: start from the copy in R2
            try:
                body = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
                self.files = json.loads(body).get("files", {})
                print(f"  carried on from the list in R2 ({len(self.files)} files)", file=sys.stderr)
            except Exception:
                pass

    def doc(self, prefix):
        by_post = {}
        for u, e in self.files.items():
            for p in e.get("posts", []): by_post.setdefault(p, []).append(e["key"])
        return {"account": ACCOUNT, "prefix": prefix, "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "count": len(self.files), "bytes": sum(e.get("size", 0) for e in self.files.values()),
                "files": dict(sorted(self.files.items())), "posts": dict(sorted(by_post.items()))}

    def save(self, prefix, push=False):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        data = json.dumps(self.doc(prefix), ensure_ascii=False, indent=1)
        tmp = self.path.with_suffix(".tmp"); tmp.write_text(data, encoding="utf-8"); tmp.replace(self.path)
        if push and self.s3:
            self.s3.put_object(Bucket=self.bucket, Key=self.key, Body=data.encode("utf-8"), ContentType="application/json")
            self.dirty = 0


def entry(it, key, size, sha, src):
    e = {"key": key, "kind": it["kind"], "size": size, "sha256": sha, "posts": it["posts"], "from": src}
    if it["kind"] == "video":
        e["bitrate"] = it["bitrates"].get(src, 0); e["best"] = src == it["cands"][0]; e["secs"] = round(it["secs"], 1)
        e["other_variants"] = [u for u in it["cands"] if u != src]
    return e


# ---------------------------------------------------------------- main

def main(argv=None, s3=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("paths", nargs="+", help="the exported post files, or the folder that has them")
    ap.add_argument("--dry-run", action="store_true", help="only count what would be copied")
    ap.add_argument("--verify", action="store_true", help="compare what is in R2 with the list")
    ap.add_argument("--only", nargs="+", choices=["video", "photo", "thumb", "profile"], help="only these kinds")
    ap.add_argument("--max-gb", type=float, help="stop after downloading about this much (a batch)")
    ap.add_argument("--limit", type=int, help="stop after this many files (to try it)")
    ap.add_argument("--work", default=str(Path.home() / "x-archive"), help="folder for half-downloaded files and the list (default ~/x-archive)")
    ap.add_argument("--account", default=ACCOUNT)
    a = ap.parse_args(argv)
    load_env()
    prefix = os.environ.get("ARCHIVE_PREFIX", "archive/x/").strip("/") + "/"
    bucket = os.environ.get("ARCHIVE_BUCKET") or os.environ.get("R2_BUCKET", "")
    work = Path(a.work).expanduser()
    files = json_files(a.paths)
    posts = load_posts(files, a.account)
    if not posts: sys.exit("no posts found in " + ", ".join(map(str, a.paths)))
    items = plan(posts, prefix)
    if a.only: items = [it for it in items if it["kind"] in a.only or (it["kind"] == "banner" and "profile" in a.only)]

    if a.dry_run:
        done = Manifest(work / "manifest.json").files
        print(f"{len(posts)} of his own posts in {len(files)} file(s); bucket {bucket or '(R2_BUCKET not set)'}, folder {prefix}")
        for kind in ("video", "photo", "thumb", "profile", "banner"):
            ks = [it for it in items if it["kind"] == kind]
            if not ks: continue
            left = [it for it in ks if it["url"] not in done]
            extra = f", {sum(it.get('secs', 0) for it in ks) / 3600:.1f} hours" if kind == "video" else ""
            print(f"  {kind:8} {len(ks):5}{extra}, about {sum(it['est'] for it in ks) / 1000:.2f} GB; not copied yet: {len(left)}"
                  f" (about {sum(it['est'] for it in left) / 1000:.2f} GB)")
        print(f"  post files {len(files)} ({sum(f.stat().st_size for f in files) / 1e6:.1f} MB)")
        print(f"  total about {sum(it['est'] for it in items) / 1000:.1f} GB (pictures are a guess until downloaded)")
        return 0

    s3 = s3 or r2()
    man = Manifest(work / "manifest.json", s3, bucket, prefix + "manifest.json")

    if a.verify:
        have, token = {}, None
        while True:
            kw = {"Bucket": bucket, "Prefix": prefix, **({"ContinuationToken": token} if token else {})}
            r = s3.list_objects_v2(**kw)
            for o in r.get("Contents", []): have[o["Key"]] = o["Size"]
            if not r.get("IsTruncated"): break
            token = r["NextContinuationToken"]
        missing = [it for it in items if it["url"] not in man.files]
        bad = [(u, e) for u, e in man.files.items() if have.get(e["key"]) != e.get("size")]
        worse = [u for u, e in man.files.items() if e.get("kind") == "video" and not e.get("best")]
        print(f"in R2 under {prefix}: {len(have)} objects, {sum(have.values()) / 1e9:.2f} GB")
        print(f"  listed and present: {len(man.files) - len(bad)}; listed but missing or wrong size in R2: {len(bad)}")
        print(f"  not copied yet: {len(missing)}; videos kept at a lower quality because X refused the best: {len(worse)}")
        for u, e in bad[:50]: print(f"   MISSING {e['key']}  ({u})")
        for it in missing[:50]: print(f"   NOT YET {it['kind']} of post {it['key_post']}  {it['url']}")
        return 1 if bad or missing else 0

    # 1. the post files themselves (small, and the text matters most)
    for f in files:
        key, sha = prefix + "posts/" + f.name, sha256(f)
        h = head(s3, bucket, key)
        if h and (h.get("Metadata") or {}).get("sha256") == sha: continue
        if h:                          # a different file with the same name (a newer export): keep both
            key = prefix + "posts/" + f.stem + "-" + sha[:8] + f.suffix
            if head(s3, bucket, key): continue
        print(f"  post file {f.name} ({f.stat().st_size / 1e6:.1f} MB)", file=sys.stderr, flush=True)
        upload(s3, str(f), bucket, key, {"ContentType": "application/json", "Metadata": {"sha256": sha}})

    # 2. the media
    todo = [it for it in items if it["url"] not in man.files]
    print(f"{len(items)} pictures and videos, {len(items) - len(todo)} already in R2, {len(todo)} to copy "
          f"(about {sum(it['est'] for it in todo) / 1000:.1f} GB)", file=sys.stderr, flush=True)
    parts = work / "parts"; parts.mkdir(parents=True, exist_ok=True)
    done = skipped = got_bytes = in_a_row = 0
    failed = []
    try:
        for i, it in enumerate(todo, 1):
            if a.limit and done >= a.limit: break
            if a.max_gb and got_bytes >= a.max_gb * 1e9: print("  --max-gb reached", file=sys.stderr); break
            if in_a_row >= 5:
                print("  5 files in a row failed on the connection: stopping. Run the same command again later.", file=sys.stderr); break
            tag = f"[{i}/{len(todo)}] {it['kind']} of post {it['key_post'] or 'profile'}"
            try:
                h = head(s3, bucket, it["key"])
                meta = (h or {}).get("Metadata") or {}
                if h and meta.get("sha256") and meta.get("from"):           # uploaded earlier, list lost: no download needed
                    man.files[it["url"]] = entry(it, it["key"], h.get("ContentLength", 0), meta["sha256"], _unquote(meta["from"]))
                    skipped += 1; man.dirty += 1; man.save(prefix); continue
                src = err = None
                for cand in it["cands"]:
                    part = parts / (hashlib.sha1(cand.encode()).hexdigest()[:20] + ".part")
                    try:
                        say = lambda s, tag=tag: print(f"\r  {tag}: {s}" + " " * 10, end="", file=sys.stderr, flush=True)
                        say("downloading")
                        download(cand, part, say)
                        src = cand; break
                    except Gone as e:
                        err = e
                        if part.exists(): part.unlink()
                    except Exception as e:
                        err = e; break                     # network trouble after all retries: keep the .part, next run carries on
                print("\r" + " " * 90 + "\r", end="", file=sys.stderr)
                if not src:
                    in_a_row = 0 if isinstance(err, Gone) else in_a_row + 1
                    failed.append((it, f"{type(err).__name__}: {err}")); print(f"  FAILED {tag}: {err}", file=sys.stderr); continue
                ext, ctype = sniff(part)
                if not ext or (it["kind"] == "video") != (ext == "mp4"):
                    part.unlink(); failed.append((it, f"not a {'video' if it['kind'] == 'video' else 'picture'} file")); continue
                key = re.sub(r"\.\w+$", "." + ext, it["key"])
                sha, size = sha256(part), part.stat().st_size
                upload(s3, str(part), bucket, key, {"ContentType": ctype, "Metadata": {
                    "sha256": sha, "from": _quote(src), "post": it["key_post"]}})
                man.files[it["url"]] = entry(it, key, size, sha, src)
                man.dirty += 1; man.save(prefix, push=man.dirty >= 25)
                part.unlink(); done += 1; got_bytes += size; in_a_row = 0
                print(f"  {tag}: {size / 1e6:.1f} MB" + ("" if src == it["cands"][0] else "  (lower quality: X refused the best)"),
                      file=sys.stderr, flush=True)
            except Exception as e:              # R2 unreachable after its retries, a full disk ...: note it, go on
                in_a_row += 1
                failed.append((it, f"{type(e).__name__}: {e}")); print(f"\n  FAILED {tag}: {e}", file=sys.stderr)
    except KeyboardInterrupt:
        print("\n  stopped; run the same command again to carry on", file=sys.stderr)
    finally:
        man.save(prefix, push=bool(man.dirty) or done > 0)
    left = len([it for it in items if it["url"] not in man.files])
    print(f"\ncopied {done} files ({got_bytes / 1e9:.2f} GB) this run, {skipped} found already in R2, {len(failed)} failed; "
          f"{len(man.files)} of {len(items)} in R2 now, {left} left")
    if failed:
        with open(work / "failed.txt", "w", encoding="utf-8") as f:
            for it, why in failed: f.write(f"{it['kind']}\t{it['key_post']}\t{it['url']}\t{why}\n")
        print(f"failed ones (also in {work / 'failed.txt'}); running again retries them:")
        for it, why in failed[:30]: print(f"   {it['kind']} of post {it['key_post']}: {why}")
    return 1 if failed else 0


def _quote(s):        # R2/S3 metadata must be plain ASCII
    return urllib.parse.quote(s[:900], safe=":/?=&")


def _unquote(s):
    return urllib.parse.unquote(s)


if __name__ == "__main__":
    sys.exit(main())
