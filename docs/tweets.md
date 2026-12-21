# The Sheikh's tweets («تغريدات الشيخ»)

His account x.com/njde8 on the site, as a page beside the articles. Plan agreed with the owner 2026-12-21 (source: «Archive + Telegram reposts»).

## Sources
1. **Telegram reposts** (now): posts in t.me/mohaymid signed «تويتر / فضيلة الشيخ …» or linking `x.com/njde8/status/<id>`. 182 such posts on 2026-12-21; 76 of them are only the link (no text in the channel) and wait for the archive.
2. **X data archive** (once, then whenever wanted): whoever holds the Sheikh's X login opens Settings → Your account → Download an archive of your data; X sends a zip in a day or two. Unzip it and run
   `python tools/import_tweets.py --archive <unzipped folder>`. Only `data/tweets.js`, `note-tweet.js` (full text of long posts) and `account.js` are read, into `data/x/tweets.jsonl` (public fields only). **Never commit the zip**: it holds his private messages too. Delete it after the import.
New tweets then come in through the Telegram channel's reposts (the parked Telegram sync, or a new export), or a fresh archive.

## Rules (`tools/import_tweets.py`)
- Kept: his own tweets; his threads joined into one entry (archive); a Telegram repost matched to its tweet by id or text (its `tg<n>` link redirects).
- Left out: retweets, replies to other accounts, quote tweets with almost no text of his own, link-only tweets, lesson announcements, transcripts (they belong to «الكتب والرسائل»), tweets already published as an article (`data/writings.json`).
- Held for a person (`HOLD`, `RELAYED`): current events, politics, states, named groups, and reposts worded by the channel («غرّد شيخنا …»). Deliberately wide.
- Text as written: links, emoji, signature and promotion lines removed; nothing reworded. Date: from the tweet id (Riyadh day), else the Telegram post.
- Decisions: `data/tweet_overrides.json` (`{"<id>": {"publish": true|false, "note": "…"}}`).
- Pictures and clips are not copied yet: the card says «مع التغريدة صورة / مقطع مرئي» and links to the original.

## Review sheet
`python tools/import_tweets.py --sheet tweets-review.xlsx` lists every tweet with its status and reason, and a column for the reviewer's decision.

## Pages
`/tweets/` (feed, 30 at a time, search box), `/tweet/<id>/` (share to WhatsApp/Telegram/X, copy link, copy text). Tabs «المقالات | التغريدات» on both feeds; header/drawer item «التغريدات»; the bottom bar's fourth button is «كتابات» when there are both articles and tweets; home chip and strip «من تغريدات الشيخ». Nothing is loaded from X.

## Tests
`python tests/tweets_check.py` (offline, a made-up archive); `/tweets/` is in `tests/a11y_check.mjs`.
