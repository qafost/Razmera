#!/usr/bin/env node
/* بناء واجهة المتجر: كل صفحة = قالب في src/rz/pages بيتجمع من مكونات في
   src/rz/partials، والمخرج هو صفحات الجذر اللي بتتنشر.
   التشغيل: node src/rz/build.mjs */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const P = (n) => readFileSync(join(ROOT, 'src/rz/partials', n + '.html'), 'utf8').trimEnd();

const partials = {
  head: P('head'),
  header: P('header'),
  footer: P('footer'),
  bottombar: P('bottombar'),
};
const START = { search: '', back: P('header-back') };

function header(mode) {
  const start = START[mode || 'back'];
  let h = partials.header.replace('{{START}}', start);
  if (mode === 'search') return h;              /* الرئيسية: اللوجو بيرجع لفوق */
  return h.replace('<a href="#" class="brand" data-home aria-label="RAZMERA — الرئيسية">',
                   '<a href="index.html" class="brand" aria-label="RAZMERA — الرئيسية">');
}

function bottombar(active) {
  let b = partials.bottombar;
  if (!active) return b;
  b = b.replace(new RegExp('(<a class="item")([^>]*data-nav="' + active + '")'),
    (all, a, rest) => '<a class="item active" aria-current="page"' + rest);
  b = b.replace(new RegExp('(<button class="item")([^>]*data-nav="' + active + '")'),
    (all, a, rest) => '<button class="item active"' + rest);
  return b;
}

const files = readdirSync(join(ROOT, 'src/rz/pages')).filter(f => f.endsWith('.html'));
const built = [];
for (const f of files) {
  const src = readFileSync(join(ROOT, 'src/rz/pages', f), 'utf8');
  const m = src.match(/^<!--#page\s*(\{[\s\S]*?\})\s*-->\s*/);
  if (!m) throw new Error('front matter مش موجود: ' + f);
  const meta = JSON.parse(m[1]);
  let body = src.slice(m[0].length);
  body = body
    .replace('<!--#header-->', header(meta.header))
    .replace('<!--#footer-->', meta.footer === false ? '' : partials.footer)
    .replace('<!--#bottombar-->', bottombar(meta.bar));
  const head = partials.head
    .replace('{{TITLE}}', meta.title || 'RAZMERA')
    .replace('{{DESC}}', meta.desc || 'رازميرا — لانجري وهوم وير بخامات مختارة وتفاصيل فاخرة.')
    .replace('{{EXTRA}}', (meta.extra || []).map(l => '  ' + l).join('\n'))
    .replace('{{CSS}}', (meta.css4 ? '<link rel="stylesheet" href="css/rz4.css?v=4">\n  <link rel="stylesheet" href="css/rz-chrome.css?v=1">' : (meta.css3 ? '<link rel="stylesheet" href="css/rz3.css?v=6">\n  <link rel="stylesheet" href="css/rz-chrome.css?v=1">' : '<link rel="stylesheet" href="css/rz.css?v=105">\n  <link rel="stylesheet" href="css/rz2.css?v=1">')));
  const bodyClass = [meta.body, meta.footer === false ? 'no-footer' : ''].filter(Boolean).join(' ');
  const out = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
${head}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${body.trimEnd()}
</body>
</html>
`;
  const name = meta.out || f;
  writeFileSync(join(ROOT, name), out);
  built.push(name);
}
console.log('اتبنى:', built.join(', '));
