# Books, articles and transcripts («الكتب والرسائل» and «مقالات الشيخ»)

Modelled on drwasiullah.com's books and articles pages, filled from the Sheikh's official channel (t.me/mohaymid).

## Where things live
- `data/writings.json` — the hand-made list (the only file to edit). `groups` (مؤلفات الشيخ، مقالات الشيخ، شروح وتعليقات، تفريغات الدروس والمحاضرات, each with an optional note shown under its heading), `books` (each with `files`: Telegram posts that carry a PDF, an optional `label` per file, `lang` for a translation) and `articles` (text posts).
- `python tools/import_writings.py` — checks every post against `data/telegram/mohaymid.jsonl` and writes `site/data/books.json` and `site/data/articles.json`. An article is the post's own text with decorations, links and the channel's promotion lines removed (nothing reworded); a reposted tweet's signature line «تويتر / فضيلة الشيخ …» becomes «من تغريدات الشيخ على حسابه في إكس (تويتر)».
- `python tools/fetch_docs.py` — run on your own computer, same `.env` as `fetch_audio.py` (docs/audio-hosting.md). Downloads each PDF from Telegram (or `--export <folder>`), uploads it unchanged to R2 as `pdf/<sha16>.pdf` (opens in the browser, saved under the book's title) and records it in `site/data/media.json`. Commit media.json afterwards. `--dry-run` lists what is missing (61 files, ~76 MB at first).
- The build publishes a book only once one of its PDFs is hosted (like the audio; `SHOW_UNHOSTED=1` shows all). Articles need no hosting and are published at once.

## Pages
`/books/` (groups, arched covers, «قراءة وتحميل»; a book with many files, e.g. the التفسير الموضوعي transcripts, shows one small button per session), `/articles/`, `/article/<id>/` (reading page: share to WhatsApp/Telegram/X or the phone's share sheet, copy link, print). Linked from the header/drawer («المقالات»), the footer, the home page («من مقالات الشيخ», three latest) and each other.

## What was chosen (2026-12-20) and why
- Only posts that name the Sheikh as author (بقلم، تأليف، كتبه، «تويتر / فضيلة الشيخ …») or as the speaker of a transcript. Books by other scholars that the channel shares as lesson texts (مختصر صحيح البخاري، شرح أصول اعتقاد أهل السنة، رياض الصالحين، متون …) are left out.
- Transcripts carry the channel's own warning that the Sheikh did not review them (group note); «قواعد في الدعاء» says he did.
- Left out for a person to decide: posts with no author line (التعليق على أحاديث العمرين، التعليق على باب الفتن من مختصر البخاري، وصايا مهمة وقت الفتن، الذين لا ينظر الله إليهم), ~35 more signed tweets (many on current events), and the reply «معرفة الله على قسمين» whose Qur'an quote is garbled in the post. To add one: put its post in `data/writings.json`, run `import_writings.py`, then `fetch_docs.py` for a PDF.
