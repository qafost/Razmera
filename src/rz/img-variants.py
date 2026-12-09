#!/usr/bin/env python3
"""
RAZMERA — variants للصور.

بيولّد نسخة 400px من كل صورة منتج (assets/products/*.webp) ويكتب
assets/products/manifest.js فيه الصور اللي ليها نسخة صغيرة.

الكارت بيستخدم srcset بس لو الصورة في الـ manifest، فمنتج جديد
من غير نسخة صغيرة بيفضل على الصورة الكبيرة — مستحيل يطلع 404.
"""
import json
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PDIR = os.path.join(ROOT, 'assets', 'products')
OUT = os.path.join(PDIR, 'manifest.js')
W = 400
Q = 75


def main():
    if not os.path.isdir(PDIR):
        return 0
    names = sorted(f for f in os.listdir(PDIR)
                   if f.lower().endswith('.webp') and '@' not in f)
    made = 0
    widths = {}
    for f in names:
        src = os.path.join(PDIR, f)
        dst = os.path.join(PDIR, f[:-5] + '@400.webp')
        with Image.open(src) as im:
            w, h = im.size
            if w <= W:
                continue
            nh = max(1, round(h * W / w))
            stale = (not os.path.exists(dst)) or os.path.getmtime(dst) < os.path.getmtime(src)
            if stale:
                im.convert('RGB').resize((W, nh), Image.LANCZOS).save(
                    dst, 'WEBP', quality=Q, method=6)
                made += 1
        widths[f[:-5]] = w

    pairs = ','.join('%s:%d' % (json.dumps(k), widths[k]) for k in sorted(widths))
    js = (
        "window.RZ_IMG=(function(){var V={" + pairs + "};\n"
        "var SIZES='(max-width:760px) 47vw, 300px';\n"
        "function attr(url){if(!url)return '';try{"
        "var u=String(url).split('?')[0];"
        "if(/[\"'<>]/.test(u))return '';"
        "if(!/\\.webp$/i.test(u))return '';"
        "var i=u.lastIndexOf('/');var base=i>=0?u.slice(i+1):u;"
        "var key=base.slice(0,-5);var w=V[key];if(!w)return '';"
        "var small=u.slice(0,u.length-5)+'@400.webp';"
        "return ' srcset=\"'+small+' 400w, '+u+' '+w+'w\" sizes=\"'+SIZES+'\"';"
        "}catch(e){return ''}}\n"
        "return {attr:attr,sizes:SIZES};})();\n"
    )
    old = None
    if os.path.exists(OUT):
        with open(OUT, encoding='utf-8') as fh:
            old = fh.read()
    if old != js:
        with open(OUT, 'w', encoding='utf-8') as fh:
            fh.write(js)
    print('variants: %d new, %d images in manifest' % (made, len(widths)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
