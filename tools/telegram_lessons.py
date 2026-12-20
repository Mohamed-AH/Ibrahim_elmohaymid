"""Merge the Telegram exports of the al-Muhaymid channels into one de-duplicated lesson list.

Reads  $TELEGRAM_EXPORTS/<channel>.jsonl (default data/telegram/: one post per line, kept up to date by tools/tg_sync.py;
       the first line describes the channel) or a Telegram Desktop export $TELEGRAM_EXPORTS/<channel>/result.json, for
       mohaymid, alnfjeizpzofcj and Ibrahim_elmohaymid_cours (a missing one is skipped)
Writes $TELEGRAM_EXPORTS/lessons.json (input of tools/import_telegram.py; git-ignored)
"""
import json, os, re, collections, unicodedata
from datetime import datetime

ROOT = os.environ.get('TELEGRAM_EXPORTS') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'telegram')
CHANNELS = ['mohaymid', 'alnfjeizpzofcj', 'Ibrahim_elmohaymid_cours']   # mohaymid (official) wins when a file is in several
QA_CHANNEL = ''                           # no question-and-answer channel (yet)
SHEIKH_CHANNELS = {'قناة الشيخ د. إبراهيم المحيميد',
                   '⊱القناة العامة والمعتمدة لتفريغ دروس الشيخ الدكتور/إبراهيم بن صالح المحيميد حفظه الله⊱',
                   'قناةُ دورات المُحَيميد العلمية.'}
OTHER_SCHOLARS = ['العباد', 'عبدالمحسن', 'عبد المحسن', 'الفوزان', 'ابن باز', 'بن باز', 'العثيمين', 'ابن عثيمين', 'الألباني', 'المدخلي',
                  'ربيع بن هادي', 'عبيد الجابري', 'البخاري حفظه', 'السحيمي', 'اللحيدان', 'آل الشيخ', 'مفتي']

# (series id, title, section, pattern) — first match wins, so specific before general. The title decides; the post around it
# is the fallback. Drafted 2026-12-04 from the mohaymid channel for the preview; to be reviewed with the Sheikh's team.
SERIES = [
    ('khutab',      'خطب الجمعة',                          'khutab',  r'^\s*(?:خطبة|خطبتا|خطبتي|خطبه|خطب\b)'),
    # the topical tafsir of juz ʿamma for the Madagascar students (owner 2026-12-17: «tafseer juz amma series»; سورة عبس by override)
    ('juz-amma',    'التفسير الموضوعي لجزء عم',             'africa',  r'التفسير\s*الموضوعي\s*لجزء\s*عم'),
    # lessons for the students of مركز المهاجرين والأنصار in Madagascar (translated into Malagasy), whatever the book
    ('madagascar',  'دروس مركز المهاجرين والأنصار بمدغشقر', 'africa',  r'مدغشقر'),
    # lessons of a دورة (several days, several books) stay together, whatever book they read
    ('dawrat',      'الدورات العلمية',                     'lectures', r'الدورة\s*العلمية|اليوم\s*العلمي|ل?دورة\s*ال[إا]مام|مجالس\s*اليوم\s*\S+\s*(?:من|ل)'),
    # courses given with a translation (the posts' own titles are in the other language); to confirm with the team
    ('bulugh-es',   'مجالس كتاب النكاح من بلوغ المرام (مترجمة إلى الإسبانية)',   'hadith',  r'Bulug|[Cc]lase\b'),
    ('fr',          'دروس بالفرنسية',                      'africa',  r'Cours\b|Sourate|Nos obligations|[ÉE]tude de l'),
    ('bulugh',      'التعليق على بلوغ المرام',             'hadith',  r'بلوغ\s*المرام'),
    ('fadail-sahaba','التعليق على كتاب فضائل أصحاب النبي ﷺ من مختصر صحيح البخاري', 'hadith', r'فضائل\s*[أا]صحاب\s*النبي'),
    ('kitab-ilm',   'التعليق على كتاب العلم من صحيح البخاري', 'hadith', r'كتاب\s*العلم\s*من\s*صحيح'),
    ('ahkam-bukhari','التعليقات الحسان على كتاب الأحكام من صحيح البخاري', 'hadith', r'التعليقات\s*الحسان|كتاب\s*الأحكام\s*من\s*صحيح'),
    ('radiyya',     'التعليقات الرضية على مائتي حديث من السنة النبوية', 'hadith', r'التعليقات\s*الرضية'),
    ('umarayn',     'التعليق على أحاديث العمرين من مسند الإمام أحمد', 'hadith', r'العمرين'),
    ('bukhari',     'التعليق على مختصر صحيح البخاري',      'hadith',  r'مختصر\s*صحيح\s*البخاري|مختصر\s*البخاري'),
    ('musnad',      'التعليق على مسند العشرة المبشرين بالجنة', 'hadith', r'مسند\s*العشرة|المبشرين\s*بالجنة|المسند|مسند\s*ال[إا]مام'),
    ('lulu',        'شرح اللؤلؤ والمرجان فيما اتفق عليه الشيخان', 'hadith', r'اللؤلؤ\s*والمرجان'),
    ('umdah',       'التعليق على عمدة الأحكام',            'hadith',  r'عمدة\s*الأحكام|عمدة\s*الاحكام|عمدة\s*الحكام'),
    ('riyad',       'التعليق على رياض الصالحين',           'hadith',  r'رياض\s*الصالحين'),
    ('arbain',      'التعليق على الأربعين النووية',        'hadith',  r'الأربعين\s*النووية|الاربعين\s*النووية'),
    ('sunan',       'التعليق على سنن أبي داود',            'hadith',  r'سنن\s*أبي\s*داو|سنن\s*ابي\s*داو'),
    ('lalakai',     'التعليق على شرح أصول اعتقاد أهل السنة للالكائي', 'aqeedah', r'ل?ل[اآ]لكائي|اللالكائي'),
    ('tafsir-mawdui','مجالس التفسير الموضوعي لآيات الذكر الحكيم', 'tafsir', r'التفسير\s*الموضوعي|تفسير\s*موضوعي'),
    ('tafsir',      'دروس في التفسير',                     'tafsir',  r'تفسير\s*سورة|التفسير'),
    ('usul-thalatha','التعليق على الأصول الثلاثة',         'aqeedah', r'الأصول\s*الثلاث|الاصول\s*الثلاث'),
    ('qawaid',      'التعليق على القواعد الأربع',          'aqeedah', r'القواعد\s*الأرب|القواعد\s*الارب|قواعد\s*الأربع'),
    ('fadl-islam',  'التعليق على فضل الإسلام',             'aqeedah', r'فضل\s*الإسلام|فضل\s*الاسلام'),
    ('rasail',      'التعليق على رسائل الإمام محمد بن عبد الوهاب', 'aqeedah', r'الأصول\s*الستة|الاصول\s*الستة|رسائل\s*الإمام\s*(?:المجدد|محمد)|توحيد\s*العبادة'),
    ('jami',        'التعليق على رسالة الجامع لعبادة الله وحده', 'aqeedah', r'الجامع\s*لعبادة'),
    ('aqida-sahiha','التعليق على العقيدة الصحيحة وما يضادها لابن باز', 'aqeedah', r'العقيدة\s*الصحيحة\s*وما\s*يضاد'),
    ('qawl-sadid',  'التعليق على القول السديد',            'aqeedah', r'القول\s*السديد'),
    ('muataqad',    'التعليق على المعتقد الصحيح لابن برجس', 'aqeedah', r'المعتقد\s*الصحيح'),
    ('humaydi',     'شرح أصول السنة للحميدي',              'aqeedah', r'الحميدي'),
    ('riyad-janna', 'التعليق على منظومة رياض الجنة',       'aqeedah', r'رياض\s*الجنة'),
    ('huquq',       'التعليق على رسالة حقوق دعت إليها الفطرة', 'aqeedah', r'حقوق\s*دعت'),
    ('tarajim',     'وقفات مع تراجم شيخ الإسلام محمد بن عبد الوهاب', 'aqeedah', r'تراجم\s*شيخ\s*الإسلام'),
    ('saadi',       'التعليق على رسائل السعدي ومنظوماته',  'aqeedah', r'منهج\s*ال?حق|السير\s*إلى\s*الله|سؤال\s*وجواب\s*في\s*أهم\s*المهمات'),
    ('lataif',      'التعليق على وظائف شهر ذي الحجة من لطائف المعارف لابن رجب', 'fiqh', r'لطائف\s*المعارف|وظائف\s*شهر'),
    ('fadl-ilm',    'التعليق على فضل علم السلف على علم الخلف لابن رجب', 'aqeedah', r'فضل\s*علم\s*السلف'),
    ('nur-iqtibas', 'التعليق على نور الاقتباس في مشكاة وصية النبي ﷺ لابن عباس', 'hadith', r'نور[_\s]*ال[إا]قتباس'),
    ('ramadan',     'التعليق على مجالس شهر رمضان',          'fiqh',    r'مجالس\s*(?:شهر\s*)?رمضان'),
    ('durar-bahiyya','التعليق على الدرر البهية',           'fiqh',    r'الدرر\s*البهية'),
    ('khawarij',    'الرد على الخوارج وشبهاتهم',           'aqeedah', r'خوارج|الخوارج|التكفير\s*والتفجير|الإنكار\s*العلني|الانكار\s*العلني|ولاة\s*الأمو?ر|ولي\s*الأمر|الحكام|الإرهاب'),
    ('sira',        'السيرة النبوية',                      'sira',    r'السيرة\s*النبوية|مختصر\s*سيرة|الهجرة\s*إلى\s*الحبشة|مهد\s*الإسلام'),
    ('fatawa',      'أسئلة وأجوبة',                        'lectures', r'^\s*(?:السؤال|سؤال|أسئلة|اسئلة|جواب)'),
    ('lectures',    'محاضرات وكلمات',                      'lectures', r'محاضرة|محاضره|كلمة|كلمه|لقاء|وقفات'),
]
SERIES_RE = [(sid, t, sec, re.compile(p)) for sid, t, sec, p in SERIES]

AR_DIGITS = str.maketrans('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')
MONTHS = {'محرم': 1, 'صفر': 2, 'ربيع الاول': 3, 'ربيع الأول': 3, 'ربيع اول': 3, 'ربيع الآخر': 4, 'ربيع الاخر': 4,
          'ربيع الثاني': 4, 'جمادى الاولى': 5, 'جمادى الأولى': 5, 'جمادى الاخرة': 6, 'جمادى الآخرة': 6,
          'جمادى الثانية': 6, 'رجب': 7, 'شعبان': 8, 'رمضان': 9, 'شوال': 10, 'ذو القعدة': 11, 'ذي القعدة': 11,
          'ذو العقدة': 11, 'ذو الحجة': 12, 'ذي الحجة': 12}
ORDINALS = {'الأول': 1, 'الاول': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7,
            'الثامن': 8, 'التاسع': 9, 'العاشر': 10, 'الحادي عشر': 11, 'الثاني عشر': 12, 'الثالث عشر': 13,
            'الرابع عشر': 14, 'الخامس عشر': 15, 'السادس عشر': 16, 'السابع عشر': 17, 'الثامن عشر': 18,
            'التاسع عشر': 19, 'العشرون': 20}
CUT_NAME = re.compile(r'-?AudioConverter')      # these file names were cut to ~15 characters before the suffix
JUNK_NAME = re.compile(r'^(AUD|PTT|audio|VID|WA|Recording|rec|voice|record|\d+$|[\d_\- ]+$)', re.I)
EMOJI = re.compile('[\U0001F000-\U0001FFFF☀-➿⬀-⯿■-◿️‍‏‎⁦-⁩]')


def text_of(x):
    t = x.get('text')
    return t if isinstance(t, str) else ''.join(p if isinstance(p, str) else p.get('text', '') for p in t)


UTHMANI = re.compile('[\u0656\u0657\u0671\u06DF\u06E1\u06E2\u06E5\u06E6\u08F0-\u08F2]')   # signs that only Quranic (Uthmani) script uses


def plain_quran(s):
    """Quranic text copied in Uthmani script («ٱلذین ءامنوا۟») -> plain spelling («الذين آمنوا»): the site's fonts have no glyphs
    for its signs (they showed as empty boxes) and search could not find the words. Only strings that use Uthmani signs."""
    if not UTHMANI.search(s):
        return s
    s = re.sub('[\u0640\u064B-\u065F\u0610-\u061A\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u08D3-\u08FF\u2060]', '', s)   # harakat, small signs
    s = s.replace('\u06CC', 'ي').replace('\u06A9', 'ك')                            # Persian ya and kaf
    s = re.sub('(^|[\\s﴿(«])\u0671ل(?=\\s)', '\\1آل', s)                               # «مؤمن ٱل يس»: آل
    s = s.replace('\u0671', 'ا')                                                      # alef wasla
    s = re.sub('(^|[\\s﴿(«])((?:ف|و)?(?:ب|ل|ك)?)(ه|ذ)\\s*\u0670', '\\1\\2\\3', s)           # «هٰذا», «فبذ ٰلك»: written without alef
    s = re.sub('(إل|لـ?|الرحم)\u0670', '\\1', s)                                         # «إلٰه», «لٰكن», «الرحمٰن»
    s = re.sub('ى\u0670', 'ى', s)                                                    # «علىٰ»
    s = s.replace('\u0670', 'ا')                                                      # dagger alef: «ٱلصٰلحٰت» -> الصالحات
    return re.sub('(^|[\\s﴿(«])ءا', '\\1آ', s)                                          # «ءامنوا» -> آمنوا


def clean(s):
    s = unicodedata.normalize('NFC', s or '')     # some posts write ئ as ي + a combining hamza, which no pattern would match
    s = plain_quran(s)
    s = EMOJI.sub(' ', s).replace('_', ' ').replace('ـ', '').replace('ﻯ', 'ى').replace('ﻱ', 'ي')
    s = re.sub(r'[ً-ْ]', '', s)               # diacritics
    s = re.sub(r'[\u200b-\u200f\u2066-\u2069\ufeff]', '', s)   # zero-width and direction marks (some jabrih titles start with U+200B)
    return re.sub(r'\s+', ' ', s).strip()


def name_title(fn):
    if not fn:
        return ''
    stem = re.sub(r'\.(m4a|mp3|ogg|opus|aac|wav|amr|mp4)$', '', fn, flags=re.I)
    stem = re.sub(r'-?AudioConverter.*$', '', stem)
    if JUNK_NAME.match(stem.strip()) or JUNK_CAPTION.match(clean(stem)):
        return ''
    return clean(stem)


# Where the lesson's name ends in a post of the al-Muhaymid channels: the speaker line, the place, the channel footer.
STOP = re.compile(r'^(?:[🎙🎤]\ufe0f?\s*\W*(?:لفضيلة|فضيلة|الشيخ|لشيخنا|للشيخ|تعليق|إلقاء|مع|مع\s*الشيخ)|على\s*(?:الفايسبوك|الفيسبوك|التويتر|اليوتيوب)|▪️?\s*(?:فضيلة|لفضيلة|ألقيت|في\s)|لفضيلة|فضيلة|للشيخ|لشيخنا|الشيخ\s|مع\s*(?:فضيلة|الشيخ)|تعليق\s*(?:فضيلة\s*)?الشيخ|إلقاء|القاها|'
                  r'ألقيت|القيت|-?📮|🔗|🎧|🎴|ا?═|•┈|https?:|تأليف|\[?📆|🕌|انشر|أسهم|على التويتر|بالمناسبة)')
SKIP = re.compile(r'^(?:جديد(?:\s*الدروس|\s*المرئيات)?|مــ?ࢪاجعة|مراجعة|السلام عليكم.*|إخواني الكرام|اخواني الكرام|هذا درس اليوم|تسجيل محاضرة الليلة|'
                  r'من الأرشيف|من الارشيف|قديم متجدد|مقطع صوتي من .*|فيديو من .*|صورة من .*|يبث الآن|بث مباشر.*|بشرى.*)$')
PREFIX = re.compile(r'^(?:(?:〰?\s*جديد[\s.]*(?:الدروس|المحاضرات|الكلمات|المرئيات|الصوتيات|المقاطع\s*و\s*التوجيهات|تسجيلات\s*قناة\s*مجالس\s*العلم\s*النافع)?\s*(?:-?\s*صوتي)?|مقاطع\s*دعوية|دروس\s*من\s*الأرشيف|أرشيف\s*التسجيلات|مقطع\s*مفيد|سلسلة\s*إرشاد\s*المريد[^\n]*?المحيميد|تسجيل)\s*)+')
SPEAKER_TAIL = re.compile(r'\s*(?:شيخنا\s*الفاضل|لشيخنا|للشيخ|لفضيلة|مع فضيلة|الشيخ|فضيلة|إلقاء|ألقاها|القاها)\b.*$')


def caption_title(t):
    """The lesson's name in a post: its lines up to the speaker line, without «جديد» banners, hashtags and emoji.
    «محاضرة بعنوان: …» (the name may be on the next line, after the speaker): kind + name."""
    c0 = clean(t or '')
    head = '\n'.join([x for x in unicodedata.normalize('NFC', t or '').split('\n') if x.strip()][:6])
    m = re.search(r'(محاضرة|كلمة|لقاء)?[^\n]{0,40}?بعنوان\s*:?\s*\n*\s*([^\n]{4,})', head)
    if m and not re.search(r'من\s*(?:كلمة|محاضرة|لقاء|درس)\s*بعنوان', clean(m.group(0))):
        name = clean(m.group(2)).strip(' -:.*•▫▪_')
        if len(re.findall(r'[\u0621-\u064A]{2,}', name)) >= 2 and not STOP.match(name):
            name = re.sub(r'^[(«"<]\s*(.*?)\s*[)»">]$', r'\1', name).strip(' »«')
            return ((m.group(1) + ': ') if m.group(1) else '') + name[:150]
    if 'مدغشقر' in (t or ''):
        book = next((clean(x).strip(' ✓-:.') for x in t.split('\n') if x.strip().startswith('✓') and not re.search(r'التسجيل|مكتمل|تنبيه|لا يوجد', x)), '')
        book = book or next((clean(x).strip() for x in t.split('\n') if re.search(r'رياض|الدرر|كتاب|متن|تفسير', x) and 'مدغشقر' not in x), '')
        return re.sub(r'^مجلس من مجالس\s*', '', book) if book else 'مجلس من دروس مركز المهاجرين والأنصار بمدغشقر'
    out = []
    for line in (t or '').split('\n'):
        raw = line.strip()
        if not raw:
            continue
        if STOP.match(raw) or STOP.match(clean(raw)):
            if out: break
            continue
        c = clean(re.sub(r'#(\w+)', lambda m: m.group(1).replace('_', ' '), raw)).replace('\u20e3', '').strip(' -:.*•▫▪')
        if not c or SKIP.match(c) or re.fullmatch(r'[\W\d]*', c):
            continue
        out.append(c)
        if len(' '.join(out)) > 90: break
    title = SPEAKER_TAIL.sub('', ' '.join(out)).strip(' -:،,.')
    title = PREFIX.sub('', title).strip(' -:،,.↩⇠').lstrip('»').strip()
    title = re.sub(r'\s*»\s*»\s*', '» ', title)
    title = re.sub(r'^\d{1,3}\s+', '', title)
    title = re.sub(r'^<\s*(.*?)\s*>$', r'\1', title)
    if title.count('«') > title.count('»'): title += '»'
    if re.search(r'درس\s*اليوم|^إخواني', title) and re.search(r'مختصر\s*صحيح\s*البخاري', title):
        title = 'التعليق على مختصر صحيح البخاري' + (' وأصول اعتقاد أهل السنة للالكائي' if 'لكائي' in title else '')
    title = re.sub(r'\s*:\s*$', '', title)
    title = re.sub(r'\(\s*(.*?)\s*\)', r'(\1)', title)
    if len(re.findall(r'[ء-ي]{2,}', title)) < 2:
        return ''
    return (title[:150].rsplit(' ', 1)[0] + '…') if len(title) > 160 else title


def hijri(s):
    s = s.translate(AR_DIGITS).replace('ا', 'ا')
    m = re.search(r'(\d{1,2})\s*[/\-.ا،؛]\s*(\d{1,2})\s*[/\-.ا،؛]\s*(14\d\d)', s)
    if m:
        return f'{m.group(3)}-{int(m.group(2))}-{int(m.group(1))}'
    m = re.search(r'(14\d\d)\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})', s)
    if m:
        return f'{m.group(1)}-{int(m.group(2))}-{int(m.group(3))}'
    for name, num in sorted(MONTHS.items(), key=lambda kv: -len(kv[0])):
        m = re.search(r'(\d{1,2})\s*' + name + r'\s*(14\d\d)', s)
        if m:
            return f'{m.group(2)}-{num}-{int(m.group(1))}'
    return ''


UNITS = {'الأول': 1, 'الاول': 1, 'الحادي': 1, 'الواحد': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7,
         'الثامن': 8, 'التاسع': 9}
TENS = {'العشرون': 20, 'العشرين': 20, 'الثلاثون': 30, 'الثلاثين': 30, 'الأربعون': 40, 'الاربعون': 40, 'الأربعين': 40,
        'الخمسون': 50, 'الخمسين': 50, 'الستون': 60, 'الستين': 60, 'السبعون': 70, 'السبعين': 70, 'الثمانون': 80, 'الثمانين': 80,
        'التسعون': 90, 'التسعين': 90}


def ordinal(words):
    """«السابع والثمانون», «الحادي عشر», «الخامس بعد المائة», «العاشر» -> 87, 11, 105, 10 (None if the words are no number)."""
    w = [x.lstrip('و') if x.startswith('وال') else x for x in words[:6]]
    n, i, seen = 0, 0, False
    if i < len(w) and w[i] == 'العاشر':
        n, i, seen = 10, i + 1, True
    elif i < len(w) and w[i] in UNITS:
        n, i, seen = UNITS[w[i]], i + 1, True
        if i < len(w) and w[i] == 'عشر':
            n, i = n + 10, i + 1
    if i < len(w) and w[i] in TENS:
        n, i, seen = n + TENS[w[i]], i + 1, True
    if i + 1 < len(w) and w[i] == 'بعد' and w[i + 1] in ('المائة', 'المئة'):
        n, seen = n + 100, True
    elif i < len(w) and w[i] in ('المائة', 'المئة') and not n:
        n, seen = 100, True
    return n if seen else None


def lesson_no(s):
    s2 = clean(s).translate(AR_DIGITS)
    m = re.search(r'(?:الدرس|المجلس|الحلقة|الشريط)\s+((?:\S+\s*){1,6})', s2)
    if m:
        k = ordinal(m.group(1).split())
        if k:
            return k
    m = re.search(r'(?:ال|ل)?(?:درس|مجلس|حلقة|شريط)\s*(?:رقم)?\s*\(?(\d{1,3})\)?', s2)
    return int(m.group(1)) if m else None


MG_GENERIC = 'مجلس من دروس مركز المهاجرين والأنصار بمدغشقر'

# Lessons the Sheikh gave in Africa or to its students (owner 2026-12-20: «his africa lessons as a separate section»): the post
# names the place, the centre or the translation. (place, pattern) — first match wins; the place names the lesson's series in
# the «دروس أفريقيا» section (tools/import_telegram.py). «الجزائري», «الموريتاني» (a person's name) do not count.
AFRICA = [
    ('مدغشقر',   r'مدغشقر|ماجنكا|مهاجنقا|المال[يا]شية|الملغاشية|المهاجرين\s*و\s*ال[أا]نصار'),
    ('السنغال',  r'السي?نيغال|السنغال|دكار|داكار|الولوفي'),
    ('موريتانيا', r'موريتانيا|[أا]?نواكشوط|شنقيط'),
    ('غينيا',    r'غيني|كو?ناكري|بيساو'),
    ('الجزائر',  r'الجزائر(?!ي)'),
    ('أفريقيا',  r'[أإا]فريقيا|[أإا]فارقة|السودان|إثيوبيا|اثيوبيا|ملاوي|مالاوي|كينيا|تنزانيا|نيجيريا|النيجر\b|تشاد|الكاميرون|ساحل العاج|'
                 r'بوركينا|توغو|غانا|جزر القمر|الصومال|جيبوتي|[أا]وغندا|الكونغو|الغابون|موزمبيق|باماكو|Madagas|S[ée]n[ée]gal|Afrique'),
]
AFRICA_RE = [(place, re.compile(p)) for place, p in AFRICA]


def africa_place(text):
    """The African country a post places its lesson in ('أفريقيا' when it names only the continent), else ''."""
    return next((place for place, rx in AFRICA_RE if rx.search(text)), '')


def tag_title(tag):
    """A Madagascar lesson's audio title tag when it names the lesson («المجلس الخامس تفسير سوره البقرة»), lightly tidied;
    '' for the recorder's generic tags («تسجيل المجلس», «مجلس الفجر», a date)."""
    t = clean(tag).strip(' ✅')
    if not re.search(r'تفسير|التعليق|باب|رياض|سورة|سوره|رسالة|السيرة|صحيح', t):
        return ''
    t = re.sub(r'سوره\b', 'سورة', t)
    t = re.sub(r'(التعليق|تعليق)\s+علي\b', r'\1 على', t)
    t = re.sub(r'^(?:م|المجلس)\s*(\d+)\s*', r'المجلس \1: ', t)
    t = re.sub(r'(\d)(?=[ء-ي])', r'\1 ', t)
    return t


def tag_date(tag, posted):
    """The recording date when the recorder named the file by its date («2026-11-02», «07/09/2026 (س 19:35)»), if it is not after
    the post and at most a year before it; else ''."""
    t = (tag or '').strip()
    m = re.match(r'^(20\d\d)-(\d\d)-(\d\d)$', t) or re.match(r'^(\d\d)/(\d\d)/(20\d\d)\b', t)
    if not m:
        return ''
    y, mo, d = (m.group(1), m.group(2), m.group(3)) if len(m.group(1)) == 4 else (m.group(3), m.group(2), m.group(1))
    try:
        rec = datetime(int(y), int(mo), int(d))
    except ValueError:
        return ''
    gap = (datetime.fromisoformat(posted) - rec).days
    return rec.strftime('%Y-%m-%d') if 0 <= gap <= 366 else ''


JUNK_CAPTION = re.compile(r'^(مقطع صوتي|صوت|تسجيل صوتي|جديد|الجديد|تسجيل جديد|مجموعة\s*\d+|للإستماع|للاستماع)\b')
VOICE_BPS = 18300 / 8          # bytes/s of the channels' voice notes (5.66 MB voice = 41:20 m4a, posts 5968/5969)
WINDOW = 1800                  # an announcement must precede its audio by at most 30 min
QA_WINDOW = 86400              # ... but a question is answered by the next audio, sometimes hours later
AUDIO_LINK = re.compile(r'https?://\S*(?:top4top\.net|archive\.org)/\S+\.(?:mp3|m4a|amr|ogg|aac)', re.I)


def is_audio(x):
    return x.get('media_type') in ('audio_file', 'voice_message') or (x.get('mime_type') or '').startswith('audio/')


MIN_VIDEO = 300     # owner 2026-12-04: a lesson posted as a video (e.g. jabrih/6212) is a lesson too; shorter ones are clips


def is_video(x):
    """A video post long enough to be a lesson; its audio is taken from it (fetch_audio.convert drops the picture)."""
    return (x.get('media_type') == 'video_file' or (not x.get('media_type') and (x.get('mime_type') or '').startswith('video/'))) \
        and (x.get('duration_seconds') or 0) >= MIN_VIDEO and (x.get('file_size') or 0) >= 1e6


def is_media(x):
    return is_audio(x) or is_video(x)


def links_of(x):
    t = x.get('text')
    return [] if isinstance(t, str) else [p.get('href') or p.get('text', '') for p in t
                                          if isinstance(p, dict) and p.get('type') in ('link', 'text_link')]


QA_NOISE = re.compile(r'^(?:[\W_]+|و?[أاإ]حسن (?:الله )?[إا]لي(?:كم|ك|كن)|السل\S* عليكم\S*(?: \S*رحم\S*)?(?: \S*ل[لہه]\S*)?(?: \S*برك\S*)?|'
                      r'حياكم الله|بارك الله فيكم|جزاكم الله خيرا|شيخنا(?: الفاضل)?|يا شيخ(?:نا)?|فضيلة الشيخ|سؤالي|'
                      r'سائل(?:ة)? (?:يقول|تقول)|يقول|تقول|سـ?/|س/)\s*')


def announcement(t):
    """Book, Hijri date and stated length from a 'تم التسجيل' style post."""
    c = clean(t)
    book = ''
    m = re.search(r'(?:شرح|كتاب)\s*(?:كتاب)?\s*[:\-]?\s*[\(\[]\s*([^\)\]]{3,80})[\)\]]', c)
    if m:
        book = re.sub(r'\s*-\s*', ' ', m.group(1)).strip(' -')
    elif re.search(r'خطب', c):
        m = re.search(r'خطبة الجمعة\s*([^\n]{0,60})', clean(t.split('\n\n')[0] + ' ' + ' '.join(t.split('\n')[:4])))
        book = 'خطبة الجمعة'
    d = re.search(r'\(?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*\)?\s*دقيق', c.translate(AR_DIGITS))
    secs = None
    if d:
        a, b, e = int(d.group(1)), int(d.group(2)), d.group(3)
        secs = a * 3600 + b * 60 + int(e) if e else a * 60 + b
    return book, hijri(c), secs, ('تم التسجيل' in c or bool(book))


BOILER = re.compile(r'العلم اشرف|العلم أشرف|اكرم من يمشي|أكرم من يمشي|تم التسجيل|دعوتكم|فضيلة|لفضيلة|الشيخ الوالد|'
                    r'جامع|مسجد|http|موقع|لشهر|اليوم|بعد صلاة|حفظه الله|القنوات|قناة|الدال على الخير|جديد|السلام عليكم|'
                    r'سائل يقول|احسن الله|أحسن الله|^\W*$')


def question(t):
    """The question asked in a Q&A post, without greetings, shortened."""
    t = re.split(r'═', t.replace('ﻯ', 'ى').replace('ﻱ', 'ي'))[0]          # the question comes before the separator
    t = re.sub(r'https?://\S+', ' ', t)
    lines = [clean(x).strip(' 【】[]-:.*') for x in t.split('\n')]
    lines = [l for l in lines if l and not re.search(r'^\W*الس\W*\d*\W*ؤال|مجموعة أسئلة|^جواب|رابط|للإستماع|للاستماع|للمشاهدة|'
                                                      r'للتحميل|للإشتراك|للاشتراك|يحيى بن أحمد|حفظه الله', l)]
    body = re.sub(r'\.{2,}', ' ', ' '.join(lines))
    body = re.sub(r'^\d+\s*[_\-.)]?\s+', '', body.strip(' *【】'))
    for _ in range(8):
        body = QA_NOISE.sub('', body).strip()
    body = body.replace('【', '').replace('】', '').strip()
    end = re.search(r'[?؟]', body)
    body = body[:end.start() + 1] if end and end.start() > 10 else body
    return (body[:110].rsplit(' ', 1)[0] + '…') if len(body) > 120 else body


def desc_title(t):
    """A short title from a describing post: Q&A number + question, the book, or its first real line."""
    c = clean(t).translate(AR_DIGITS)
    q = re.search(r'الس\W*\(?\s*(\d{1,3})\s*\)?\W*ؤال', c)
    if q:
        body = question(t)
        return f"السؤال {int(q.group(1))}" + (': ' + body if body else '')
    g = re.search(r'مجموعة أسئلة\W*(\d{1,3})', c)
    if g:
        body = question(re.sub(r'^.*?مجموعة أسئلة\W*\d+\W*', '', t.translate(AR_DIGITS), flags=re.S))
        return f"مجموعة أسئلة {int(g.group(1))}" + (': ' + body if body else '')
    if re.match(r'\W*(?:سـ?/|س/|أحسن الله إليكم|احسن الله اليكم)', c):
        body = question(t)
        if body:
            return body
    sura = re.search(r'سورة\s+[^\s()،,]+(?:\s+(?:من|الآيات|آية)\s+[^()]{0,30}?\d+\s*(?:إلى|الى|-)\s*\d+)?', c.replace('ﻯ', 'ى').replace('إلى', ' إلى '))
    if re.search(r'تلاوة|تلاوه', c) and sura:
        return 'تلاوة ' + re.sub(r'\s+', ' ', sura.group(0)).strip()
    if 'لقاء مع' in c:
        return 'لقاء مع الشيخ' + (' والإجابة على بعض الأسئلة' if re.search(r'الإجابة|الاجابة', c) else '')
    own = caption_title(t)
    if own:
        return own
    book = announcement(t)[0]
    lines = [clean(x).strip(' -:.*#©⇦[](){}【】') for x in (t or '').split('\n')]
    for i, l in enumerate(lines):                       # "عنوان المحاضرة 🔽" then the title on the next line
        if re.search(r'عنوان|بعنوان', l):
            rest = re.sub(r'.*(?:عنوان المحاضرة|عنوان الخطبة|بعنوان)\s*:?', '', l).strip()
            nxt = rest or next((n for n in lines[i + 1:] if len(n) >= 4), '')
            if nxt:
                return (book + ': ' + nxt if book and book not in nxt else nxt)[:160]
    if book:                                            # a lesson in a book: the book name (+ date added later)
        return book
    for l in lines:
        if len(l) >= 6 and not BOILER.search(l):
            return l[:160]
    return ''


def length(x):
    if x.get('duration_seconds'):
        return x['duration_seconds'], True
    if x.get('media_type') == 'voice_message' and x.get('file_size'):
        return x['file_size'] / VOICE_BPS, False
    return None, False


def fits(stated, x):
    got, exact = length(x)
    if stated is None or got is None:
        return True
    tol = max(120, stated * (0.05 if exact else 0.3))
    return abs(stated - got) <= tol


def same_length(a, b):
    """Two files under one post are copies of one lesson only if their lengths agree (a khutbah post
    can describe the khutbah and the prayer after it: two recordings, two lessons)."""
    (x, ex), (y, ey) = length(a), length(b)
    if x is None or y is None:
        return True
    return abs(x - y) <= max(120, max(x, y) * (0.05 if ex and ey else 0.3))


SPEAKER = re.compile(r'(فضيلة|الشيخ|الوالد|يحيى|يحي|بن|أحمد|احمد|الجابري|حفظه الله)\s*')


def merge_same_title(lessons):
    key = lambda l: re.sub(r'[^\u0621-\u064A0-9٠-٩]', '', SPEAKER.sub('', l['title']))
    out, seen = [], {}
    for l in sorted(lessons, key=lambda l: l['date']):
        k = key(l)
        o = seen.get(k)
        if len(k) >= 12 and o and l['title'] != MG_GENERIC and abs((datetime.fromisoformat(l['date']) - datetime.fromisoformat(o['date'])).days) <= 2 \
                and o['duration_min'] and l['duration_min'] \
                and abs(o['duration_min'] - l['duration_min']) <= max(2, 0.3 * max(o['duration_min'], l['duration_min'])):
            a, b = (o, l) if (o['kind'] == 'audio_file', o['duration_exact']) >= (l['kind'] == 'audio_file', l['duration_exact']) else (l, o)
            a['posts'] = a['posts'] + b['posts']
            a['alt_copy'] = b['id']
            a['africa'] = a.get('africa') or b.get('africa', '')
            if a is l:
                out[out.index(o)] = l; seen[k] = l
            continue
        seen[k] = l; out.append(l)
    return out


def same_subject(a, b):
    """Titles that do not contradict each other: one is empty, or they share a word (jabiri/4325, another speaker's
    video, is as long as an unrelated lesson of the Sheikh's)."""
    w = lambda l: set(re.findall(r'[\u0621-\u064A]{3,}', clean(SPEAKER.sub('', l['title']))))  # noqa: E731
    return not w(a) or not w(b) or bool(w(a) & w(b))


def merge_video_copies(lessons):
    """A video post is dropped when the same recording is already a lesson: an audio of the same length (within 15 s)
    within 2 days, or the other channel's copy of the video (within 5 s; the channels re-encode, so sizes differ)."""
    day = lambda l: datetime.fromisoformat(l['date'])  # noqa: E731
    order = lambda l: (l['kind'] == 'video_file', CHANNELS.index(l['id'].rsplit('-', 1)[0]), l['date'])  # noqa: E731
    kept = []
    for l in sorted(lessons, key=order):
        o = None
        if l['kind'] == 'video_file' and l['duration_min']:
            o = next((k for k in kept if k['duration_min'] and abs((day(k) - day(l)).days) <= 2
                      and abs(k['duration_min'] - l['duration_min']) * 60 <= (5 if k['kind'] == 'video_file' else 15)
                      and same_subject(k, l)), None)
        if o:
            o['posts'] = o['posts'] + l['posts']; o.setdefault('alt_copy', l['id']); o['africa'] = o.get('africa') or l.get('africa', '')
            if not o['title'] and l['title']:
                o['title'], o['title_source'] = l['title'], l['title_source']
                o['flags'] = [f for f in o['flags'] if f != 'no title']
            continue
        kept.append(l)
    return kept


def apply_indexes(lessons):
    """The channels' own index posts (tools/channel_indexes.py) decide the series and the number of every recording they list;
    the lectures index also gives the lecture's title. A flag for another speaker stays: an index does not vouch for that."""
    from channel_indexes import index_map
    im, meta = index_map(CHANNELS), {sid: (t, sec) for sid, t, sec, _ in SERIES}
    for l in lessons:
        hit = next((im[p] for p in l['posts'] if p in im), None)
        if not hit or hit[0] not in meta:
            continue
        sid, pos, label = hit
        l['index'] = {'series': sid, 'number': pos, 'label': label}
        if l['series'] != sid:
            l['series_before_index'] = l['series']
        l['series'], (l['series_title'], l['section']) = sid, meta[sid]
        l['lesson_number'] = pos
        if sid == 'lectures':
            t = clean(re.sub(r'^\s*\d{1,3}\s*-\s*', '', label)).strip(' .')
            if len(re.findall(r'[\u0621-\u064A]{2,}', t)) >= 2:
                l['title'], l['title_source'] = t, 'index'
        l['flags'] = [f for f in l['flags'] if f not in ('no title', 'no series', 'short', 'description length mismatch')]


# series whose lessons are numbered (a book read lesson by lesson); a course (dawrat), the lectures index and Madagascar are not
UNNUMBERED = {'lectures', 'misc', 'dawrat', 'madagascar', 'juz-amma', 'khawarij', 'fatawa', 'khutab', 'sira', 'fr', ''}


def merge_copies(lessons):
    """Re-posted copies of one lesson (the second recordings channel re-uploads the first channel's files, the official channel
    posts the same session as a voice note, «مرئي …» is the video of an audio): same series, same number, same length (±5 %,
    or one length unknown) -> one lesson, the earliest post first. Different lengths are a new teaching of the book: kept."""
    groups, out = collections.defaultdict(list), []
    for l in sorted(lessons, key=lambda l: l['date']):
        n = l.get('lesson_number')
        if not n or l['series'] in UNNUMBERED or l['flags']:
            out.append(l); continue
        twin = None
        for o in groups[(l['series'], n)]:
            a, b = o.get('duration_min'), l.get('duration_min')
            if not a or not b or abs(a - b) <= 0.05 * max(a, b) or re.match(r'\s*مرئي', l['title']):
                twin = o; break
        if twin:
            twin['posts'] += [p for p in l['posts'] if p not in twin['posts']]
            twin.setdefault('copies', []).append(l['id'])
            twin['africa'] = twin.get('africa') or l.get('africa', '')
            if not twin.get('duration_min') and l.get('duration_min'):
                twin['duration_min'], twin['duration_exact'] = l['duration_min'], l['duration_exact']
            if l.get('index') and not twin.get('index'):
                twin['index'] = l['index']
            continue
        groups[(l['series'], n)].append(l); out.append(l)
    return out


def hijri_year(iso):
    """Approximate Hijri year of a Gregorian date (tabular calendar; only used to label a teaching of a book)."""
    d = datetime.fromisoformat(iso[:10])
    jd = d.toordinal() + 1721424.5 - 1948439.5
    return int((30 * jd + 10646) // 10631)


AR_IND = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def split_cycles(lessons):
    """A book taught more than once (القواعد الأربع in 1444, 1446 and 1447 …): when a number repeats in a series, its lessons are
    split into one series per teaching, in date order; a teaching starts at a lesson numbered 1 or 2 whose number the current
    teaching already has. The first teaching keeps the series id (and its links), the next ones get <id>-2, <id>-3 …; every
    teaching's title ends with the Hijri year it began."""
    by = collections.defaultdict(list)
    for l in lessons:
        # a lesson an index places keeps its series: the index's numbering is the book's (re-posts share it)
        if not l['flags'] and l['series'] not in UNNUMBERED and not l.get('index'):
            by[l['series']].append(l)
    for sid, ls in by.items():
        ls.sort(key=lambda l: (l['date'], l.get('lesson_number') or 0))
        cycles, seen, last = [[]], set(), None
        for l in ls:
            n = l.get('lesson_number')
            # a new teaching: lesson 1 or 2 again, or after half a year without a lesson of the book
            gap = last and (datetime.fromisoformat(l['date'][:10]) - datetime.fromisoformat(last[:10])).days > 180
            if n and n <= 2 and seen and (n in seen or gap):
                cycles.append([]); seen = set()
            cycles[-1].append(l)
            if n: seen.add(n)
            last = l['date']
        if len(cycles) < 2:
            continue
        base = next(t for s2, t, sec, _ in SERIES if s2 == sid)
        for k, c in enumerate(cycles):
            year = hijri_year(next((l for l in c if l.get('lesson_number')), c[0])['date'])
            for l in c:
                l['series'] = sid if k == 0 else f'{sid}-{k + 1}'
                l['series_title'] = f"{base} ({str(year).translate(AR_IND)}هـ)"


def link_post(x, ch):
    """A text post whose answer/recording is a link to an audio file elsewhere: a lesson whose own post is the description."""
    t = text_of(x)
    y = {k: x[k] for k in ('id', 'date', 'date_unixtime')}
    y.update(_ch=ch, _t='', _link=next(u for u in links_of(x) if AUDIO_LINK.match(u)),
             _ann=(f"{ch}/{x['id']}", t, announcement(t), True) if desc_title(t) else None)
    return y


def load_messages(ch, root=None):
    """The channel's posts, oldest first: from <root>/<ch>.jsonl (header line first) or a Telegram Desktop <root>/<ch>/result.json."""
    root = root or ROOT
    if os.path.exists(f'{root}/{ch}/result.json'):
        return json.load(open(f'{root}/{ch}/result.json', encoding='utf-8'))['messages']
    if os.path.exists(f'{root}/{ch}.jsonl'):
        with open(f'{root}/{ch}.jsonl', encoding='utf-8') as f:
            return [m for m in map(json.loads, f) if 'channel' not in m]
    return None


def main():
    posts = []
    loaded = {ch: load_messages(ch) for ch in CHANNELS}
    channels = [ch for ch in CHANNELS if loaded[ch] is not None]
    for ch in channels:
        msgs = loaded[ch]
        prev_text = None
        for x in msgs:
            if x.get('type') != 'message':
                continue
            if not is_media(x):
                if text_of(x).strip() and not x.get('file'):
                    prev_text = x
                    if ch == QA_CHANNEL and any(AUDIO_LINK.match(u) for u in links_of(x)):
                        posts.append(link_post(x, ch))      # the answer is a link in the post itself
                continue
            x['_ch'], x['_t'] = ch, text_of(x)
            # the post just before an audio often describes it ("تم التسجيل ..."); keep it if the
            # stated length in it matches the clip
            x['_ann'] = None
            window = QA_WINDOW if ch == QA_CHANNEL and re.search(r'ؤال|ؤَالُ|مجموعة أسئلة', text_of(prev_text or {'text': ''})) else WINDOW
            if prev_text and int(x['date_unixtime']) - int(prev_text['date_unixtime']) <= window \
                    and desc_title(text_of(prev_text)):
                info = announcement(text_of(prev_text))
                x['_ann'] = (f"{ch}/{prev_text['id']}", text_of(prev_text), info, fits(info[2], x))
            posts.append(x)
            if ch == QA_CHANNEL:
                prev_text = None                              # one question per answer
        # an audio with no description before it may be described by the post right after it
    by_id = {(p['_ch'], p['id']): p for p in posts}
    for ch in channels:
        msgs = loaded[ch]
        last_audio = None
        for x in msgs:
            if x.get('type') != 'message':
                continue
            if is_media(x):
                last_audio = by_id[(ch, x['id'])]
                continue
            t = text_of(x)
            if last_audio and not last_audio['_ann'] and t.strip() and not x.get('file') \
                    and int(x['date_unixtime']) - int(last_audio['date_unixtime']) <= 600 and desc_title(t):
                info = announcement(t)
                last_audio['_ann'] = (f"{ch}/{x['id']}", t, info, fits(info[2], last_audio))
            last_audio = None

    # 1) same file (size + duration) posted more than once
    groups = collections.OrderedDict()
    for x in posts:
        groups.setdefault(x.get('_link') or (x.get('file_size'), x.get('duration_seconds')), []).append(x)
    groups = list(groups.values())
    # 2) different files described by the same announcement (voice note + m4a of one lesson)
    parent = list(range(len(groups)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    by_ann = {}
    for i, g in enumerate(groups):
        for x in g:
            if x['_ann'] and x['_ann'][3] and x['_ann'][2][3] and len(clean(x['_ann'][1])) > 60:
                key = clean(x['_ann'][1])
                if key in by_ann and same_length(g[0], groups[by_ann[key]][0]):
                    parent[find(i)] = find(by_ann[key])
                else:
                    by_ann[key] = i
    merged = collections.OrderedDict()
    for i, g in enumerate(groups):
        merged.setdefault(find(i), []).extend(g)

    lessons = []
    for g in merged.values():
        # primary copy: a real audio file with a known length beats a voice note; then the official channel
        g.sort(key=lambda x: (x.get('media_type') != 'audio_file', is_video(x), not x.get('duration_seconds'), bool(x.get('_link')),
                              CHANNELS.index(x['_ch']), int(x['date_unixtime'])))
        main_post = g[0]
        dur, exact = length(main_post)
        size = main_post.get('file_size')
        caps = [x['_t'] for x in g if x['_t'].strip()]     # caption_title() skips the channel's boilerplate lines
        names = [x.get('file_name') for x in g if x.get('file_name')]
        anns = [x['_ann'] for x in g if x['_ann']]
        good_ann = next((a for a in anns if a[3]), None)
        title, source, cut = '', '', False      # cut: the title is a file name the uploader shortened, so trust the post
        for c in caps:
            title = desc_title(c) if re.search(r'الس\W*\(?\s*\d{1,3}\s*\)?\W*ؤال|مجموعة أسئلة', clean(c)) else caption_title(c)
            if title:
                source = 'caption'; break
        if not title:
            for n in names:
                t2 = name_title(n)
                if t2 and CUT_NAME.search(n) and len(t2) <= 18 and good_ann:
                    continue          # «التعليق على الف-AudioConverter.amr»: the uploader cut the name, the post says more
                if t2:
                    title, source, cut = t2, 'file name', bool(CUT_NAME.search(n)); break
        if not title and good_ann:
            title = desc_title(good_ann[1])
            hd0 = good_ann[2][1]
            if title and hd0 and hd0.split('-')[0] not in title.translate(AR_DIGITS):
                title += ' ' + hd0.replace('-', '/')
            source = 'description post' if title else ''
        blob = clean(' '.join(caps + [n or '' for n in names] + ([good_ann[1]] if good_ann else [])))
        tb = clean(title)
        series = ('', '', '') if cut else next(((sid, t, sec) for sid, t, sec, rx in SERIES_RE   # the title names the book
                       if rx.search(tb) or rx.search(tb.replace(' ', ''))), ('', '', ''))
        if not series[0]:                                                                   # ... else the post around it
            series = next(((sid, t, sec) for sid, t, sec, rx in SERIES_RE
                           if rx.search(blob) or rx.search(blob.replace(' ', ''))), ('', '', ''))
        if not series[0] and title:
            series = ('misc', 'دروس ومحاضرات متفرقة', 'lectures')     # titled one-offs: publish, no review
        qa = bool(re.search(r'الس\W*\(?\s*\d{1,3}\s*\)?\W*ؤال|مجموعة أسئلة', clean(' '.join(caps))))
        if re.match(r'السؤال |مجموعة أسئلة ', title) or (main_post['_ch'] == QA_CHANNEL and title and (qa or series[0] in ('misc', ''))):
            series = next((sid, t, sec) for sid, t, sec, rx in SERIES_RE if sid == 'fatawa')
        fwd = sorted({x.get('forwarded_from') for x in g if x.get('forwarded_from')} - SHEIKH_CHANNELS)
        sheikh = bool(re.search(r'المحيميد|المحيمد|المُحَيميد', blob))
        weak = series[0] in ('misc', 'lectures', 'fatawa', '')
        others = [s for s in OTHER_SCHOLARS if s in blob] if (weak and not sheikh) else []
        if sheikh: fwd = []
        flags = []
        if dur and dur < MIN_VIDEO: flags.append('short')   # voice notes to the group, «بث مباشر الآن», answers of a minute: not lessons
        if not title: flags.append('no title')
        if fwd: flags.append('forwarded from ' + ' / '.join(fwd))
        if others: flags.append('mentions ' + ' / '.join(others))
        if not series[0]: flags.append('no series')
        if anns and not good_ann and not title: flags.append('description length mismatch')
        if title and series[1] and len(re.findall(r'[\u0621-\u064A]{3,}', title)) <= 1:
            title = series[1] + ' ' + title            # a bare date as title: prefix the series name
        tag = main_post.get('title') or ''          # the audio file's own title tag (the recorder app's)
        hd = hijri(blob) or (good_ann[2][1] if good_ann else '')
        lessons.append({
            'id': f"{main_post['_ch']}-{main_post['id']}",
            'title': title, 'title_source': source,
            'series': series[0], 'series_title': series[1], 'section': series[2],
            'lesson_number': lesson_no(blob), 'hijri': hd,
            'date': main_post['date'][:10],
            'duration_min': round(dur / 60, 1) if dur else None,
            'duration_exact': exact,
            'stated_min': round(good_ann[2][2] / 60, 1) if good_ann and good_ann[2][2] else None,
            'size_mb': round(size / 1e6, 1) if size else None,
            'tag': tag, 'recorded': tag_date(tag, main_post['date'][:10]),
            'kind': main_post.get('media_type') or ('link' if main_post.get('_link') else 'audio_file'),
            'file_name': main_post.get('file_name') or '',
            'posts': [f"https://t.me/{x['_ch']}/{x['id']}" for x in g],
            'description_post': f"https://t.me/{good_ann[0]}" if good_ann else '',
            'have_file': not str(main_post.get('file', '')).startswith('('),
            'flags': flags,
            'caption': caps[0][:300] if caps else (good_ann[1][:300] if good_ann else ''),
            'africa': africa_place(blob + ' ' + clean(tag)),
        })
    lessons = merge_video_copies(merge_same_title(lessons))
    apply_indexes(lessons)
    lessons = merge_copies(lessons)
    split_cycles(lessons)
    # Madagascar lessons all carry the same caption: name them by their audio title tag where it names the lesson. After the
    # merges, so the lesson ids (and their pages) stay as they are. Telegram cuts long tags: a tag whose last word appears
    # nowhere in the channels' posts was cut, and is not used.
    vocab = set(re.findall(r'[ء-ي]+', clean(' '.join(x['_t'] for x in posts))))
    for l in lessons:
        if l['series'] == 'madagascar' and l['title'] == MG_GENERIC:
            t = tag_title(l.get('tag'))
            last = (re.findall(r'[ء-ي]+', t) or [''])[-1]
            if t and last in vocab:
                l['title'] = t
    lessons.sort(key=lambda l: l['date'])
    json.dump(lessons, open(f'{ROOT}/lessons.json', 'w'), ensure_ascii=False, indent=1)
    return posts, lessons


if __name__ == '__main__':
    posts, lessons = main()
    c = collections.Counter(l['series'] or '(none)' for l in lessons)
    print('posts', len(posts), 'unique lessons', len(lessons))
    print('hours', round(sum(l['duration_min'] or 0 for l in lessons) / 60), 'GB', round(sum(l['size_mb'] or 0 for l in lessons) / 1e3, 1))
    print(c.most_common())
    print('title sources', collections.Counter(l['title_source'] or '(none)' for l in lessons))
    print('flags', collections.Counter(f.split(' ')[0] + ' ' + f.split(' ')[1] if ' ' in f else f for l in lessons for f in l['flags']))
    print('with hijri', sum(1 for l in lessons if l['hijri']), 'with number', sum(1 for l in lessons if l['lesson_number']))
