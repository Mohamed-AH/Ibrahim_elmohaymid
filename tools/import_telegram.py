"""lessons.json (from tools/telegram_lessons.py) -> site/data/library.json.

Lessons that still carry a review flag (no title, another speaker, ...) are left out until a person fixes them;
corrections go in data/telegram_overrides.json: {"<lesson id>": {"title": "...", "series": "<id>", "publish": true|false}};
spelling-only title fixes in data/title_spelling.json: {"<lesson id>": "<title>"} (an override title wins).
"""
import json, os, sys, collections

sys.path.insert(0, os.path.dirname(__file__))
from telegram_lessons import SERIES, UNNUMBERED  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('TELEGRAM_EXPORTS') or os.path.join(ROOT, 'data', 'telegram'), 'lessons.json')
lessons = json.load(open(src, encoding='utf-8'))
ov_path = os.path.join(ROOT, 'data', 'telegram_overrides.json')
overrides = json.load(open(ov_path, encoding='utf-8')) if os.path.exists(ov_path) else {}
sp_path = os.path.join(ROOT, 'data', 'title_spelling.json')   # {"<id>": "<title>"}: spelling-only fixes (2026-10-09 pass); an override title wins
spelling = json.load(open(sp_path, encoding='utf-8')) if os.path.exists(sp_path) else {}
meta = {sid: (title, sec) for sid, title, sec, _ in SERIES}
meta['misc'] = ('فوائد وتوجيهات', 'lectures')   # short talks and clips with no book or series
MERGE = {}
# A series a reviewer picked (the review site's «الدروس الجديدة») may be one only the published library knows: an Africa series
# (af-…) or a later teaching of a book (<id>-2). Take its title from there.
_lib = os.path.join(ROOT, 'site', 'data', 'library.json')
_old = {s['id']: (s['title'], s['sec']) for s in json.load(open(_lib, encoding='utf-8')).get('series', [])} if os.path.exists(_lib) else {}
for _o in overrides.values():
    if _o.get('series') in _old: meta.setdefault(_o['series'], _old[_o['series']])

# Spelling and punctuation the uploaders left in titles (audit 2026-12-17): hamza on common words, «أبي داود», brackets around
# a whole title, spaces inside «» and before punctuation, a final full stop, hashtags. Words are only re-spelt, never changed.
import re  # noqa: E402
HAMZA = {'احاديث': 'أحاديث', 'اهل': 'أهل', 'الاسلام': 'الإسلام', 'الايمان': 'الإيمان', 'الاحكام': 'الأحكام', 'الاصول': 'الأصول',
         'اسماء': 'أسماء', 'الامام': 'الإمام', 'الاربعين': 'الأربعين', 'الانبياء': 'الأنبياء', 'ابي': 'أبي', 'اقسام': 'أقسام',
         'المراة': 'المرأة', 'احكام': 'أحكام', 'الادب': 'الأدب', 'اصول': 'أصول', 'الاخلاق': 'الأخلاق', 'الانصار': 'الأنصار'}
def tidy(t):
    t = re.sub(r'(?<![\w\u0621-\u064A])(و?)(' + '|'.join(HAMZA) + r')(?![\w\u0621-\u064A])', lambda m: m.group(1) + HAMZA[m.group(2)], t)
    t = re.sub(r'داوو?ُ?د', 'داود', t)
    t = t.replace('#', '').strip()
    m = re.match(r'^\[\s*التعليق على سلسلة رسائل الإمام المجدد[^\]]*\]\s*\d+\s*/\s*(\d+)\s*«\s*(.+?)\s*»\s*$', t)   # «[ … ] 03 / 08 « فضل الإسلام »»
    if m: t = f'التعليق على «{m.group(2)}» من رسائل الإمام المجدد محمد بن عبد الوهاب رحمه الله، المجلس {int(m.group(1))}'
    m = re.fullmatch(r'\[\s*([^\[\]]+?)\s*\]', t)
    if m: t = m.group(1)
    if '«' in t: t = re.sub(r'«\s+', '«', t); t = re.sub(r'\s+»', '»', t)   # (some posts open with »: left for the spelling list)
    t = re.sub(r'\(\s+', '(', t); t = re.sub(r'\s+\)', ')', t)
    t = re.sub(r'(المجلس\s+\S+\s+و)(العشر|الثلاث|الأربع|الاربع|الخمس|الست|السبع|الثمان|التسع)ين\b', r'\1\2ون', t)   # «السادس والأربعين» -> الأربعون
    t = re.sub(r'^المجلس التعليق', 'مجلس التعليق', t)
    t = t.replace('مائتين حديثا', 'مائتي حديث')
    t = re.sub(r'من\s*:\s*«', 'من «', t)
    t = re.sub(r'\s+([،:؛؟!])', r'\1', t)
    t = re.sub(r'\s*\.{2,}\s*[!؟]+\s*$|\s*\.{2,}\s*؟+$|؟؟+$', '؟', t)
    t = re.sub(r'(?<!\.)\.$', '', t)
    t = re.sub(r'(?<!\.)\.(?=[\u0621-\u064A])', '، ', t)                  # «البهية.والمعتقد»
    t = re.sub(r'(?<=[\u0621-\u064A])([«(])', r' \1', t)                  # «حديث«», «العشرون(20)»
    t = re.sub(r'(^|\s)و\s+(?=[\u0621-\u064A])', r'\1و', t)              # «القراءة و التعليق»
    t = re.sub(r'^ماهي\b', 'ما هي', t)
    return re.sub(r'\s+', ' ', t).strip()


# Africa lessons (owner 2026-12-20: «the sheikh needs his africa lessons as a separate section»): a lesson whose post places it in
# Africa (telegram_lessons.africa_place: Madagascar, Senegal, Mauritania, Guinea …) leaves its book's series for the same book's
# series in «دروس أفريقيا»: af-<series id>, titled with the place («التعليق على رياض الصالحين بمدغشقر»), or «في أفريقيا» when its
# lessons come from several countries. Talks and one-off clips go to af-lectures. Override "africa": false keeps a lesson where it is.
AF_TALKS = {'lectures', 'misc', 'fatawa', 'dawrat'}
meta['af-lectures'] = ('محاضرات وكلمات في أفريقيا', 'africa')
af_places = collections.defaultdict(set)
for l in lessons:
    o = overrides.get(l['id'], {})
    sid = o.get('series') or l['series']
    if l.get('africa') and o.get('africa', True): af_places['af-lectures' if sid in AF_TALKS else 'af-' + sid].add(l['africa'])
def to_africa(sid):
    if sid in AF_TALKS: return 'af-lectures'
    new = 'af-' + sid
    if new not in meta:
        ps = af_places[new]
        where = 'في أفريقيا' if len(ps) != 1 or 'أفريقيا' in ps else 'ب' + next(iter(ps))   # بمدغشقر، بالسنغال
        base = meta[sid][0]
        m = re.match(r'^(.*?)\s*(\([^()]*هـ\))$', base)          # «… (١٤٤٧هـ)»: the place goes before the year
        meta[new] = ((f'{m.group(1)} {where} {m.group(2)}' if m else f'{base} {where}'), 'africa')
    return new

out_lessons, skipped = [], collections.Counter()
for l in lessons:
    o = overrides.get(l['id'], {})
    if not o.get('title') and spelling.get(l['id']): l['title'] = spelling[l['id']]
    l['title'] = tidy(l['title'])
    if o.get('title'): l['title'], l['flags'] = o['title'], [f for f in l['flags'] if f not in ('no title', 'no series')]
    if o.get('series'): l['series'], l['flags'] = o['series'], [f for f in l['flags'] if f != 'no series']
    publish = o.get('publish', not l['flags'])
    if l['series'] not in meta and l.get('series_title'):   # a later teaching of a book (split_cycles): <id>-2 …
        meta[l['series']] = (l['series_title'], meta.get(l['series'].rsplit('-', 1)[0], ('', 'lectures'))[1])
    if l['series'] in meta and l.get('series_title') and l['series_title'] != meta[l['series']][0] and '(' in l['series_title']:
        meta[l['series']] = (l['series_title'], meta[l['series']][1])
    if l.get('africa') and o.get('africa', True) and l['series'] in meta and meta[l['series']][1] != 'africa':
        l['series'] = to_africa(l['series'])
    if not publish or l['series'] not in meta:
        skipped['flagged' if l['flags'] else 'excluded'] += 1
        continue
    l['series'] = MERGE.get(l['series'], l['series'])
    hd = l.get('hijri') or ''
    out_lessons.append({k: v for k, v in {
        'id': l['id'], 'title': l['title'], 'series': l['series'], 'kind': 'audio',
        'src': '',                                   # filled by tools/mirror_media.py once the audio is in R2
        'tg': l['posts'][0], 'hd': hd, 'date': l.get('recorded') or l['date'],   # the recorder's date in the file's tag, else the post's
        'rec': 1 if l.get('recorded') else None,
        'n': l.get('lesson_number') if l['series'].removeprefix('af-') not in UNNUMBERED else None,   # numbered book series: the series page sorts by it   # numbered book series: the series page can sort by it
        'duration': int(round(l['duration_min'] * 60)) if l.get('duration_min') and l.get('duration_exact') else 0,
    }.items() if v not in ('', None) or k == 'src'})

# YouTube videos whose audio is hosted (tools/fetch_video_audio.py, owner 2026-12-03): audio lessons in the matching
# audio series («محاضرات وكلمات» when there is none), linked to the video; id yt-<video id>
media_path, cat_path = os.path.join(ROOT, 'site', 'data', 'media.json'), os.path.join(ROOT, 'site', 'catalogue.json')
media = json.load(open(media_path, encoding='utf-8')) if os.path.exists(media_path) else {}
catalogue = json.load(open(cat_path, encoding='utf-8')) if os.path.exists(cat_path) else {'lessons': []}
from_video = 0
va_path = os.path.join(ROOT, 'data', 'video_audio.json')   # {"skip": {"<video id>": "why"}}: already on Telegram
va_skip = (json.load(open(va_path, encoding='utf-8')) if os.path.exists(va_path) else {}).get('skip', {})
for v in catalogue.get('lessons', []):
    if f"https://www.youtube.com/watch?v={v['id']}" not in media or v['id'] in va_skip: continue
    vs = str(v.get('series') or '')
    sid = MERGE.get(vs[2:], vs[2:]) if vs.startswith('v-') and vs[2:] in meta else 'lectures'
    out_lessons.append({'id': 'yt-' + v['id'], 'title': v['title'], 'series': sid, 'kind': 'audio', 'src': '', 'yt': v['id'],
                        'date': str(v.get('date') or ''), 'duration': v.get('duration') or 0})
    from_video += 1

# Re-posted lessons (owner 2026-12-17): the post's date is not the lesson's, so the site labels it «تاريخ النشر» (`pd`). A lesson
# is a re-post when the second recordings channel (mostly re-posts) holds it, or when six or more lessons of one series were
# posted the same day; a Hijri date from the post or a recording date from the file tag is the lesson's own.
REPOST_CHANNEL, BULK = 'Ibrahim_elmohaymid_cours-', 6
same_day = collections.Counter((l['series'], l['date']) for l in out_lessons if not l.get('hd') and not l.get('rec'))
for l in out_lessons:
    if not l.get('hd') and not l.get('rec') and not l.get('yt') and (l['id'].startswith(REPOST_CHANNEL) or same_day[(l['series'], l['date'])] >= BULK):
        l['pd'] = 1
    l.pop('rec', None)

used = collections.Counter(l['series'] for l in out_lessons)
series = [{'id': sid, 'title': meta[sid][0], 'sec': meta[sid][1]} for sid in meta if used[sid]]
lib = {'series': series, 'lessons': out_lessons, 'books': []}
json.dump(lib, open(os.path.join(ROOT, 'site', 'data', 'library.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"{len(out_lessons)} lessons ({from_video} from YouTube videos) in {len(series)} series -> site/data/library.json; left out: {dict(skipped)}")
