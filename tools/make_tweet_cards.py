"""Link-preview pictures (1200x630) for the tweets pages, in the site's Riwaq look (as site/og/default.png): one for /tweets/
and one per topic, written to site/og/tweets.png and site/og/tweets-<topic>.png. scripts/build.mjs uses them when they exist
(a shared tweet with no picture of its own shows its first topic's). Run from the repo root after the topics change:

    python3 -I tools/make_tweet_cards.py

Uses the site's own fonts (site/fonts/*.woff2). Needs Pillow built with libraqm, for Arabic shaping.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont, features

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if not features.check('raqm'): sys.exit('Pillow needs libraqm for Arabic text')
W, H = 1200, 630
NIGHT, LATTICE, PARCH, INK, BRASS, LINK, PALM, CREAM = '#16224a', (236, 138, 82, 20), '#f3ead9', '#1b1f2e', '#ec8a52', '#a63f17', '#6fcf9f', '#f5eddf'
F = lambda name, size: ImageFont.truetype(os.path.join(ROOT, 'site', 'fonts', name), size, layout_engine=ImageFont.Layout.RAQM)
KUFI = lambda s: F('reem-kufi-arabic-700-normal.woff2', s)
RUQAA = lambda s: F('aref-ruqaa-arabic-700-normal.woff2', s)
NASKH = lambda s: F('noto-naskh-arabic-arabic-400-normal.woff2', s)

def lattice(img):
    o = Image.new('RGBA', img.size); d = ImageDraw.Draw(o)
    for y in range(0, H + 80, 80):
        for x in range(0, W + 80, 80):
            for cx, cy in ((x, y), (x + 40, y + 40)): d.ellipse([cx - 40, cy - 40, cx + 40, cy + 40], outline=LATTICE, width=2)
    img.alpha_composite(o)

def mark(d, x, y, s, color):
    """the site's mark: an arch with a star at its keystone (STAR in site/js/core.js, 40 units wide)"""
    k = s / 40; P = lambda a, b: (x + a * k, y + b * k); w = max(2, round(2.2 * k))
    for (a, r, top) in ((7, 13, 18), (13, 7, 20)):
        L, R = a, 40 - a; d.line([P(L, 37), P(L, top)], fill=color, width=w); d.line([P(R, 37), P(R, top)], fill=color, width=w)
        d.arc([P(20 - r, top - r), P(20 + r, top + r)], 180, 360, fill=color, width=w)
    d.line([P(4, 37), P(36, 37)], fill=color, width=w)
    d.polygon([P(20, 3), P(21.6, 6.4), P(25, 8), P(21.6, 9.6), P(20, 13), P(18.4, 9.6), P(15, 8), P(18.4, 6.4)], fill=color)

def bubble(d, cx, cy, s, color):
    """a speech bubble with three lines (the tweets icon, message-square-text)"""
    w, h = s, s * .78; x0, y0 = cx - w / 2, cy - h / 2
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=s * .12, outline=color, width=max(3, round(s * .06)))
    d.polygon([(x0 + w * .12, y0 + h - 2), (x0 + w * .12, y0 + h + s * .2), (x0 + w * .34, y0 + h - 2)], fill=color)
    for i, f in enumerate((.62, .78, .46)): yy = y0 + h * (.3 + i * .2); d.line([(cx + w * f / 2 - w * .02, yy), (cx - w * f / 2, yy)], fill=color, width=max(3, round(s * .06)))

def rtl(d, x_right, y, text, font, fill): d.text((x_right, y), text, font=font, fill=fill, anchor='ra', direction='rtl')

def card(path, title):
    img = Image.new('RGBA', (W, H), NIGHT); lattice(img); d = ImageDraw.Draw(img)
    # the doorway on the left: parchment under an arch, the tweets icon inside
    L, R, T, B = 80, 380, 120, 520
    for dx, dy, c in ((38, -22, '#7a4a12'), (18, -10, LINK)):   # two arches behind, as the covers of site/og/default.png
        d.rectangle([L + dx, T + dy + 150, R + dx, B + dy], fill=c); d.pieslice([L + dx, T + dy, R + dx, T + dy + 300], 180, 360, fill=c)
    d.rectangle([L, T + 150, R, B], fill=PARCH); d.pieslice([L, T, R, T + 300], 180, 360, fill=PARCH)
    d.arc([L + 22, T + 22, R - 22, T + 278], 180, 360, fill=BRASS, width=3); d.line([(L + 22, T + 150), (L + 22, B - 30)], fill=BRASS, width=3); d.line([(R - 22, T + 150), (R - 22, B - 30)], fill=BRASS, width=3)
    d.rectangle([L + 40, B - 6, R - 40, B], fill=BRASS)
    bubble(d, (L + R) / 2, 330, 120, LINK)
    mark(d, 1030, 90, 66, BRASS)
    rtl(d, 1100, 190, 'تغريدات الشيخ', KUFI(44), BRASS)
    f = KUFI(78 if len(title) < 16 else 62)
    rtl(d, 1100, 255, title, f, CREAM)
    rtl(d, 1100, 380, 'الشيخ الدكتور إبراهيم بن صالح المحيميد', KUFI(38), CREAM)
    rtl(d, 1100, 432, 'حفظه الله ورعاه', RUQAA(34), PALM)
    rtl(d, 1100, 520, 'فائدة كل يوم، مرتبة حسب الموضوع والسنة الهجرية', NASKH(28), '#c6c9dc')
    img.convert('RGB').save(path, optimize=True)
    print(path)

def main():
    topics = json.load(open(os.path.join(ROOT, 'tweets', 'topics.json'), encoding='utf-8'))['topics']
    out = os.path.join(ROOT, 'site', 'og')
    card(os.path.join(out, 'tweets.png'), 'من حسابه على إكس')
    for t in topics:
        if t['key'].isascii() and t['key'].isalpha(): card(os.path.join(out, f"tweets-{t['key']}.png"), t['t'])

if __name__ == '__main__': main()
