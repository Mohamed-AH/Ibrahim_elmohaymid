#!/usr/bin/env python3
"""Add the channels' new posts to data/telegram/<channel>.jsonl (what tools/telegram_lessons.py reads). Daily job step 1.

    python tools/tg_sync.py                 # read new posts of the Sheikh's three channels, append them
    python tools/tg_sync.py --dry-run       # only print what is new

Read-only on Telegram: one history request per 100 posts, a pause between channels, and a FloodWait longer than
--flood-max seconds stops the run (exit 3) instead of waiting. Posts are appended once and never rewritten, so a lesson's
date, title and id never change after it is imported. The one exception is the channels' index posts («فهرس …»): the team
keeps editing them as lessons are added, and they decide a lesson's series and number, so each run reads them again and takes
over a newer text. Writes the ids it added to --out (JSON) for the gate (tools/tg_gate.py) and the daily report.
"""
import argparse, json, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tg_client import ROOT, CHANNEL_IDS, load_env, client, to_export  # noqa: E402

DATA = ROOT / "data" / "telegram"
CHANNELS = ["mohaymid", "alnfjeizpzofcj", "Ibrahim_elmohaymid_cours"]
POST_LINK = re.compile(r"t\.me/(?:c/)?\w+/\d+")


def read_jsonl(ch):
    f = DATA / f"{ch}.jsonl"
    if not f.exists(): sys.exit(f"{f} is missing")
    with open(f, encoding="utf-8") as fh:
        rows = [json.loads(ln) for ln in fh if ln.strip()]
    return rows[0], rows[1:]


def append(ch, msgs):
    with open(DATA / f"{ch}.jsonl", "a", encoding="utf-8") as fh:
        for m in msgs: fh.write(json.dumps(m, ensure_ascii=False, separators=(",", ":")) + "\n")


def is_index(m):
    """An index post: «فهرس» near its start and links to posts (what tools/channel_indexes.py reads)."""
    t = m.get("text") or ""
    parts = [t] if isinstance(t, str) else t
    text = "".join(p if isinstance(p, str) else p.get("text", "") for p in parts)
    return "فهرس" in text[:250] and any(POST_LINK.search(p if isinstance(p, str) else p.get("href") or p.get("text", "")) for p in parts)


def refresh_indexes(c, ch, entity, msgs, dry_run=False):
    """Read the stored index posts again; one edited since is replaced in the file (text only). -> the ids that changed"""
    old = {m["id"]: m for m in msgs if is_index(m)}
    ids, changed = sorted(old), {}
    for i in range(0, len(ids), 100):
        for msg in c.get_messages(entity, ids=ids[i:i + 100]) or []:
            if msg is None or not getattr(msg, "edit_date", None): continue            # deleted, or never edited
            m, x = old[msg.id], to_export(msg)
            if int(x["edited_unixtime"]) <= int(m.get("edited_unixtime") or 0): continue
            new = {**m, **{k: x[k] for k in ("edited", "edited_unixtime", "text", "text_entities")}}
            if new["text"] != m.get("text"): changed[msg.id] = new
    if changed and not dry_run:
        f = DATA / f"{ch}.jsonl"
        lines = f.read_text(encoding="utf-8").splitlines()
        for i, ln in enumerate(lines[1:], 1):
            if ln.strip() and (k := json.loads(ln)["id"]) in changed: lines[i] = json.dumps(changed[k], ensure_ascii=False, separators=(",", ":"))
        f.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return sorted(changed)


def forward_name(c, msg, cache):
    """The name Telegram Desktop shows for a forwarded post's origin (the importer flags posts not from the Sheikh's channels)."""
    f = msg.fwd_from
    if f.from_name: return f.from_name
    peer = f.from_id
    if peer is None: return None
    key = repr(peer)
    if key not in cache:
        try:
            e = c.get_entity(peer)
            cache[key] = getattr(e, "title", None) or " ".join(filter(None, [getattr(e, "first_name", ""), getattr(e, "last_name", "")])) or None
        except Exception:
            cache[key] = None           # private origin: no name, like Desktop's null
    return cache[key]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--max-posts", type=int, default=3000, help="per channel and run (a bigger jump means something is wrong)")
    ap.add_argument("--flood-max", type=int, default=120, help="sit out a Telegram FloodWait up to this many seconds, else stop")
    ap.add_argument("--pause", type=float, default=3.0, help="seconds between channels")
    ap.add_argument("--out", help="write {channel: [new post ids]} here")
    a = ap.parse_args(argv)
    load_env()
    from telethon.errors import FloodWaitError
    c = client(flood_max=a.flood_max, interactive=False)
    added, indexes, cache = {}, {}, {}
    try:
        for i, ch in enumerate(CHANNELS):
            if i: time.sleep(a.pause)
            head, msgs = read_jsonl(ch)
            last = max((m["id"] for m in msgs), default=0)
            entity = c.get_entity(ch)
            new = []
            for msg in c.iter_messages(entity, min_id=last, reverse=True, limit=a.max_posts + 1):
                new.append(to_export(msg, head.get("name") or entity.title, CHANNEL_IDS.get(ch, entity.id),
                                     forward_name(c, msg, cache) if msg.fwd_from else None))
            if len(new) > a.max_posts:
                sys.exit(f"{ch}: more than {a.max_posts} new posts since {last}; not adding them (raise --max-posts if this is real)")
            new = [m for m in new if m["id"] > last]
            added[ch] = [m["id"] for m in new]
            print(f"{ch}: {len(new)} new posts after {last}", file=sys.stderr)
            if new and not a.dry_run: append(ch, new)
            edited = refresh_indexes(c, ch, entity, msgs, a.dry_run)
            if edited: indexes[ch] = edited; print(f"{ch}: index posts edited: {edited}", file=sys.stderr)
    except FloodWaitError as e:
        print(f"Telegram asked to wait {e.seconds} s: stopping (nothing is lost; the next run continues)", file=sys.stderr)
        if a.out: Path(a.out).write_text(json.dumps({"added": added, "indexes": indexes, "stopped": f"flood wait {e.seconds} s"}), encoding="utf-8")
        return 3
    finally:
        c.disconnect()
    if a.out: Path(a.out).write_text(json.dumps({"added": added, "indexes": indexes}), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
