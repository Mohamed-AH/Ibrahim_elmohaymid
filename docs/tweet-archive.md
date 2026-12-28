# Backing up the Sheikh's X media to R2

If the X account (`njde8`) ever closes, the pictures and videos in his posts stop loading everywhere. `tools/archive_tweet_media.py`
copies all of them, at the best quality X keeps, into our R2 bucket, together with the exported post files. Reposts are left
out (other people's media); his replies are kept. This is the master copy; it is separate from what the site shows
(`tools/fetch_tweet_media.py` copies smaller versions of the posts he approves, under `tweets/`).

About 16.7 GB: 1,204 videos (27.4 hours, highest-bitrate MP4, sound inside), 621 pictures and 1,204 video thumbnails at their
original size, his profile picture and banner, and the post files. R2 storage is about $0.015 per GB a month, so about $0.25.

## Run it (Git Bash, on your computer)

You need the same `.env` as for the audio (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`;
docs/audio-hosting.md) and the exported post files: put `merged_all.json` (and, if you have them, `own_posts.json` and the `raw/`
folder) in one folder, for example `~/x-export`.

```
cd ~/path/to/ibrahim_elmohaymid
python -m pip install boto3 truststore
python tools/archive_tweet_media.py ~/x-export --dry-run
python tools/archive_tweet_media.py ~/x-export
```

Stop it any time with Ctrl+C (or let the computer sleep) and run the same command again: what is in R2 is never downloaded again,
and a video that stopped half-way carries on from where it was. If the connection drops for long, it stops by itself after five
files in a row fail; run it again later. For batches, add `--max-gb 3`. To copy only some kinds: `--only video` (or `photo`,
`thumb`, `profile`).

When it has finished, check everything is in R2:

```
python tools/archive_tweet_media.py ~/x-export --verify
```

It lists anything missing. Files X no longer has at any size are listed at the end of each run and in `~/x-archive/failed.txt`.

## What ends up in the bucket

Under `archive/x/` (change with `ARCHIVE_PREFIX` in `.env`):

| Key | What |
|---|---|
| `posts/merged_all.json`, … | the post files, unchanged (text, dates, links) |
| `media/<post id>/<media id>.mp4` | a video, highest bitrate |
| `media/<post id>/<media id>-thumb.jpg` | its thumbnail, original size |
| `media/<post id>/<name>.jpg` | a picture, original size |
| `profile/…` | profile picture (full size) and banner |
| `manifest.json` | each X link → R2 key, size, sha256, the posts it is in; for videos the bitrate and the other variants' links |

A file in several posts is stored once, under the first post, and listed under all of them. The local copy of the list and any
half-downloaded files are in `~/x-archive` (`--work` to change).

**Who can open these files:** the bucket `almuhaymid-media` is public through its domain, so anyone who knows or guesses a file's
address can open it, though nothing on the site links to `archive/`. To keep the archive fully private, create a second bucket
with no public access, give the R2 token access to it, and add `ARCHIVE_BUCKET=<its name>` to `.env` before the first run.

## If X closes later

`manifest.json` maps every X media link to our copy, so the site's copies (`tools/fetch_tweet_media.py`) can be made from R2
instead of X.

## Test

`python tests/archive_tweet_media_check.py` (a fake X server and a fake R2; no network, no keys).
