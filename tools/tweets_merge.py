"""Merge Apify "Twitter profile scraper" exports of the Sheikh's X account into tweets/collected/<year>.json.
(Same layout as the sheikhmaher site: the review Worker and the build read these files from the repo.)

Usage:  python3 -I tools/tweets_merge.py export1.json [export2.json ...]
        then  python3 -I tools/tweets_topics.py  and  python3 -I tools/tweets_score.py,  and commit tweets/

- Keeps only the Sheikh's own account (ACCOUNT below), dedupes by tweet id and keeps the highest counts.
- Expands t.co links, drops the link to the post's own picture, fixes &amp; and the like, and marks each tweet
  original / reply / retweet / quote ("RT @…" counts as a retweet even when the export says it isn't).
- Keeps the pictures and videos: {"type": "photo", "url"} or {"type": "video", "url": still, "video": mp4 for the site
  (≤ 1.1 Mbit/s), "low": the smallest mp4 (the bot sends it on slow connections), "dur": seconds}. Only X's own media hosts.
- Writes one file per Gregorian year (oldest first) plus tweets/collected/index.json.
Re-running with the same or overlapping exports is safe. Review decisions live in the review Worker's database (D1),
never in these files, so a re-run never undoes a decision.
"""
import html, json, os, re, sys
from datetime import datetime, timezone

ACCOUNT = 'njde8'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tweets', 'collected')
MEDIA_HOST = re.compile(r'^https://(pbs|video)\.twimg\.com/[\w\-./]+(\?[\w=&.-]*)?$')
CTRL = re.compile('[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]')


def parse_date(s):
    try: d = datetime.strptime(s, '%a %b %d %H:%M:%S %z %Y')
    except ValueError: d = datetime.fromisoformat(s.replace('Z', '+00:00'))
    return d.astimezone(timezone.utc)


def ok(u): return u if isinstance(u, str) and MEDIA_HOST.match(u) else ''


def mp4s(v):
    vs = [x for x in (v or {}).get('variants') or [] if (x.get('contentType') or x.get('content_type')) == 'video/mp4' and ok(x.get('url'))]
    return sorted(vs, key=lambda x: int(x.get('bitrate') or 0))


def video(still, v, ms):
    vs = mp4s(v)
    if not vs: return {'type': 'photo', 'url': still}
    site = [x for x in vs if int(x.get('bitrate') or 0) <= 1100000] or vs[:1]
    return {'type': 'video', 'url': still, 'video': site[-1]['url'], 'low': vs[0]['url'], 'dur': round((ms or 0) / 1000)}


def media_of(t):
    out, vids = [], t.get('videos') or []
    em = (t.get('extendedEntities') or {}).get('media') or []
    vi = 0
    for m in em:
        if not isinstance(m, dict) or not ok(m.get('media_url_https')): continue
        still = m['media_url_https']
        if m.get('type') == 'photo': out.append({'type': 'photo', 'url': still}); continue
        info = m.get('video_info') or (vids[vi] if vi < len(vids) else None); vi += 1
        out.append(video(still, info, (m.get('video_info') or {}).get('duration_millis') or (info or {}).get('durationMillis')))
    if not out:   # older rows: media = [still URLs], videos = [{variants}]
        for i, still in enumerate(u for u in t.get('media') or [] if ok(u)):
            v = (vids[i] if i < len(vids) else vids[0] if vids else None) if 'video_thumb' in still else None
            out.append(video(still, v, (v or {}).get('durationMillis')) if v else {'type': 'photo', 'url': still})
    return out[:4]


def clean(t):
    ents = t.get('entities') or {}
    text = t.get('fullText') or t.get('text') or ''
    for u in ents.get('urls') or []:
        if u.get('url') and str(u.get('expanded_url', '')).startswith(('http://', 'https://')): text = text.replace(u['url'], u['expanded_url'])
    em = (t.get('extendedEntities') or {}).get('media') or []
    for m in (ents.get('media') or []) + em:
        if isinstance(m, dict) and m.get('url'): text = text.replace(m['url'], '')
    media = media_of(t)
    if media and not em: text = re.sub(r'\s*https://t\.co/\w+\s*$', '', text)   # older rows: the picture's own link ends the text
    text = re.sub(r'[ \t]+\n', '\n', CTRL.sub('', html.unescape(text))).strip()
    kind = ('retweet' if t.get('isRetweet') or t.get('retweet') or text.startswith('RT @') else 'quote' if t.get('isQuote')
            else 'reply' if t.get('isReply') else 'original')
    out = {'id': str(t['id']), 'date': parse_date(t['createdAt']).strftime('%Y-%m-%dT%H:%M:%SZ'), 'text': text, 'kind': kind,
           'url': f"https://x.com/{ACCOUNT}/status/{t['id']}",
           'likes': t.get('likeCount') or 0, 'retweets': t.get('retweetCount') or 0, 'replies': t.get('replyCount') or 0}
    if kind == 'reply' and t.get('inReplyToUsername'): out['replyTo'] = t['inReplyToUsername']
    if kind == 'quote' and re.fullmatch(r'\d{5,25}', str((t.get('quote') or {}).get('id', ''))): out['quote'] = f"https://x.com/i/status/{t['quote']['id']}"
    tags = [h['text'] for h in ents.get('hashtags') or [] if h.get('text')]
    if tags: out['hashtags'] = tags
    if media: out['media'] = media
    return out


def main(paths):
    if not paths: sys.exit(__doc__)
    store = {}
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f[:4].isdigit() and f.endswith('.json'):
            for t in json.load(open(os.path.join(OUT, f), encoding='utf-8')): store[t['id']] = t
    before, read, other = len(store), 0, 0
    for p in paths:
        for t in json.load(open(p, encoding='utf-8')):
            if t.get('type') != 'tweet' or not re.fullmatch(r'\d{5,25}', str(t.get('id', ''))): continue
            if ((t.get('author') or {}).get('userName') or '').lower() != ACCOUNT: other += 1; continue
            read += 1
            n, old = clean(t), store.get(str(t['id']))
            if old:
                for k in ('likes', 'retweets', 'replies'): n[k] = max(n[k], old.get(k, 0))
                if not n.get('media') and old.get('media'): n['media'] = old['media']
            store[n['id']] = n
    years = {}
    for t in store.values(): years.setdefault(t['date'][:4], []).append(t)
    index = []
    for y, ts in sorted(years.items()):
        ts.sort(key=lambda t: t['date'])
        with open(os.path.join(OUT, f'{y}.json'), 'w', encoding='utf-8') as f:
            f.write('[\n' + ',\n'.join(json.dumps(t, ensure_ascii=False, separators=(',', ':')) for t in ts) + '\n]\n')
        index.append({'year': int(y), 'count': len(ts)})
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f: json.dump({'account': ACCOUNT, 'years': index}, f, indent=1)
    print(f'read {read} tweets ({other} from other accounts skipped); {len(store) - before} new, {len(store)} in total')
    for i in index: print(f"  {i['year']}: {i['count']}")


if __name__ == '__main__':
    main(sys.argv[1:])
