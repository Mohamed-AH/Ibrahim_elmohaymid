#!/usr/bin/env python3
"""tools/web_tweet_media.py against a fake R2 and a fake X (no network, no keys). Usage: python tests/web_tweet_media_check.py

Checks: a big picture gets 640 and 1200 px JPEG copies with its size recorded; a small JPEG is used as it is; a video gets its
still picture's copies and its archived file, plus a light copy from X only when the archived one is heavier than 1.1 Mbit/s;
a light copy X no longer has is skipped (the site plays the archived file); media missing from the archive are left out;
a second run makes nothing again; --dry-run with a local list needs no keys; the originals are never written."""
import io, json, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import web_tweet_media as W   # noqa: E402
import archive_tweet_media as A   # noqa: E402
from PIL import Image   # noqa: E402

bad = 0
def t(name, ok, extra=""):
    global bad
    if not ok: bad += 1
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  {extra}"))

def img(w, h, fmt, mode="RGB"):
    b = io.BytesIO(); Image.new(mode, (w, h), (200, 100, 50, 128) if mode == "RGBA" else (200, 100, 50)).save(b, fmt); return b.getvalue()

P = "archive/x/"
MP4 = b"\x00\x00\x00\x18ftypmp42" + b"v" * 4000

class NotFound(Exception):
    def __init__(self): self.response = {"Error": {"Code": "404"}}

class S3:
    def __init__(self, objs): self.objs, self.puts = objs, []
    def get_object(self, Bucket, Key):
        if Key not in self.objs: raise NotFound()
        return {"Body": io.BytesIO(self.objs[Key]["body"])}
    def head_object(self, Bucket, Key):
        o = self.objs.get(Key)
        if not o: raise NotFound()
        return {"ContentLength": len(o["body"]), "Metadata": dict(o.get("meta") or {})}
    def put_object(self, Bucket, Key, Body, **kw):
        self.puts.append(Key); self.objs[Key] = {"body": Body, "meta": kw.get("Metadata") or {}, "type": kw.get("ContentType")}
    def upload_file(self, path, bucket, key, ExtraArgs=None, **kw):
        self.puts.append(key); self.objs[key] = {"body": Path(path).read_bytes(), "meta": {}, "type": (ExtraArgs or {}).get("ContentType")}

with tempfile.TemporaryDirectory() as d:
    d = Path(d); tw = d / "tweets"; (tw / "collected").mkdir(parents=True)
    X = "https://pbs.twimg.com/"
    tweets = [
        {"id": "100", "media": [{"type": "photo", "url": X + "media/BIG.png"}, {"type": "photo", "url": X + "media/SMALL.jpg"}]},
        {"id": "200", "media": [{"type": "video", "url": X + "ext_tw_video_thumb/7/pu/img/a.jpg", "video": "https://video.twimg.com/ext_tw_video/7/pu/vid/640x360/mid.mp4", "dur": 30}]},
        {"id": "300", "media": [{"type": "video", "url": X + "ext_tw_video_thumb/8/pu/img/b.jpg", "video": "https://video.twimg.com/ext_tw_video/8/pu/vid/320x180/lo.mp4", "dur": 9}]},
        {"id": "400", "media": [{"type": "video", "url": X + "ext_tw_video_thumb/9/pu/img/c.jpg", "video": "https://video.twimg.com/ext_tw_video/9/pu/vid/640x360/gone.mp4", "dur": 5}]},
        {"id": "500", "media": [{"type": "photo", "url": X + "media/NOTCOPIED.jpg"}]},
    ]
    (tw / "collected" / "2020.json").write_text(json.dumps(tweets))
    files = {
        X + "media/BIG.png": {"key": P + "media/100/BIG.png", "kind": "photo"},
        X + "media/SMALL.jpg": {"key": P + "media/100/SMALL.jpg", "kind": "photo"},
        X + "ext_tw_video_thumb/7/pu/img/a.jpg": {"key": P + "media/200/7-thumb.jpg", "kind": "thumb"},
        "https://video.twimg.com/ext_tw_video/7/pu/vid/1280x720/best.mp4": {"key": P + "media/200/7.mp4", "kind": "video", "size": 9000, "bitrate": 2176000,
            "from": "https://video.twimg.com/ext_tw_video/7/pu/vid/1280x720/best.mp4", "secs": 30.0, "other_variants": ["https://video.twimg.com/ext_tw_video/7/pu/vid/640x360/mid.mp4"]},
        X + "ext_tw_video_thumb/8/pu/img/b.jpg": {"key": P + "media/300/8-thumb.jpg", "kind": "thumb"},
        "https://video.twimg.com/ext_tw_video/8/pu/vid/320x180/lo.mp4": {"key": P + "media/300/8.mp4", "kind": "video", "size": 800, "bitrate": 256000,
            "from": "https://video.twimg.com/ext_tw_video/8/pu/vid/320x180/lo.mp4", "secs": 9.0, "other_variants": []},
        X + "ext_tw_video_thumb/9/pu/img/c.jpg": {"key": P + "media/400/9-thumb.jpg", "kind": "thumb"},
        "https://video.twimg.com/ext_tw_video/9/pu/vid/1280x720/best.mp4": {"key": P + "media/400/9.mp4", "kind": "video", "size": 7000, "bitrate": 2176000,
            "from": "https://video.twimg.com/ext_tw_video/9/pu/vid/1280x720/best.mp4", "secs": 5.0, "other_variants": ["https://video.twimg.com/ext_tw_video/9/pu/vid/640x360/gone.mp4"]},
    }
    objs = {P + "manifest.json": {"body": json.dumps({"files": files}).encode()},
            P + "media/100/BIG.png": {"body": img(2000, 1000, "PNG", "RGBA")}, P + "media/100/SMALL.jpg": {"body": img(500, 300, "JPEG")},
            P + "media/200/7-thumb.jpg": {"body": img(1280, 720, "JPEG")}, P + "media/300/8-thumb.jpg": {"body": img(320, 180, "JPEG")},
            P + "media/400/9-thumb.jpg": {"body": img(1280, 720, "JPEG")}}
    s3 = S3(objs); W.TWEETS, W.OUT = tw, tw / "xmedia.json"
    asked = []
    def fetch(url, dst):
        asked.append(url)
        if "gone" in url: raise A.Gone("HTTP 404")
        Path(dst).write_bytes(MP4)
    (d / "m.json").write_text(json.dumps({"files": files}))
    import os; os.environ.setdefault("ARCHIVE_BUCKET", "test-archive")
    import contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf): rc = W.main(["--dry-run", "--manifest", str(d / "m.json")])
    t("--dry-run with a local list needs no keys", rc == 0 and "not in the archive: 1" in buf.getvalue() and "light copies to make: 2" in buf.getvalue(), buf.getvalue())
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        rc = W.main(["--work", str(d / "work")], s3=s3, fetch=fetch)
    m = json.loads(W.OUT.read_text())["m"]
    big = m.get(X + "media/BIG.png", {})
    t("big picture: 640 and 1200 copies, original size kept", big == {"s": "web/100/BIG-640.jpg", "l": "web/100/BIG-1200.jpg", "w": 2000, "h": 1000}, big)
    w640 = Image.open(io.BytesIO(objs[P + "web/100/BIG-640.jpg"]["body"]))
    t("copies are JPEG at their width", w640.format == "JPEG" and w640.size == (640, 320) and objs[P + "web/100/BIG-640.jpg"]["type"] == "image/jpeg")
    sm = m.get(X + "media/SMALL.jpg", {})
    t("small JPEG used as it is", sm == {"s": "media/100/SMALL.jpg", "l": "media/100/SMALL.jpg", "w": 500, "h": 300}, sm)
    v7 = m.get(X + "ext_tw_video_thumb/7/pu/img/a.jpg", {})
    t("heavy video: archived file + light copy from X", v7.get("v") == "media/200/7.mp4" and v7.get("lt") == "web/200/7-light.mp4" and v7.get("lb") == len(MP4)
      and v7.get("d") == 30 and v7.get("vb") == 9000 and v7.get("s") == "web/200/7-thumb-640.jpg" and objs[P + "web/200/7-light.mp4"]["type"] == "video/mp4", v7)
    v8 = m.get(X + "ext_tw_video_thumb/8/pu/img/b.jpg", {})
    t("light video: no copy, plays the archived file", v8.get("v") == "media/300/8.mp4" and "lt" not in v8 and v8.get("s") == "media/300/8-thumb.jpg", v8)
    v9 = m.get(X + "ext_tw_video_thumb/9/pu/img/c.jpg", {})
    t("light copy gone from X: archived file only", v9.get("v") == "media/400/9.mp4" and "lt" not in v9, v9)
    t("not in the archive: left out", X + "media/NOTCOPIED.jpg" not in m)
    t("originals never written", not [k for k in s3.puts if "/media/" in k], s3.puts)
    t("X asked only for the two light copies", sorted(asked) == sorted(["https://video.twimg.com/ext_tw_video/7/pu/vid/640x360/mid.mp4", "https://video.twimg.com/ext_tw_video/9/pu/vid/640x360/gone.mp4"]), asked)
    n0, asked[:] = len(s3.puts), []
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        W.main(["--work", str(d / "work")], s3=s3, fetch=fetch)
    t("second run makes nothing again (only retries the light copy X lacked)", len(s3.puts) == n0 and asked == ["https://video.twimg.com/ext_tw_video/9/pu/vid/640x360/gone.mp4"], (s3.puts[n0:], asked))
    t("same list after the second run", json.loads(W.OUT.read_text())["m"] == m)

print("\nall passed" if not bad else f"\n{bad} FAILED")
sys.exit(1 if bad else 0)
