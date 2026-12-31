#!/usr/bin/env python3
"""ingest.py + build_catalogue.py against a fake YouTube Data API (no network, no key).   Usage: python tests/youtube_check.py

Checks: the channel is found by its id; titles lose the speaker, emoji and bullets; a book taught in parts becomes a numbered
series; an unnamed khutbah is kept (his own channel); another scholar's video (a known name, «لفضيلة الشيخ» someone else, a
«ثناء» clip), a 45-second promo and a stream still live are left out; a stream titled only with the channel's name takes the
title, series and number of the same session's Telegram recording (its length from media.json), or is held back and reported
when there is none; a titled upload of the same length and day as an audio lesson is linked to it."""
import json, os, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
CID, UPLOADS = "UCfrMyVMyuIGMiGBzs98rYRw", "UUfrMyVMyuIGMiGBzs98rYRw"
BY = " || للشيخ الفاضل إبراهيم بن صالح المحيميد حفظه الله"


def V(vid, title, desc="", dur="PT45M10S", at="2022-10-01T18:00:00Z", live=None):
    v = {"id": vid, "snippet": {"title": title, "description": desc, "publishedAt": at, "thumbnails": {}}, "contentDetails": {"duration": dur}}
    if live: v["liveStreamingDetails"] = {"actualStartTime": live}
    return v


VIDEOS = [
    V("aaaaaaaaaa1", "🔹سلسلة شرح كتاب التوحيد || من( صحيح البخاري) للشيخ الدكتور إبراهيم بن صالح المحيميد - الدرس السابع"),
    V("aaaaaaaaab1", "🔹سلسلة شرح كتاب التوحيد || من( صحيح البخاري) للشيخ الدكتور إبراهيم بن صالح المحيميد - الدرس السادس"),
    V("aaaaaaaaaa2", "• ( خطورة الشائعات ) | درس قيم / للشيخ الفاضل إبراهيم بن صالح المحيميد حفظه الله", dur="PT13M26S"),
    V("aaaaaaaaaa3", "شرح الأصول الثلاثة للشيخ عبيد الجابري رحمه الله"),
    V("aaaaaaaaaa4", "خطبة الجمعة بعنوان - الاستقامة"),
    V("aaaaaaaaaa6", "كلمة بعنوان: أنواع الكفر || لفضيلة الشيخ: حسين بن عبدالله العبدلي حفظه الله"),
    V("aaaaaaaaaa7", "ثناء الشيخ العلاّمة صالح السحيمي على الشيخ الدكتور إبراهيم المحيميد و على كتابه ( القصة الكاملة)", dur="PT1M43S"),
    V("aaaaaaaaaa8", "حضور كبير جدًا لدورة الشيخ إبراهيم بن صالح المحيميد في الجامع السعودي", dur="PT45S"),
    V("aaaaaaaaaa5", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="P0D", at="2026-12-17T05:00:00Z"),
    # weekly streams: Friday evening in Jeddah (17:00 UTC = 20:00 Riyadh), published the next morning
    V("ssssssssss1", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT1H5M", at="2026-11-14T04:31:40Z", live="2026-11-13T17:00:00Z"),
    V("ssssssssss2", 'بدأت قناة "القناة الرسمية للشيخ إبراهيم المحيميد" بثًا مباشرًا', dur="PT58M", at="2026-12-12T06:56:46Z", live="2026-12-11T17:00:00Z"),
    V("ssssssssss3", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT50M", at="2026-10-10T05:02:15Z", live="2026-10-09T16:50:00Z"),
    # no recording: the official channel's own posts name the session (or not)
    V("nnnnnnnnnn1", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT1H6M", at="2026-05-02T04:00:00Z", live="2026-05-01T15:34:00Z"),
    V("nnnnnnnnnn2", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT1H1M", at="2026-05-09T04:00:00Z", live="2026-05-08T15:34:00Z"),
    V("nnnnnnnnnn3", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT4M", at="2026-05-01T17:00:00Z", live="2026-05-01T15:30:00Z"),
    V("nnnnnnnnnn4", "القناة الرسمية للشيخ إبراهيم المحيميد", dur="PT1H1M", at="2026-05-16T04:00:00Z", live="2026-05-15T15:34:00Z"),
    # the description names the book: another lesson of that day and length is not its recording
    V("dddddddddd1", "القناة الرسمية للشيخ إبراهيم المحيميد", "مختصر صحيح البخاري\nالشيخ الدكتور/إبراهيم المحيميد", dur="PT1H1M", at="2026-06-13T04:00:00Z", live="2026-06-12T15:34:00Z"),
    V("dddddddddd2", "القناة الرسمية للشيخ إبراهيم المحيميد", "مختصر صحيح البخاري", dur="PT1H1M", at="2026-06-20T04:00:00Z", live="2026-06-19T15:34:00Z"),
    V("tttttttttt1", "• محاضرة بعنوان فوائد من قصة الهدهد" + BY + " ورعاه - جزء 01", dur="PT33M43S", at="2026-11-19T10:00:00Z"),
]
LIBRARY = {"series": [{"id": "bukhari", "title": "مختصر صحيح البخاري", "sec": "hadith"}, {"id": "lectures", "title": "محاضرات", "sec": "lectures"}],
           "lessons": [
    {"id": "c-120", "title": "المجلس العشرون بعد المائة من التعليق على مختصر صحيح البخاري", "series": "bukhari", "kind": "audio", "n": 120,
     "tg": "https://t.me/c/120", "date": "2026-11-13", "duration": 3600},
    {"id": "c-121", "title": "فائدة قصيرة", "series": "lectures", "kind": "audio", "tg": "https://t.me/c/121", "date": "2026-11-13", "duration": 600},
    {"id": "c-130", "title": "مجلس التعليق على: أحاديث مختصر صحيح البخاري", "series": "bukhari", "kind": "audio",
     "tg": "https://t.me/c/130", "date": "2026-10-10", "duration": 0},      # its length is known only from media.json
    {"id": "c-150", "title": "المجلس الخامس من تفسير سورة الفاتحة", "series": "tafsir", "kind": "audio", "tg": "https://t.me/c/150", "date": "2026-06-12", "duration": 3650},
    {"id": "c-151", "title": "المجلس السادس من تفسير سورة الفاتحة", "series": "tafsir", "kind": "audio", "tg": "https://t.me/c/151", "date": "2026-06-19", "duration": 3650},
    {"id": "c-152", "title": "مجلس التعليق على: أحاديث مختصر صحيح البخاري", "series": "bukhari", "kind": "audio", "tg": "https://t.me/c/152", "date": "2026-06-20", "duration": 3300},
    {"id": "c-140", "title": "فوائد من قصة الهدهد ١", "series": "lectures", "kind": "audio", "tg": "https://t.me/c/140", "date": "2026-11-19", "duration": 2010},
]}
MEDIA = {"https://t.me/c/130": {"url": "https://media.example/a.m4a", "duration": 2900}}
def P(iso, text):
    from datetime import datetime, timezone
    return {"type": "message", "date_unixtime": str(int(datetime.fromisoformat(iso + "+00:00").timestamp())), "text": text}


POSTS = [P("2026-05-01T15:36:00", "🔊 يُـبَّـث الآن - مجلس من مجالس التعليق على: 📜 أحاديث مختصر صحيح البخاري"),
         P("2026-05-07T12:00:00", ["درس شيخنا (مختصر صحيح البخاري) ", {"type": "link", "text": "https://www.youtube.com/live/nnnnnnnnnn2?si=x"}]),
         P("2026-05-15T15:36:00", "يبث الآن محاضرة بعنوان: فضل العلم"),
         P("2026-05-21T12:00:00", "(مختصر صحيح البخاري) https://www.youtube.com/live/nnnnnnnnnn4")]   # an old link repeated
asked = []


class API(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; ep = u.path.rsplit("/", 1)[-1]
        asked.append((ep, q))
        if ep == "channels":
            body = {"items": [{"id": CID, "snippet": {"title": "قناة الشيخ"}, "contentDetails": {"relatedPlaylists": {"uploads": UPLOADS}}}]} if q.get("id") == CID else {"items": []}
        elif ep == "playlistItems":
            body = {"items": [{"contentDetails": {"videoId": v["id"]}} for v in VIDEOS]}
        elif ep == "videos":
            ids = q["id"].split(","); body = {"items": [v for v in VIDEOS if v["id"] in ids]}
        else:
            self.send_response(404); self.end_headers(); return
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(data)


def main():
    srv = HTTPServer(("127.0.0.1", 0), API); threading.Thread(target=srv.serve_forever, daemon=True).start()
    tmp = Path(tempfile.mkdtemp())
    env = {**os.environ, "YOUTUBE_API_KEY": "test", "YOUTUBE_API_BASE": f"http://127.0.0.1:{srv.server_port}", "VIDEOS_DB": str(tmp / "v.db"),
           "PLAYLISTS_JSON": str(tmp / "pl.json"), "CATALOGUE_OUT": str(tmp / "catalogue.json"), "YOUTUBE_CHANNEL_HANDLE": "",
           "LIBRARY_JSON": str(tmp / "library.json"), "MEDIA_JSON": str(tmp / "media.json"), "CHANNEL_POSTS": str(tmp / "posts.jsonl"),
           "CATALOGUE_REPORT": str(tmp / "report.json")}
    (tmp / "library.json").write_text(json.dumps(LIBRARY, ensure_ascii=False), encoding="utf-8")
    (tmp / "posts.jsonl").write_text("\n".join(json.dumps(p, ensure_ascii=False) for p in POSTS), encoding="utf-8")
    (tmp / "media.json").write_text(json.dumps(MEDIA), encoding="utf-8")
    for cmd in (["ingest.py"], ["build_catalogue.py"]):
        r = subprocess.run([sys.executable, *cmd], cwd=ROOT, env=env, capture_output=True, text=True)
        if r.returncode: print(r.stdout, r.stderr); return 1
    cat = json.loads((tmp / "catalogue.json").read_text(encoding="utf-8"))
    L = {l["id"]: l for l in cat["lessons"]}
    ok = bad = 0
    def t(name, cond, info=""):
        nonlocal ok, bad
        if cond: ok += 1
        else: bad += 1; print("  FAIL:", name, info)
    S = {x["id"]: x for x in cat["series"]}
    rep = json.loads((tmp / "report.json").read_text(encoding="utf-8"))
    t("channel looked up by id", any(ep == "channels" and q.get("id") == CID for ep, q in asked), asked[:1])
    t("live stream start asked for", any(ep == "videos" and "liveStreamingDetails" in q.get("part", "") for ep, q in asked))
    a1, b1 = L.get("aaaaaaaaaa1", {}), L.get("aaaaaaaaab1", {})
    t("title without speaker and emoji", a1.get("title") == "سلسلة شرح كتاب التوحيد - من( صحيح البخاري) - الدرس السابع", a1)
    t("a book in parts: one numbered series", a1.get("series") and a1["series"] == b1.get("series") and a1.get("n") == 7 and b1.get("n") == 6
      and S.get(a1["series"], {}).get("title") == "شرح كتاب التوحيد - من( صحيح البخاري)", (a1, b1))
    t("clip title unwrapped, filler dropped", L.get("aaaaaaaaaa2", {}).get("title") == "خطورة الشائعات", L.get("aaaaaaaaaa2"))
    t("unnamed khutbah kept (his own channel)", L.get("aaaaaaaaaa4", {}).get("series") == "v-khutab", L.get("aaaaaaaaaa4"))
    t("another scholar left out", "aaaaaaaaaa3" not in L and "aaaaaaaaaa6" not in L)
    t("praise clip by another scholar left out", "aaaaaaaaaa7" not in L)
    t("45-second promo left out", "aaaaaaaaaa8" not in L)
    t("stream still live left out", "aaaaaaaaaa5" not in L)
    s1 = L.get("ssssssssss1", {})
    t("untitled stream takes its recording's title, series and number", s1.get("title") == LIBRARY["lessons"][0]["title"] and s1.get("series") == "v-bukhari"
      and s1.get("n") == 120 and s1.get("audio") == "c-120", s1)
    t("stream dated by its start in Riyadh, not its publishing", s1.get("date") == "2026-11-13", s1)
    s3 = L.get("ssssssssss3", {})
    t("recording's length from media.json", s3.get("audio") == "c-130", s3)
    t("untitled stream with no recording: held and reported", "ssssssssss2" not in L and any(r.get("kind") == "held" and r["id"] == "ssssssssss2" for r in rep), rep)
    for v, how in (("nnnnnnnnnn1", "a «now live» post"), ("nnnnnnnnnn2", "a post linking it")):
        n = L.get(v, {})
        t("stream with no recording named by " + how, n.get("title") == "التعليق على مختصر صحيح البخاري" and n.get("series") == "v-bukhari" and "audio" not in n, n)
    d1, d2 = L.get("dddddddddd1", {}), L.get("dddddddddd2", {})
    t("described stream: not another lesson's title", d1.get("title") == "التعليق على مختصر صحيح البخاري" and d1.get("series") == "v-bukhari" and "audio" not in d1, d1)
    t("described stream: the recording of its book, though another is closer in length", d2.get("audio") == "c-152", d2)
    t("a broken-off stream stays out", "nnnnnnnnnn3" not in L)
    t("another talk, or an old link repeated later, names nothing", "nnnnnnnnnn4" not in L, L.get("nnnnnnnnnn4"))
    t("titled upload linked to the same session's audio", L.get("tttttttttt1", {}).get("audio") == "c-140", L.get("tttttttttt1"))
    t("lecture title as on the audio side", L.get("tttttttttt1", {}).get("title") == "محاضرة: فوائد من قصة الهدهد - الجزء 1", L.get("tttttttttt1"))
    t("an audio lesson is linked once only", len([l for l in cat["lessons"] if l.get("audio")]) == len({l["audio"] for l in cat["lessons"] if l.get("audio")}))
    t("series are in the video section", all(x["sec"] == "duroos" for x in cat["series"]), cat["series"])
    t("channel link is this channel", cat.get("channel", "").endswith(CID), cat.get("channel"))
    srv.shutdown()
    print(f"{ok} passed, {bad} failed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
