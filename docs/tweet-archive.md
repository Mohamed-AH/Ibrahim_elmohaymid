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

## Showing them on the site (2026-12-28)

The site shows each tweet's pictures and videos from this private bucket. The bucket stays private: the site's Worker reads it
(binding `XMEDIA` in `wrangler.jsonc`) and answers `/x/<path>` only for the files of tweets that are on the site. The build writes
that list (`data/xallow.json`), so when the Sheikh hides a tweet, its pictures and videos stop being served at the next build, with
nothing to run on your computer. Videos answer Range requests, so phones start and seek without downloading the whole file.

Once the backup above has finished, make the light copies and the list the build needs, once (Git Bash, same `.env`):

```
python -m pip install boto3 pillow truststore
python tools/web_tweet_media.py --dry-run
python tools/web_tweet_media.py
git add tweets/xmedia.json && git commit -m "Tweets: pictures and videos from the archive" && git push
```

It reads `manifest.json` from the bucket and writes, under `archive/x/web/`: every picture and video still picture at 640 px
(cards) and 1200 px (tweet pages, link previews), and for each video heavier than 1.1 Mbit/s (the 720p and 1080p ones, about 350)
the lighter file X offers for it, so it plays on slow connections (about 3.4 GB in all; the originals are not touched). The tweet
page links the archived copy as «جودة أعلى». It covers every tweet in `tweets/collected/`, so showing a tweet later needs no new
run. Stop it any time and run it again: what is done is not made again. Until `tweets/xmedia.json` is pushed, tweets keep linking
to X for their media.

Cost: about $0.05 a month more storage. Reading from R2 costs nothing; each picture or video request is one Worker request
(the free plan allows 100,000 a day; pictures are cached by browsers and at Cloudflare's edge).

## If X closes later

`manifest.json` maps every X media link to our copy, so the site's copies (`tools/fetch_tweet_media.py`) can be made from R2
instead of X.

## Test

`python tests/archive_tweet_media_check.py` (a fake X server and a fake R2; no network, no keys).
