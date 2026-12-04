#!/usr/bin/env python3
"""Lists published lessons that share one audio file (same sha256 in site/data/media.json), i.e. the same recording on two pages.
Run after a Telegram catch-up and fetch_audio.py. Hide the extra copy in data/telegram_overrides.json with
{"publish": false, "same_as": "<id kept>", "note": ...}; the build then sends its old link to the kept lesson.
Exit code 1 when any are found (use --report to always exit 0)."""
import json, os, sys, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lib = json.load(open(os.path.join(ROOT, 'site/data/library.json'), encoding='utf-8'))
media = json.load(open(os.path.join(ROOT, 'site/data/media.json'), encoding='utf-8'))
groups = collections.defaultdict(list)
for l in lib['lessons']:
    m = media.get(l.get('tg') or '')
    if isinstance(m, dict) and m.get('sha256'):
        groups[m['sha256']].append(l)
dups = [g for g in groups.values() if len(g) > 1]
for g in dups:
    print('same audio:')
    for l in sorted(g, key=lambda l: (l['date'], l['id'])):
        print(f"  {l['id']:<18} {l['date']}  [{l['series']}]  {l['title']}")
print(f"{len(dups)} recording(s) published more than once")
sys.exit(1 if dups and '--report' not in sys.argv else 0)
