#!/usr/bin/env python3
"""Offline checks of the daily Telegram sync (no network, no login): pip install telethon, then
    python tests/tg_sync_check.py
1. Telethon posts become the same JSON as Telegram Desktop's export (text with links, audio, voice, AMR, video, photo, service).
2. Every real post's text in data/telegram/*.jsonl survives the round trip through Telegram's entity offsets.
3. tools/tg_sync.py appends only posts after the last one, records their ids, and refuses a suspiciously large jump.
4. An index post edited since is read again, and its links reach tools/channel_indexes.py.
5. tools/tg_gate.py: what goes live by itself, what waits for the review site, and what each decision does.
6. A real day with a new index (2026-11-20): every old lesson stays as it was until a person accepts.
"""
import json, os, shutil, subprocess, sys, tempfile, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from telethon.tl import types as T  # noqa: E402
import tg_client, tg_gate, tg_sync, tg_report  # noqa: E402

ok = bad = 0
def check(name, cond, info=""):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print("  FAIL:", name, info)

def utf16len(s): return len(s.encode("utf-16-le")) // 2

def entities_from_export(text):
    """Desktop "text" list -> (plain text, Telethon entities) with UTF-16 offsets."""
    if isinstance(text, str): return text, []
    cls = {v: k for k, v in tg_client.ENTITY_TYPES.items()}
    out, ents, pos = [], [], 0
    for p in text:
        s = p if isinstance(p, str) else p["text"]
        if not isinstance(p, str):
            name = cls.get(p["type"])
            if name == "MessageEntityTextUrl": ents.append(T.MessageEntityTextUrl(pos, utf16len(s), p.get("href", "")))
            elif name == "MessageEntityMentionName": ents.append(T.MessageEntityMentionName(pos, utf16len(s), 1))
            elif name == "MessageEntityPre": ents.append(T.MessageEntityPre(pos, utf16len(s), ""))
            elif name == "MessageEntityCustomEmoji": ents.append(T.MessageEntityCustomEmoji(pos, utf16len(s), 1))
            elif name: ents.append(getattr(T, name)(pos, utf16len(s)))
        out.append(s); pos += utf16len(s)
    return "".join(out), ents

D = datetime(2026, 11, 8, 16, 44, 36, tzinfo=timezone.utc)
def doc(size, mime, attrs): return T.Document(id=1, access_hash=1, file_reference=b"", date=D, mime_type=mime, size=size, dc_id=1, attributes=attrs)
def msg(i, text="", ents=None, media=None, **kw): return T.Message(id=i, peer_id=T.PeerChannel(1), date=D, message=text, entities=ents, media=media, **kw)

# 1. message shapes
m = tg_client.to_export(msg(4856, media=T.MessageMediaDocument(document=doc(24143146, "audio/m4a", [
        T.DocumentAttributeAudio(duration=977, voice=False), T.DocumentAttributeFilename("درس_رقم_١٢_الداء_والدواء.m4a")]))),
    "قناة", "1654315540")
check("audio post", m == {"id": 4856, "type": "message", "date": "2026-11-08T19:44:36", "date_unixtime": str(int(D.timestamp())), "from": "قناة",
      "from_id": "channel1654315540", "file": tg_client.NOT_INCLUDED, "file_name": "درس_رقم_١٢_الداء_والدواء.m4a", "file_size": 24143146,
      "media_type": "audio_file", "mime_type": "audio/m4a", "duration_seconds": 977, "text": "", "text_entities": []}, m)
m = tg_client.to_export(msg(5, media=T.MessageMediaDocument(document=doc(9000, "audio/ogg", [T.DocumentAttributeAudio(duration=61, voice=True)]))))
check("voice note", m.get("media_type") == "voice_message" and m.get("duration_seconds") == 61 and "file_name" not in m, m)
m = tg_client.to_export(msg(6, media=T.MessageMediaDocument(document=doc(9000, "audio/amr", [T.DocumentAttributeFilename("a.amr")]))))
check("AMR file: no media_type, like Desktop", "media_type" not in m and m["mime_type"] == "audio/amr" and m["file"], m)
m = tg_client.to_export(msg(7, "السعادة", media=T.MessageMediaDocument(document=doc(9000, "video/mp4", [T.DocumentAttributeVideo(duration=245, w=640, h=360)]))))
check("video post", m.get("media_type") == "video_file" and m.get("duration_seconds") == 245 and m["text"] == "السعادة", m)
m = tg_client.to_export(msg(8, "إعلان", media=T.MessageMediaPhoto(photo=T.Photo(id=1, access_hash=1, file_reference=b"", date=D, sizes=[], dc_id=1))))
check("photo post: no 'file'", m.get("photo") and "file" not in m, m)
m = tg_client.to_export(msg(11, media=T.MessageMediaDocument(document=doc(9, "image/webp", [T.DocumentAttributeSticker(alt="🎙", stickerset=T.InputStickerSetEmpty())]))))
check("sticker is not audio", m.get("media_type") == "sticker", m)
m = tg_client.to_export(msg(12, media=T.MessageMediaDocument(document=doc(9, "audio/ogg", [T.DocumentAttributeAudio(duration=8590, title="شرح كتاب التوحيد")]))))
check("audio title without performer", m.get("title") == "شرح كتاب التوحيد" and m.get("performer") == "<unknown>", m)
m = tg_client.to_export(T.MessageService(id=9, peer_id=T.PeerChannel(1), date=D, action=T.MessageActionPinMessage()))
check("service post", m["type"] == "service", m)
m = tg_client.to_export(msg(10, "x", fwd_from=T.MessageFwdHeader(date=D, from_name="يحي بن أحمد الجابري"), reply_to=T.MessageReplyHeader(reply_to_msg_id=4)),
                        fwd_name="يحي بن أحمد الجابري")
check("forward + reply", m.get("forwarded_from") == "يحي بن أحمد الجابري" and m.get("reply_to_message_id") == 4, m)
t, e = "رابط 🎤 https://top4top.net/a.mp3 نهاية", None
off = utf16len("رابط 🎤 ")
e = [T.MessageEntityBold(0, utf16len(t)), T.MessageEntityUrl(off, utf16len("https://top4top.net/a.mp3"))]
x = tg_client.export_text(t, e)
x = tg_client.to_export(msg(13, "🎤 نص", None)); check("text_entities like Desktop's", x["text_entities"] == [{"type": "plain", "text": "🎤 نص"}], x)
x = tg_client.export_text(t, e)
check("a link inside bold stays a link", {"type": "link", "text": "https://top4top.net/a.mp3"} in x and "".join(p if isinstance(p, str) else p["text"] for p in x) == t, x)

# 2. real posts round-trip
n = 0
for ch in tg_sync.CHANNELS:
    head, msgs = tg_sync.read_jsonl(ch)
    for r in msgs:
        if r.get("type") != "message": continue
        text, ents = entities_from_export(r.get("text", ""))
        got, want = tg_client.export_text(text, ents), r.get("text", "")
        # what the importer reads: the text and each part's type/text/href (Desktop's trailing "" is not always there)
        norm = lambda v: [p if isinstance(p, str) else {k: p[k] for k in ("type", "text", "href") if k in p} for p in (v[:-1] if len(v) > 1 and v[-1] == "" else v)] if isinstance(v, list) else v
        if norm(got) != norm(want): check(f"{ch}/{r['id']} text round trip", False, (r.get("text"), got)); break
        n += 1
check("real posts round-trip", n > 9000, n)

# 3. tg_sync with a fake Telegram
class Fake:
    def __init__(self, posts): self.posts = posts
    def get_entity(self, ch): return T.Channel(id=1, title=ch, photo=T.ChatPhotoEmpty(), date=D, access_hash=1)
    def iter_messages(self, entity, min_id=0, reverse=True, limit=None):
        return [p for p in self.posts.get(entity.title, []) if p.id > min_id][:limit]
    def disconnect(self): pass
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    for ch in tg_sync.CHANNELS:
        (tmp / f"{ch}.jsonl").write_text(json.dumps({"channel": ch, "name": ch}) + "\n" + json.dumps({"id": 100, "type": "message", "date": "x", "date_unixtime": "1", "text": ""}) + "\n", encoding="utf-8")
    tg_sync.DATA = tmp
    fake = Fake({"mohaymid": [msg(99, "old"), msg(101, "new one"), msg(102, "", media=T.MessageMediaDocument(document=doc(5, "audio/m4a", [T.DocumentAttributeAudio(duration=3)])))]})
    tg_sync.client = lambda **kw: fake
    rc = tg_sync.main(["--out", str(tmp / "s.json"), "--pause", "0"])
    added = json.loads((tmp / "s.json").read_text())["added"]
    lines = (tmp / "mohaymid.jsonl").read_text(encoding="utf-8").splitlines()
    check("sync appends only newer posts", rc == 0 and added == {"mohaymid": [101, 102], "alnfjeizpzofcj": [], "Ibrahim_elmohaymid_cours": []} and len(lines) == 4, (rc, added, len(lines)))
    rc = tg_sync.main(["--out", str(tmp / "s.json"), "--pause", "0"])
    check("second run adds nothing", json.loads((tmp / "s.json").read_text())["added"]["mohaymid"] == [], rc)
    fake.posts["alnfjeizpzofcj"] = [msg(200 + i, "x") for i in range(10)]
    try: tg_sync.main(["--max-posts", "5", "--pause", "0"]); check("big jump refused", False)
    except SystemExit as ex: check("big jump refused", "more than 5" in str(ex) and len((tmp / "alnfjeizpzofcj.jsonl").read_text().splitlines()) == 2, ex)

# 4. index posts are read again; their links reach tools/channel_indexes.py
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    links = lambda n: ("🟡 فهرس دروس عمدة الأحكام\n" + "\n".join(f"المجلس {i}" for i in range(1, n + 1)))  # noqa: E731
    def index_msg(n, edited):
        t = links(n); ents = [T.MessageEntityTextUrl(utf16len(t[:t.index(f"المجلس {i}")]), utf16len(f"المجلس {i}"), f"https://t.me/alnfjeizpzofcj/{500 + i}") for i in range(1, n + 1)]
        return msg(50, t, ents, edit_date=edited)
    d1, d2 = D.replace(hour=17), D.replace(hour=20)
    for ch in tg_sync.CHANNELS:
        first = [json.dumps({"channel": ch, "name": ch})]
        if ch == "mohaymid": first += [json.dumps(tg_client.to_export(index_msg(4, d1)), ensure_ascii=False), json.dumps({"id": 60, "type": "message", "date": "x", "date_unixtime": "1", "text": "نص"})]
        (tmp / f"{ch}.jsonl").write_text("\n".join(first) + "\n", encoding="utf-8")
    tg_sync.DATA = tmp
    fake = Fake({}); tg_sync.client = lambda **kw: fake
    run = lambda m: (setattr(fake, "get_messages", lambda e, ids: [m for i in ids]), tg_sync.main(["--out", str(tmp / "s.json"), "--pause", "0"]), json.loads((tmp / "s.json").read_text()))[2]  # noqa: E731
    check("an index not edited since is left alone", run(index_msg(4, d1))["indexes"] == {})
    check("a deleted index stays as it was", run(None)["indexes"] == {} and len((tmp / "mohaymid.jsonl").read_text().splitlines()) == 3)
    check("an edited index is taken over", run(index_msg(6, d2))["indexes"] == {"mohaymid": [50]})
    os.environ["TELEGRAM_EXPORTS"] = str(tmp)
    import channel_indexes
    ix = channel_indexes.read_indexes(["mohaymid"]); del os.environ["TELEGRAM_EXPORTS"]
    check("channel_indexes reads its links and numbers", len(ix) == 1 and ix[0]["series"] == "umdah" and [e[3] for e in ix[0]["entries"]] == [1, 2, 3, 4, 5, 6] and ix[0]["entries"][5][2].endswith("/506"), ix)
    rows = (tmp / "mohaymid.jsonl").read_text(encoding="utf-8").splitlines()
    check("the other posts keep their place", [json.loads(r).get("id") for r in rows] == [None, 50, 60])
n_ix = sum(1 for ch in tg_sync.CHANNELS for m in [json.loads(x) for x in (ROOT / "data" / "telegram" / f"{ch}.jsonl").read_text(encoding="utf-8").splitlines()[1:]] if tg_sync.is_index(m))
check("the real index posts are found, and few enough to read again", 15 <= n_ix <= 60, n_ix)

# 5. the gate
def L0(i, title="عنوان", series="s1", **kw): return {"id": i, "title": title, "series": series, "tg": "https://t.me/mohaymid/" + i[1:], **kw}
def lib(*ls): return {"series": [{"id": s, "title": s, "sec": "x"} for s in dict.fromkeys(l["series"] for l in ls)], "lessons": list(ls), "books": []}
def raw(l, flags=(), posts=None): return {**l, "flags": list(flags), "posts": posts or [l["tg"]]}
def G(before, after, ov=None, queue=(), added=(), mode="auto", lessons=None, **kw):
    return tg_gate.gate(before, after, lessons if lessons is not None else [raw(l) for l in after["lessons"]], ov or {}, {}, None if queue is None else list(queue), added, mode, **kw)
ids = lambda l: [x["id"] for x in l["lessons"]]  # noqa: E731
A, B, C = L0("m1"), L0("m2"), L0("m3")
o, it = G(lib(A), lib(A, B)); check("ordinary new lesson goes live", ids(o) == ["m1", "m2"] and not it, it)
o, it = G(lib(A), lib(A, B), mode="review"); check("mode review: it waits", ids(o) == ["m1"] and it[0]["why"] == "all", it)
o, it2 = G(lib(A), lib(A, B, C), queue=it); check("a waiting lesson stays though the mode is auto again; the next one goes live", ids(o) == ["m1", "m3"] and [x["id"] for x in it2] == ["m2"], it2)
o, it = G(lib(A), lib(A, B), queue=None); check("the first run waits", ids(o) == ["m1"] and it[0]["why"] == "first")
o, it = G(lib(A), lib(A, B, C), max_new=1); check("many at once wait", ids(o) == ["m1"] and [x["why"] for x in it] == ["many", "many"])
o, it = G(lib(A), lib(A, B, C), {"m2": {"publish": True}}, queue=it, max_new=1); check("approving one leaves the other waiting", ids(o) == ["m1", "m2"] and [x["id"] for x in it] == ["m3"], it)
A2 = {**A, "title": "عنوان آخر", "series": "s2"}
o, it = G(lib(A), lib(A2)); check("a changed old lesson stays as it was, with its series", o["lessons"] == [A] and [s["id"] for s in o["series"]] == ["s1"] and it[0]["now"]["title"] == "عنوان آخر", (o, it))
k = it[0]["key"]
o, it = G(lib(A), lib(A2), {"m1": {"change": {k: "ok"}}}); check("change accepted", o["lessons"] == [A2] and not it)
o, it = G(lib(A), lib(A2), {"m1": {"change": {k: "no"}}}); check("change refused: not asked again", o["lessons"] == [A] and not it)
o, it = G(lib(A), lib({**A2, "title": "ثالث"}), {"m1": {"change": {k: "ok"}}}); check("accepting one change does not accept a later one", o["lessons"] == [A] and len(it) == 1)
o, it = G(lib(A), lib({**A, "n": 5, "hd": "1448-1-1"})); check("a number or date filled in is taken", o["lessons"][0]["n"] == 5 and not it)
o, it = G(lib({**A, "n": 4}), lib({**A, "n": 5})); check("a number changed waits", o["lessons"][0]["n"] == 4 and len(it) == 1)
rp = [raw(B, posts=[B["tg"], A["tg"]])]
o, it = G(lib(A), lib(B), lessons=rp); check("a lesson folded into a new copy: one question, the old page stays", ids(o) == ["m1"] and len(it) == 1 and it[0]["to"] == "m2" and "to_live" not in it[0], it)
o, it = G(lib(A), lib(B), {"m1": {"publish": False, "same_as": "m2"}, "m2": {"publish": True}}, lessons=rp); check("... replaced", ids(o) == ["m2"] and not it, it)
o, it = G(lib(A), lib(), {"m1": {"change": {"gone": "no"}}, "m2": {"publish": False}}, lessons=[]); check("... kept", ids(o) == ["m1"] and not it, it)
u = [raw(A), raw(L0("m7", ""), ["no title"]), raw(L0("m8", "س"), ["mentions الفوزان"]), raw(L0("m9", ""), ["no title", "short"]), raw(L0("m6", ""), ["no title"])]
o, it = G(lib(A), lib(A), lessons=u, added=[f"https://t.me/mohaymid/{i}" for i in (7, 8, 9)]); check("this run's untitled and other-speaker recordings wait; short notes and old ones do not", [(x["id"], x["why"]) for x in it] == [("m7", "untitled"), ("m8", "speaker")] and it[1]["who"] == "الفوزان", it)
o, it = G(lib(A), lib(A), lessons=u, queue=it); check("they stay on the next run", len(it) == 2)
s = tg_report.summary(lib(A), lib(A, B, C), {B["tg"]: {}}, {"added": {"mohaymid": [2, 3]}}, it)
check("summary", "1 lessons live, 1 waiting for audio, 2 waiting for you" in s and "mohaymid.com/lesson/m2/" in s and "1 no title" in s, s)

# 6. real data: importing what the repo has again changes nothing, and a new index day (2026-11-20, 29 old lessons) waits
def replay(day):
    with tempfile.TemporaryDirectory() as tmp:
        for d in ("data/telegram", "site/data"): Path(tmp, d).mkdir(parents=True)
        shutil.copytree(ROOT / "tools", Path(tmp, "tools"))
        for f in ("data/telegram_overrides.json", "data/title_spelling.json", "data/video_audio.json", "site/data/media.json", "site/data/library.json", "site/catalogue.json"): shutil.copy(ROOT / f, Path(tmp, f))
        for ch in tg_sync.CHANNELS:
            rows = (ROOT / "data" / "telegram" / f"{ch}.jsonl").read_text(encoding="utf-8").splitlines()
            Path(tmp, "data/telegram", f"{ch}.jsonl").write_text("\n".join(r for r in rows if "channel" in json.loads(r) or json.loads(r)["date"][:10] <= day) + "\n", encoding="utf-8")
        env = {k: v for k, v in os.environ.items() if k != "TELEGRAM_EXPORTS"}
        for f in ("telegram_lessons.py", "import_telegram.py"): subprocess.run([sys.executable, f"tools/{f}"], cwd=tmp, env=env, check=True, capture_output=True)
        return json.loads(Path(tmp, "site/data/library.json").read_text(encoding="utf-8")), json.loads(Path(tmp, "data/telegram/lessons.json").read_text(encoding="utf-8"))
before, _ = replay("2026-11-19"); after, les = replay("2026-11-20")
o, it = tg_gate.gate(before, after, les, tg_gate.load(tg_gate.OVERRIDES), {}, [], [])
check("the index of 20 November: every old lesson stays until accepted", o["lessons"] == before["lessons"] and len(it) == 29 and {x["why"] for x in it} == {"changed"}, len(it))

# the audio step stops in time and keeps what it hosted
import fetch_audio as FA  # noqa: E402
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp); FA_old = (FA.LIBRARY, FA.load_manifest, FA.save, FA.convert, FA.upload, FA.shutil.which)
    (tmp / "lib.json").write_text(json.dumps({"lessons": [{"id": f"m{i}", "title": "t", "kind": "audio", "src": "", "tg": f"https://t.me/mohaymid/{990000 + i}", "date": "2026-12-01"} for i in range(3)]}))
    saved = {}; FA.LIBRARY = tmp / "lib.json"; FA.load_manifest = dict; FA.save = saved.update; FA.shutil.which = lambda x: x
    FA.convert = lambda s, d: (Path(d).write_bytes(b"x"), (60, 48))[1]; FA.upload = lambda *x: None
    class Slow:
        def fetch(self, ch, i, p): Path(p).write_bytes(b"raw"); time.sleep(.05); return 3
    rc = FA.main(["--max-minutes", "0.0005"], source=Slow(), s3=object())
    check("the audio step stops on time, one lesson hosted and saved", rc == 0 and len(saved) == 1, (rc, len(saved)))
    FA.LIBRARY, FA.load_manifest, FA.save, FA.convert, FA.upload, FA.shutil.which = FA_old

# video posts (owner 2026-12-04): a long video is a lesson, a clip or a copy of an audio is not
import telegram_lessons as TL  # noqa: E402
check("long video is a lesson", TL.is_media({"media_type": "video_file", "duration_seconds": 1182, "file_size": 311225058}))
check("short clip is not", not TL.is_media({"media_type": "video_file", "duration_seconds": 245, "file_size": 9e6}))
check("broken 1 KB video is not", not TL.is_media({"media_type": "video_file", "duration_seconds": 4875, "file_size": 1024}))
L = lambda i, kind, mins, title="", d="2026-11-13": {"id": i, "kind": kind, "duration_min": mins, "title": title, "title_source": "",  # noqa: E731
                                                      "date": d, "posts": [i], "flags": []}
got = TL.merge_video_copies([L("mohaymid-1", "audio_file", 19.70, "مسند الإمام أحمد"), L("mohaymid-2", "video_file", 19.75), L("alnfjeizpzofcj-3", "video_file", 30.0),
                             L("mohaymid-4", "video_file", 30.05), L("mohaymid-5", "video_file", 19.72, "الأرجوزة الميئية", "2026-11-14")])
check("video copies merge, other subjects stay", sorted(l["id"] for l in got) == ["mohaymid-1", "mohaymid-4", "mohaymid-5"]
      and got[0]["posts"] == ["mohaymid-1", "mohaymid-2"], [(l["id"], l["posts"]) for l in got])

print(f"{ok} passed, {bad} failed")
sys.exit(1 if bad else 0)
