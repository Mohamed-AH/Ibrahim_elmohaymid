"""(From the sheikhmaher site; a post with a picture or video is never dropped for being short.)
Score the Sheikh's own tweets and sort them into groups, so he doesn't have to read all of them.

Usage:  python3 -I tools/tweets_score.py      (after tools/tweets_merge.py and tools/tweets_topics.py)
Writes tweets/scores.json: {"<id>": [group, score, sensitive, year]} for every tweet that isn't a retweet.
  group     "featured"  the best ~15%, shown first on the site
            "archive"   published and searchable
            "reply"     short replies («آمين», «جزاك الله») — not published
            "announce"  lesson and broadcast announcements — not published
  score     length, original vs reply, quotes of Quran / hadith / scholars, has a topic, engagement within its year
  sensitive names a group, a person or politics; the review desk lets the Sheikh find these first
"""
import bisect, glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEATURED_SHARE = .15

def norm(s):
    s = re.sub(r'[\u064B-\u065F\u0670\u0640]', '', s)
    return re.sub('[إأآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')

SHORT = re.compile(r'^(امين|آمين|اللهم امين|جزاك الله|جزاكم الله|بارك الله|وفيك بارك|وفيكم بارك|حياك الله|حياكم الله|شكرا|احسن الله|وعليكم السلام|نعم|صحيح|صدقت|ابشر|الله يحفظك|حفظك الله|وانت كذلك|ماشاء الله|ما شاء الله|اللهم|نسال الله|الحمد لله)')
ANNOUNCE = re.compile(r'الليله|اليوم|غدا|بعد صلاه|بمشيئه الله|يسرني|حياكم الله|ينقل|مباشر|البث|رابط|سيكون')
CITES = re.compile(r'قال تعالي|قوله تعالي|قال رسول الله|قال النبي|رواه|اخرجه|متفق عليه|قال ابن|قال شيخ الاسلام|قال الامام|قال الشافعي|قال احمد|قال مالك|ابن القيم|ابن تيميه|ابن باز|ابن عثيمين|الالباني')
SENSITIVE = re.compile(r'الهالك|صحيفه|الافك|الالحاد|الملحد|عميل|المجوس|الصهاينه|رساله ل|الاخوان|اخواني|الخوارج|حزبي|سروري|قطبي|الحدادي|ولي الامر|ولاه الامر|الملك|ولي العهد|الحوثي|ايران|قطر|تركيا|حماس|داعش|الرافضه|الرافضي|العوده|القرضاوي|يحذر|احذروا|المبتدع|فلان|الشيخ [^\s]+ [^\s]+')

def main():
    tags = json.load(open(os.path.join(ROOT, 'tweets', 'topics.json'), encoding='utf-8'))['tags']
    own = [t for f in sorted(glob.glob(os.path.join(ROOT, 'tweets', 'collected', '[0-9]*.json')))
           for t in json.load(open(f, encoding='utf-8')) if t['kind'] != 'retweet']
    eng = {}
    for t in own: eng.setdefault(t['date'][:4], []).append(t['likes'] + 2 * t['retweets'])
    for v in eng.values(): v.sort()
    out, cands = {}, []
    for t in own:
        raw = t['text']; clean = re.sub(r'@\w+|https?://\S+', '', raw).strip(); n = norm(clean); L = len(clean)
        sens = 1 if SENSITIVE.search(n) else 0
        has_media = bool(t.get('media'))
        if not has_media and (L < 25 or (SHORT.match(n) and L < 70)): out[t['id']] = ['reply', 0, sens, int(t['date'][:4])]; continue
        if ANNOUNCE.search(n) and not any(m['type'] == 'video' for m in t.get('media', [])) and ('lessons' in tags.get(t['id'], []) or 'youtu' in raw or 't.co' in raw): out[t['id']] = ['announce', 0, sens, int(t['date'][:4])]; continue
        a = eng[t['date'][:4]]
        s = (min(L, 280) / 280 * 3 + (1 if has_media else 0) + (1.5 if t['kind'] == 'original' else .5 if t['kind'] == 'quote' else 0)
             + (1.5 if CITES.search(n) else 0) + (1 if t['id'] in tags else 0)
             + 2 * bisect.bisect_left(a, t['likes'] + 2 * t['retweets']) / max(1, len(a)) - (1 if raw.startswith('@') else 0))
        cands.append((s, t['id'])); out[t['id']] = ['archive', round(s, 2), sens, int(t['date'][:4])]
    cands.sort(reverse=True)
    for s, i in cands[:int(len(cands) * FEATURED_SHARE)]: out[i][0] = 'featured'
    with open(os.path.join(ROOT, 'tweets', 'scores.json'), 'w', encoding='utf-8') as fh:
        fh.write('{\n' + ',\n'.join(f'"{i}":{json.dumps(v)}' for i, v in sorted(out.items())) + '\n}\n')
    from collections import Counter
    c = Counter(v[0] for v in out.values())
    print(f"{len(own)} own tweets: {c['featured']} featured, {c['archive']} archive, {c['reply']} short replies, {c['announce']} announcements; "
          f"{sum(v[2] for v in out.values() if v[0] in ('featured', 'archive'))} published ones marked sensitive")

if __name__ == '__main__':
    main()
