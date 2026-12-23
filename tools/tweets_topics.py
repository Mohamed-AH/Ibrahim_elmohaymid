"""(From the sheikhmaher site, with a topic for the Sheikh's da'wah in Africa.)
Suggest one or two topics for each of the Sheikh's own tweets (retweets are skipped).

Usage:  python3 -I tools/tweets_topics.py
Reads tweets/collected/<year>.json and writes tweets/topics.json:
  {"topics": [{"key": ..., "t": ...}, ...], "tags": {"<tweet id>": ["key", ...]}}
These are suggestions only: the review desk shows them under each tweet, the Sheikh confirms or changes
them, and only his choice goes to the site. To add a topic, add it to TOPICS below and re-run.
Matching ignores diacritics and the different forms of alif, yaa and taa marbuta.
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# key, title, [(pattern, weight)]  — patterns are matched against normalized text (see norm)
TOPICS = [
    ('aqeedah', 'العقيدة والتوحيد', [
        (r'توحيد|عقيد|الشرك|شركي|مشرك|الاسماء والصفات|صفات الله|اسماء الله|الاستواء|استوي علي العرش|القدر|الايمان بالله|نواقض|الطاغوت|القبور|الاولياء|الاستغاثه|التوسل|السحر|التمائم', 3),
        (r'بدعه|البدع|مبتدع|الاشاعره|المعتزله|الجهميه|الصوفيه|الرافضه|الشيعه|الموالد|المولد', 2),
        (r'العرش|الرؤيه|الكفر|كافر|ايمان', 1)]),
    ('hadith', 'السنة والحديث', [
        (r'صحيح البخاري|رواه البخاري|اخرجه البخاري|صحيح مسلم|رواه مسلم|اخرجه مسلم|متفق عليه|رواه ابو داود|رواه الترمذي|رواه النسائي|رواه ابن ماجه|رواه احمد|مسند احمد|سنن ', 3),
        (r'حديث|احاديث|الحديث|اسناد|سند|صححه|ضعفه|ضعيف|موضوع|مصطلح|الالباني|السنه النبويه|اتباع السنه|سنه النبي', 2),
        (r'قال رسول الله|قال النبي|عن النبي|النبي صلي الله عليه وسلم|رسول الله صلي الله عليه وسلم|ﷺ', 1)]),
    ('fiqh', 'الفقه والأحكام', [
        (r'يجوز|لا يجوز|ما حكم|حكم ال|يحرم|محرم شرعا|مكروه|مستحب|واجب|فرض|سنه مؤكده|الفتوي|فتوي|فقه|الفقهاء|مذهب|الحنابله|الشافعيه|المالكيه|الحنفيه', 3),
        (r'الصلاه|الوضوء|الطهاره|الغسل|التيمم|الزكاه|الصيام|الصوم|الحج|العمره|الطواف|السعي|الاحرام|البيع|الربا|النكاح|الطلاق|الميراث|الاضحيه|الذبيحه|الجمعه|الجماعه|الاذان|القصر|الجمع بين', 2)]),
    ('quran', 'القرآن والتفسير', [
        (r'تفسير|المفسرين|ابن كثير|الطبري|السعدي|القرطبي|التدبر|تدبر', 3),
        (r'قوله تعالي|قال تعالي|القران|سوره|الايه|آيه|ايات|التلاوه|تلاوه|حفظ القران|تجويد', 2)]),
    ('manhaj', 'المنهج والردود', [
        (r'منهج|المنهج|السلفيه|السلفي|السلف الصالح|منهج السلف|الحزبي|الحزبيه|الاخوان|الاخواني|القطبي|السروري|الخوارج|الخارجي|التكفير|التكفيري|الحدادي|الحداديه|داعش|القاعده|الجرح والتعديل|التبديع|الرد علي|ردود', 3),
        (r'اهل البدع|اهل السنه|المميعه|التمييع|الهجر|التحذير من|الدعاه|جماعه التبليغ', 2)]),
    ('rulers', 'ولاة الأمر والوطن', [
        (r'ولي الامر|ولاه الامر|ولي امر|السمع والطاعه|طاعه ولي|خادم الحرمين|الملك سلمان|الملك عبدالله|ولي العهد|محمد بن سلمان|الدوله السعوديه|المملكه العربيه|بلاد الحرمين|الوطن|الخروج علي|المظاهرات|الثورات|الثوره|الاعتصام', 3),
        (r'الفتن|الفتنه|الامن|الجنود|المرابطين|الحد الجنوبي|الحوثي|الامام', 1)]),
    ('raqaiq', 'الرقائق والتزكية', [
        (r'القلب|القلوب|الاخلاص|التوبه|الاستغفار|الذكر|اذكار|الدعاء|ادعيه|الموت|القبر|الاخره|الجنه|النار|الخشوع|الزهد|الدنيا|الخوف من الله|الرجاء|محاسبه النفس|الرياء|التقوي|المعاصي|الذنوب', 2)]),
    ('akhlaq', 'الأخلاق والآداب', [
        (r'الاخلاق|خلق|الادب|آداب|بر الوالدين|الوالدين|صله الرحم|الجار|الصدق|الكذب|الغيبه|النميمه|الحلم|الغضب|الصبر|التواضع|الكبر|الحياء|حفظ اللسان|اللسان|الاحسان|الرفق|الزوجه|الزوج|الاولاد|تربيه', 2)]),
    ('seasons', 'رمضان والمناسبات', [
        (r'رمضان|ليله القدر|العشر الاواخر|التراويح|القيام|زكاه الفطر|العيد|عيد الفطر|عيد الاضحي|عرفه|يوم عرفه|عشر ذي الحجه|ذي الحجه|عاشوراء|محرم|شعبان|النصف من شعبان|المولد النبوي|راس السنه|الكريسمس', 3)]),
    ('dawah', 'الدعوة في أفريقيا', [
        (r'افريقيا|افريقي|مدغشقر|ملغاشي|السنغال|داكار|موريتانيا|نواكشوط|غينيا|النيجر|تشاد|جامبيا|غامبيا|نيجيريا|ساحل العاج|بوركينا|الكاميرون|توجو|بنين|الجزاير|المهاجرين والانصار', 3),
        (r'الدعوه الي الله|الدعوه الي التوحيد|رحله دعويه|الرحله الدعويه|المسلمين الجدد|دخلوا في الاسلام', 2)]),
    ('lessons', 'دروس ومحاضرات', [
        (r'درس|الدرس|دروس|محاضره|المحاضره|دوره علميه|الدوره|بث مباشر|البث|مباشر|يبث|سيلقي|يلقي|بمشيئه الله|باذن الله تعالي يقام|مسجد|جامع|youtu|youtube|يوتيوب|تيليجرام|telegram|رابط|الاستماع|تسجيل|صوتي|mixlr|زووم|zoom', 2),
        (r'شرح كتاب|شرح متن|كتاب ', 1)]),
]
TITLE = {k: t for k, t, _ in TOPICS}
RX = [(k, [(re.compile(p), w) for p, w in pats]) for k, _, pats in TOPICS]

def norm(s):
    s = re.sub(r'[\u064B-\u065F\u0670\u0640]', '', s)           # diacritics, tatweel
    s = re.sub('[إأآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    s = re.sub(r'https?://\S+', lambda m: ' ' + m.group(0).lower() + ' ', s)
    return re.sub(r'@\w+', ' ', s)                                  # mentions say who, not what

def suggest(text):
    n, scores = norm(text), {}
    for k, pats in RX:
        sc = sum(w * len(rx.findall(n)) for rx, w in pats)
        if sc: scores[k] = sc
    if not scores: return []
    top = sorted(scores.items(), key=lambda kv: -kv[1])
    out = [top[0][0]]
    if len(top) > 1 and top[1][1] >= max(2, top[0][1] * .6): out.append(top[1][0])
    return out

def main():
    tags, total = {}, 0
    for f in sorted(glob.glob(os.path.join(ROOT, 'tweets', 'collected', '[0-9]*.json'))):
        for t in json.load(open(f, encoding='utf-8')):
            if t['kind'] == 'retweet': continue
            total += 1
            s = suggest(t['text'])
            if s: tags[t['id']] = s
    out = {'topics': [{'key': k, 't': t} for k, t, _ in TOPICS], 'tags': tags}
    with open(os.path.join(ROOT, 'tweets', 'topics.json'), 'w', encoding='utf-8') as fh:
        fh.write('{"topics":' + json.dumps(out['topics'], ensure_ascii=False) + ',\n"tags":{\n'
                 + ',\n'.join(f'"{i}":{json.dumps(v)}' for i, v in sorted(tags.items())) + '\n}}\n')
    from collections import Counter
    c = Counter(k for v in tags.values() for k in v)
    print(f'{total} own tweets, {len(tags)} with a suggested topic, {total - len(tags)} without')
    for k, n in c.most_common(): print(f'  {n:5} {TITLE[k]}')

if __name__ == '__main__':
    main()
