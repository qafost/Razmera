#!/usr/bin/env python3
"""يتأكد إن دمج/تنظيم ملفات CSS ما غيّرش أي قاعدة ولا ترتيبها.

الاستخدام:
    python3 tools/css-check.py old/ new/

كل مجلد بيتقرأ ملفاته بترتيب اسم الملف، وبيتقارن:
  • عدد القواعد
  • نص كل قاعدة وترتيبها (بعد شيل التعليقات والمسافات الزيادة)

لو الناتج «IDENTICAL» يبقى الأولويات (cascade) ما اتغيرتش، والفرق البصري المفروض يكون صفر.
"""
import os
import re
import sys


def strip_comments(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def split_rules(css):
    css = re.sub(r'\s+', ' ', strip_comments(css)).strip()
    out, buf, depth = [], '', 0
    for ch in css:
        buf += ch
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                out.append(buf.strip())
                buf = ''
    if buf.strip():
        out.append(buf.strip())
    return out


def rules_of(path):
    files = []
    if os.path.isdir(path):
        for name in sorted(os.listdir(path)):
            if name.endswith('.css'):
                files.append(os.path.join(path, name))
    else:
        files = [path]
    css = ''
    for f in files:
        with open(f, encoding='utf-8') as fh:
            css += fh.read() + '\n'
    return split_rules(css), files


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    a, fa = rules_of(sys.argv[1])
    b, fb = rules_of(sys.argv[2])
    print('قديم: %d ملف، %d قاعدة' % (len(fa), len(a)))
    print('جديد: %d ملف، %d قاعدة' % (len(fb), len(b)))
    if a == b:
        print('IDENTICAL — نفس القواعد بنفس الترتيب، الأولويات ما اتغيرتش.')
        return 0
    print('DIFFERENT — فيه فرق:')
    for i in range(min(len(a), len(b))):
        if a[i] != b[i]:
            print('  أول اختلاف عند القاعدة %d' % i)
            print('    قديم:', a[i][:160])
            print('    جديد:', b[i][:160])
            break
    if len(a) != len(b):
        print('  عدد القواعد مختلف (%d مقابل %d)' % (len(a), len(b)))
    return 1


if __name__ == '__main__':
    sys.exit(main())
