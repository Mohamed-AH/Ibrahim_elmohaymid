#!/usr/bin/env python3
"""Offline test of tools/import_tweets.py: a small made-up X archive (no network, nothing written to the repo).

    python tests/tweets_check.py
"""
import json, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import import_tweets as T

ME = "111"
LONG = "الحمد لله رب العالمين، " * 30   # > 280 characters: tweets.js holds the start, note-tweet.js the whole


def tw(i, text, when, **k):
    return {"tweet": {"id_str": str(i), "full_text": text, "created_at": when, **k}}


def main():
    ok = True
    def check(name, cond):
        nonlocal ok
        print(("ok   " if cond else "FAIL ") + name); ok &= bool(cond)

    with tempfile.TemporaryDirectory() as d:
        d = Path(d); (d / "data").mkdir()
        ids = [1700000000000000000 + n * 10_000_000 for n in range(8)]
        when = "Mon Jan 01 10:00:00 +0000 2024"
        tweets = [
            tw(ids[0], "التوحيد أول واجب على العبد وهو معنى لا إله إلا الله، فاحرصوا على تعلمه وتعليمه https://t.co/x", when),
            tw(ids[1], "RT @someone: كلام غيره عن التوحيد والسنة وفضل العلم وأهله", when, retweeted=False),
            tw(ids[2], "جزاك الله خيرا يا أخي على هذا السؤال المفيد وبارك فيك", when, in_reply_to_user_id_str="999", in_reply_to_status_id_str="5"),
            tw(ids[3], "الجزء الأول من سلسلة: فضل طلب العلم الشرعي والصبر عليه في زمن الفتن", when),
            tw(ids[4], "الجزء الثاني: ومن أعظم ما يعين على ذلك صحبة أهل العلم والسنة", "Mon Jan 01 10:05:00 +0000 2024", in_reply_to_user_id_str=ME, in_reply_to_status_id_str=str(ids[3])),
            tw(ids[5], "https://t.co/abc", when),
            tw(ids[6], LONG[:270] + "… https://t.co/more", "Tue Jan 02 08:00:00 +0000 2024"),
            tw(ids[7], "الحوثي وإيران وما يجري في المنطقة من أحداث يحتاج إلى فقه وبصيرة وعلم", when),
        ]
        (d / "data" / "account.js").write_text("window.YTD.account.part0 = " + json.dumps([{"account": {"accountId": ME, "username": T.ACCOUNT}}]), encoding="utf-8")
        (d / "data" / "tweets.js").write_text("window.YTD.tweets.part0 = " + json.dumps(tweets, ensure_ascii=False), encoding="utf-8")
        (d / "data" / "note-tweet.js").write_text("window.YTD.note_tweet.part0 = " + json.dumps([{"noteTweet": {"createdAt": "2024-01-02T08:00:00.000Z", "core": {"text": LONG}}}], ensure_ascii=False), encoding="utf-8")
        T.XDATA = d / "out" / "tweets.jsonl"
        T.read_archive(d)
        got = {e["id"]: e for e in T.archive_tweets()}
        st = {i: T.decide(e, {})[0] for i, e in got.items()}
        s = lambda n: str(ids[n])
        check("own tweet kept, link removed", st[s(0)] == "keep" and "t.co" not in got[s(0)]["text"])
        check("retweet left out", st[s(1)] == "out")
        check("reply to another account left out", st[s(2)] == "out")
        check("own thread joined into its first tweet", s(4) not in got and "الجزء الثاني" in got[s(3)]["text"])
        check("link-only tweet left out", st[s(5)] == "out")
        check("long post takes note-tweet's full text", got[s(6)]["text"].count("الحمد لله") == 30)
        check("current events held", st[s(7)] == "held")
        check("date from the tweet id", got[s(0)]["date"].startswith("2023-"))
        check("override publishes a held tweet", T.decide(got[s(7)], {s(7): {"publish": True}})[0] == "keep")
        check("override hides a kept tweet", T.decide(got[s(0)], {s(0): {"publish": False}})[0] == "out")
        # a Telegram repost of the same tweet merges into the archive's entry
        tg = [{"id": "tg42", "text": got[s(3)]["text"].split("\n")[0], "date": "2024-01-01", "tg": "https://t.me/mohaymid/42", "src": "telegram"}]
        m = T.merge(tg, list(got.values()))
        e3 = next(e for e in m if e["id"] == s(3))
        check("Telegram repost matched to its tweet by text", e3.get("tg") == "https://t.me/mohaymid/42" and e3.get("aka") == "tg42" and not any(e["id"] == "tg42" for e in m))
    print("all passed" if ok else "FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
