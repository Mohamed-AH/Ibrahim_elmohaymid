"""The channels' own index posts («فهرسة …» / «فهرس …»): each lists a book's lessons in order, as links to the posts.

Used by tools/telegram_lessons.py to put every indexed recording in its book's series with its number (and, for the
lectures index, its title). INDEXES maps an index's heading to a series; an index we do not map is ignored (and reported
by `python tools/channel_indexes.py`). Several indexes of one book (re-posted in another channel, or a longer later one)
are merged: the longest wins a position, the others fill in posts it does not list.
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# heading pattern -> series id (the series must exist in SERIES of telegram_lessons.py)
INDEXES = [
    (r'الفهرس العام', None),                                   # an index of the indexes
    (r'الجامع لعبادة الله', 'jami'),
    (r'التفسير الموضوعي', 'tafsir-mawdui'),
    (r'مختصر صحيح البخاري', 'bukhari'),
    (r'لطائف المعارف|وظائف شهر ذي الحجة', 'lataif'),
    (r'بلوغ المرام', 'bulugh-es'),                          # the Spanish course (alnfjeizpzofcj 705-725)
    (r'مجالس شهر رمضان', 'ramadan'),
    (r'عمدة الأحكام', 'umdah'),
    (r'نور[_\s]*ال[إا]قتباس', 'nur-iqtibas'),
    (r'اللؤلؤ والمرجان', 'lulu'),
    (r'فهرس محاضرات', 'lectures'),
]
AR = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
POST = re.compile(r'https?://t\.me/((?:c/)?[\w]+)/(\d+)')


def text_of(m):
    t = m.get('text')
    return t if isinstance(t, str) else ''.join(p if isinstance(p, str) else p.get('text', '') for p in t)


def ordinal_in(label):
    """«المجلس الحادي عشر» -> 11 (telegram_lessons.ordinal), else None."""
    from telegram_lessons import ordinal
    m = re.search(r'(?:المجلس|الدرس|الحلقة)\s+(.+)', label)
    return ordinal(m.group(1).split()) if m else None


def read_indexes(channels):
    """[{channel, id, date, heading, series, entries: [(position, label, url)]}] for every post with 4+ links that is an index."""
    out = []
    root = os.environ.get('TELEGRAM_EXPORTS') or os.path.join(ROOT, 'data', 'telegram')
    for ch in channels:
        path = os.path.join(root, ch + '.jsonl')
        if not os.path.exists(path):
            continue
        for line in open(path, encoding='utf-8'):
            m = json.loads(line)
            if 'channel' in m or m.get('type') != 'message':
                continue
            head = text_of(m).split('\n', 1)[0] + ' ' + text_of(m)[:160]
            if not re.search(r'فهرس', head):
                continue
            ents, entries, before, line = m.get('text_entities') or [], [], '', 0
            for e in ents:
                url = e.get('href') or (e.get('text') if e.get('type') == 'link' else '')
                if url and POST.match(url):
                    url = 'https://t.me/' + '/'.join(POST.match(url).groups())
                    if entries and '\n' not in before and not before.strip():
                        # a second link on the same line (the same lesson in another channel): same label and number
                        entries.append([entries[-1][0], entries[-1][1], url, entries[-1][3]])
                        continue
                    line += 1
                    label = (e.get('text') if e.get('type') == 'text_link' else before.strip().split('\n')[-1]).strip()
                    k = re.search(r'(\d{1,3})\s*-?\s*$', before.translate(AR)) or re.search(r'^(\d{1,3})\s*-', label.translate(AR)) \
                        or re.search(r'(\d{1,3})', label.translate(AR))
                    entries.append([line, label, url, int(k.group(1)) if k else ordinal_in(label)])
                    before = ''
                else:
                    before += e.get('text', '')
            if len(entries) < 4:
                continue
            series = next((sid for rx, sid in INDEXES if re.search(rx, head)), 'UNMAPPED')
            out.append({'channel': ch, 'id': m['id'], 'date': m['date'][:10], 'heading': re.sub(r'\s+', ' ', head[:120]),
                        'series': series, 'entries': entries})
    return out


def index_map(channels):
    """post URL -> (series, position, label): the longest index of a series first, the others fill in."""
    idx = [i for i in read_indexes(channels) if i['series'] not in (None, 'UNMAPPED')]
    got = {}
    for i in sorted(idx, key=lambda i: -len(i['entries'])):
        numbered = sum(1 for e in i['entries'] if e[3]) > len(i['entries']) / 2
        for pos, label, url, num in i['entries']:
            # the label's own number when the index numbers its lessons («المجلس 07», «12- …»), else the place in the list;
            # an unnumbered extra in a numbered index («مجلس تفسير سورة الفاتحة») gets no number
            got.setdefault(url, (i['series'], num if numbered else pos, label))
    return got


if __name__ == '__main__':
    from telegram_lessons import CHANNELS
    for i in read_indexes(CHANNELS):
        print(f"{i['channel']}/{i['id']} {i['date']} {str(i['series']):14} {len(i['entries']):3} | {i['heading'][:80]}")
