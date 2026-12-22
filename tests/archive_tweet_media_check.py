#!/usr/bin/env python3
"""tools/archive_tweet_media.py against a fake X media server and a fake R2 (no network, no keys).
Usage: python tests/archive_tweet_media_check.py

Checks: reposts and other accounts are left out; a post's video goes up at its highest bitrate, its thumbnail and pictures at the
original size; a video whose connection drops half-way carries on from where it stopped (HTTP Range) instead of starting again;
a picture X refuses at ?name=orig falls back to the next size, a video whose best file is gone to the next variant (and is
flagged); a file gone at every size is reported, and the exit code says so; the post files go up as they are; a second run
downloads nothing again; with the list lost (here and in R2) nothing is downloaded either; --verify finds a file missing in R2;
--dry-run needs no keys; --limit stops early."""
import io, json, os, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import archive_tweet_media as A   # noqa: E402

JPG = b"\xff\xd8\xff\xe0" + b"j" * 3000
PNG = b"\x89PNG\r\n\x1a\n" + b"p" * 2000
MP4 = b"\x00\x00\x00\x18ftypmp42" + bytes(range(256)) * 400          # ~100 KB
MP4_LOW = b"\x00\x00\x00\x18ftypmp42" + b"l" * 5000

FILES = {   # path?query on the fake server -> body
    "/pbs/media/AAA.jpg?name=orig": JPG,
    "/pbs/media/BBB.png?name=large": PNG,                              # orig and 4096x4096 refused: falls back
    "/pbs/ext_tw_video_thumb/111/pu/img/t1.jpg?name=orig": JPG,
    "/pbs/amplify_video_thumb/222/img/t2.jpg?name=orig": JPG,
    "/pbs/profile_images/9/me.jpg": JPG,
    "/pbs/profile_banners/5/77/1500x500": JPG,
    "/vid/ext_tw_video/111/pu/vid/1280x720/best.mp4": MP4,               # first answer cut half-way
    "/vid/ext_tw_video/111/pu/vid/320x180/low.mp4": MP4_LOW,
    "/vid/amplify_video/222/vid/avc1/480x852/low.mp4?tag=1": MP4_LOW,    # its best is gone
    "/pbs/media/RT.jpg?name=orig": JPG,
}
HITS, RANGES, CUT = [], [], {"/vid/ext_tw_video/111/pu/vid/1280x720/best.mp4"}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        p = self.path
        HITS.append(p)
        body = FILES.get(p)
        if body is None: self.send_response(404); self.end_headers(); return
        rng = self.headers.get("range")
        start = int(rng.split("=")[1].split("-")[0]) if rng else 0
        if rng: RANGES.append((p, start))
        part = body[start:]
        self.send_response(206 if rng else 200)
        self.send_header("content-length", str(len(part)))
        if rng: self.send_header("content-range", f"bytes {start}-{len(body) - 1}/{len(body)}")
        self.end_headers()
        if p in CUT:
            CUT.discard(p)
            self.wfile.write(part[: len(part) // 2]); self.wfile.flush()
            self.connection.shutdown(2); return
        self.wfile.write(part)


class NotFound(Exception):
    def __init__(self): self.response = {"Error": {"Code": "404"}}


class FakeS3:
    def __init__(self): self.objs = {}

    def upload_file(self, path, bucket, key, ExtraArgs=None, **kw):
        self.objs[key] = {"body": Path(path).read_bytes(), "meta": (ExtraArgs or {}).get("Metadata", {}), "type": (ExtraArgs or {}).get("ContentType")}

    def put_object(self, Bucket, Key, Body, **kw): self.objs[Key] = {"body": Body, "meta": {}, "type": kw.get("ContentType")}

    def head_object(self, Bucket, Key):
        o = self.objs.get(Key)
        if not o: raise NotFound()
        return {"ContentLength": len(o["body"]), "Metadata": dict(o["meta"])}

    def get_object(self, Bucket, Key):
        o = self.objs.get(Key)
        if not o: raise NotFound()
        return {"Body": io.BytesIO(o["body"])}

    def list_objects_v2(self, Bucket, Prefix, **kw):
        return {"Contents": [{"Key": k, "Size": len(o["body"])} for k, o in self.objs.items() if k.startswith(Prefix)], "IsTruncated": False}


def post(pid, user="njde8", rt=False, media=(), videos=(), text="نص"):
    return {"id": pid, "createdAt": f"Mon Jan 0{int(pid[-1]) + 1} 10:00:00 +0000 2024", "isRetweet": rt, "fullText": ("RT @x: " if rt else "") + text,
            "author": {"userName": user, "profilePicture": "https://pbs.twimg.com/profile_images/9/me_normal.jpg",
                       "coverPicture": "https://pbs.twimg.com/profile_banners/5/77"},
            "media": list(media), "videos": list(videos)}


def vid(dur, *variants):
    return {"durationMillis": dur, "variants": [{"contentType": "application/x-mpegURL", "url": "https://video.twimg.com/x.m3u8"}]
            + [{"bitrate": b, "contentType": "video/mp4", "url": u} for b, u in variants]}


POSTS = [
    post("1001", media=["https://pbs.twimg.com/media/AAA.jpg", "https://pbs.twimg.com/ext_tw_video_thumb/111/pu/img/t1.jpg"],
         videos=[vid(60000, (256000, "https://video.twimg.com/ext_tw_video/111/pu/vid/320x180/low.mp4"),
                     (2176000, "https://video.twimg.com/ext_tw_video/111/pu/vid/1280x720/best.mp4"))]),
    post("1002", media=["https://pbs.twimg.com/media/BBB.png", "https://pbs.twimg.com/amplify_video_thumb/222/img/t2.jpg"],
         videos=[vid(30000, (950000, "https://video.twimg.com/amplify_video/222/vid/avc1/720x1280/gone.mp4?tag=1"),
                     (632000, "https://video.twimg.com/amplify_video/222/vid/avc1/480x852/low.mp4?tag=1"))]),
    post("1003", media=["https://pbs.twimg.com/media/LOST.jpg"]),                       # gone at every size
    post("1004", media=["https://pbs.twimg.com/media/AAA.jpg"]),                        # same picture again: one file, two posts
    post("1005", rt=True, media=["https://pbs.twimg.com/media/RT.jpg"]),                # repost: left out
    post("1006", user="someoneelse", media=["https://pbs.twimg.com/media/RT.jpg"]),     # not his: left out
]

fails = []


def check(name, ok):
    print(("  ok   " if ok else "  FAIL ") + name)
    if not ok: fails.append(name)


def run(*args, s3=None):
    out, err = io.StringIO(), io.StringIO()
    so, se = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    try: code = A.main(list(args), s3=s3)
    finally: sys.stdout, sys.stderr = so, se
    return code, out.getvalue() + err.getvalue()


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    A.ORIGIN.update({"https://pbs.twimg.com/": base + "/pbs/", "https://video.twimg.com/": base + "/vid/"})
    A.TRIES, A.TIMEOUT = 3, 5
    real_sleep = time.sleep
    A.time.sleep = lambda s: real_sleep(0.01)
    for k in ("ARCHIVE_BUCKET", "ARCHIVE_PREFIX"): os.environ.pop(k, None)
    os.environ.update({"R2_BUCKET": "bucket", "R2_ACCOUNT_ID": "0" * 32, "R2_ACCESS_KEY_ID": "k", "R2_SECRET_ACCESS_KEY": "s"})

    with tempfile.TemporaryDirectory() as tmp:
        data, work = Path(tmp) / "export", Path(tmp) / "work"
        (data / "raw").mkdir(parents=True)
        (data / "merged_all.json").write_text(json.dumps(POSTS, ensure_ascii=False), encoding="utf-8")
        (data / "raw" / "apify_1.json").write_text(json.dumps(POSTS[:2], ensure_ascii=False), encoding="utf-8")
        W = ["--work", str(work)]

        code, out = run(str(data), "--dry-run", *W)
        check("dry run needs no keys and counts his posts only", code == 0 and "4 of his own posts in 2 file(s)" in out)
        check("dry run counts 2 videos, 3 pictures, 2 thumbnails", "video        2" in out and "photo        3" in out and "thumb        2" in out)
        check("dry run copied nothing", not HITS)

        s3 = FakeS3()
        code, out = run(str(data), "--limit", "2", *W, s3=s3)
        media = [k for k in s3.objs if "/media/" in k or "/profile/" in k]
        check("--limit 2 copies two files", code == 0 and len(media) == 2)

        code, out = run(str(data), *W, s3=s3)
        o = s3.objs
        check("exit code 1 when a file failed", code == 1)
        check("best video went up whole", o["archive/x/media/1001/111.mp4"]["body"] == MP4 and o["archive/x/media/1001/111.mp4"]["type"] == "video/mp4")
        check("cut download carried on from where it stopped", any(p.endswith("best.mp4") and s > 0 for p, s in RANGES))
        check("thumbnail and picture at original size", o["archive/x/media/1001/111-thumb.jpg"]["body"] == JPG and o["archive/x/media/1001/AAA.jpg"]["body"] == JPG)
        check("picture refused at orig falls back to large", o["archive/x/media/1002/BBB.png"]["body"] == PNG)
        check("video whose best is gone takes the next variant", o["archive/x/media/1002/222.mp4"]["body"] == MP4_LOW)
        check("profile picture at full size and banner", o["archive/x/profile/9-me.jpg"]["body"] == JPG and "archive/x/profile/banner-5-77.jpg" in o)
        check("post files kept as they are", o["archive/x/posts/merged_all.json"]["body"] == (data / "merged_all.json").read_bytes()
              and "archive/x/posts/apify_1.json" in o)
        check("reposts and other accounts left out", not any("RT" in k for k in o) and not any("RT.jpg" in h for h in HITS))
        man = json.loads(o["archive/x/manifest.json"]["body"])
        f = man["files"]
        check("list in R2 maps X links to keys, sizes and checksums",
              f["https://pbs.twimg.com/media/AAA.jpg"]["key"] == "archive/x/media/1001/AAA.jpg" and f["https://pbs.twimg.com/media/AAA.jpg"]["size"] == len(JPG)
              and len(f["https://pbs.twimg.com/media/AAA.jpg"]["sha256"]) == 64)
        check("a picture in two posts is one file listed under both", f["https://pbs.twimg.com/media/AAA.jpg"]["posts"] == ["1001", "1004"]
              and sorted(man["posts"]["1004"]) == ["archive/x/media/1001/AAA.jpg"])
        v1 = f["https://video.twimg.com/ext_tw_video/111/pu/vid/1280x720/best.mp4"]
        v2 = f["https://video.twimg.com/amplify_video/222/vid/avc1/720x1280/gone.mp4?tag=1"]
        check("best video flagged best, the other flagged lower", v1["best"] and v1["bitrate"] == 2176000 and not v2["best"] and v2["bitrate"] == 632000)
        check("file gone at every size reported", "LOST.jpg" in (work / "failed.txt").read_text() and "1 failed" in out)
        check("local list kept", json.loads((work / "manifest.json").read_text())["count"] == 8)
        check("no half-downloaded files left", not list((work / "parts").glob("*.part")))

        n = len(HITS)
        code, out = run(str(data), *W, s3=s3)
        check("second run downloads only the failed one again", [h for h in HITS[n:] if "LOST" not in h] == [] and "0 files" in out)

        (work / "manifest.json").unlink(); s3.objs.pop("archive/x/manifest.json")
        n = len(HITS)
        code, out = run(str(data), *W, s3=s3)
        check("with the list lost, nothing is downloaded again", [h for h in HITS[n:] if "LOST" not in h] == [] and "8 found already in R2" in out)

        s3.objs.pop("archive/x/media/1002/BBB.png")
        code, out = run(str(data), "--verify", *W, s3=s3)
        check("--verify finds the missing file and the one not copied", code == 1 and "MISSING archive/x/media/1002/BBB.png" in out and "not copied yet: 1" in out)

    srv.shutdown()
    print("\nall passed" if not fails else f"\n{len(fails)} FAILED")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
