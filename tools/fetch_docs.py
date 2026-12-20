#!/usr/bin/env python3
r"""Host the PDFs of the Sheikh's books, articles and transcripts in our R2 bucket (the audio's bucket). Run on YOUR machine,
with the same setup as tools/fetch_audio.py (.env: TG_API_ID, TG_API_HASH, R2_*, MEDIA_BASE; docs/audio-hosting.md).

    python tools/import_writings.py              # first: site/data/books.json from data/writings.json
    python tools/fetch_docs.py --dry-run         # which PDFs are still missing
    python tools/fetch_docs.py                   # download them from Telegram, upload, record them in site/data/media.json
    python tools/fetch_docs.py --export ~/Downloads/Telegram\ Desktop/ChatExport_mohaymid   # files from a Telegram Desktop export

For each file in site/data/books.json that is not hosted yet: get the PDF of its Telegram post (unchanged, no conversion), upload it
to R2 as pdf/<sha16>.pdf (cached forever, opened in the browser under the book's title) and record  post -> our URL  in
site/data/media.json, like the audio. The build publishes a book once one of its files is hosted. Resumable (Ctrl+C any time).
"""
import argparse, json, os, shutil, sys, tempfile
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_audio import POST, ROOT, ExportSource, TelegramSource, load_env, load_manifest, r2_client, save, sha256, upload   # noqa: E402

BOOKS = ROOT / "site" / "data" / "books.json"


def todo_list(manifest):
    books = json.loads(BOOKS.read_text(encoding="utf-8"))["books"] if BOOKS.exists() else []
    out = []
    for b in books:
        for f in b["files"]:
            if POST.match(f["url"]) and f["url"] not in manifest:
                out.append({"tg": f["url"], "title": b["title"] + (" - " + f["label"] if f.get("label") else ""), "size": f.get("size", 0)})
    return out


def main(argv=None, source=None, s3=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--export", nargs="*", help="Telegram Desktop export folder(s) to take files from instead of downloading")
    ap.add_argument("--pause", type=float, default=4.0, help="seconds between Telegram requests (default 4)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    load_env()
    manifest = load_manifest()
    todo = todo_list(manifest)
    print(f"{len(todo)} PDF files not hosted yet ({sum(t['size'] for t in todo) / 1e6:.0f} MB)", file=sys.stderr)
    if a.dry_run:
        for t in todo: print(f"  {t['tg']:34} {t['title'][:70]}")
        return 0
    if not todo: return 0
    s3 = s3 or r2_client()
    source = source or (ExportSource(a.export) if a.export else TelegramSource(a.pause))
    bucket, base = os.environ.get("R2_BUCKET", ""), os.environ.get("MEDIA_BASE", "").rstrip("/")
    done, failed = 0, []
    work = Path(tempfile.mkdtemp(prefix="fetch_docs_"))
    try:
        for i, t in enumerate(todo, 1):
            channel, msg_id = POST.match(t["tg"]).groups()
            raw = work / "in.pdf"
            try:
                print(f"  [{i}/{len(todo)}] {t['tg']}  {t['title'][:50]}", file=sys.stderr, flush=True)
                source.fetch(channel, int(msg_id), str(raw))
                with open(raw, "rb") as fh:
                    if fh.read(5) != b"%PDF-": raise ValueError("the post's file is not a PDF")
                sha, size = sha256(raw), raw.stat().st_size
                key = f"pdf/{sha[:16]}.pdf"
                name = "".join(c for c in t["title"] if c not in '\\/:*?"<>|')[:120].strip() + ".pdf"
                upload(s3, str(raw), bucket, key, {"ContentType": "application/pdf", "CacheControl": "public, max-age=31536000, immutable",
                                                   "ContentDisposition": "inline; filename=\"book.pdf\"; filename*=UTF-8''" + quote(name),
                                                   "Metadata": {"source": t["tg"], "sha256": sha}})
                manifest[t["tg"]] = {"url": f"{base}/{key}", "key": key, "sha256": sha, "size": size}
                save(manifest); done += 1
            except Exception as e:
                failed.append((t["tg"], f"{type(e).__name__}: {e}")); print(f"  FAILED {t['tg']}: {e}", file=sys.stderr)
                if type(e).__name__ == "FloodWaitError": print("  Telegram asked to slow down: stopping here (the next run continues)", file=sys.stderr); break
            finally:
                if raw.exists(): raw.unlink()
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print(f"\nhosted {done} PDF files, failed {len(failed)}  -> commit site/data/media.json")
    for u, w in failed: print(f"   {u}  {w}")
    return 1 if failed else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit("\ninterrupted - everything hosted so far is in site/data/media.json; run again to continue")
