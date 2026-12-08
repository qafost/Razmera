#!/usr/bin/env node
/* ============================================================================
   بناء الموقع: بيجمع الصفحات من src/pages + src/partials، ويحط بصمة لكل ملف،
   ويطلع مجلد app/ اللي بيتنشر. مفيش أي مكتبات، نود عادي.
   التشغيل:  node src/build.mjs
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const APP = join(ROOT, 'app');
const SITE = 'https://qafost.github.io/Razmera';

/* كل صفحة في src/pages بتبقى صفحة في الموقع لوحدها — مفيش سجل تصلحه كل مرة.
   src/pages/home.html            -> index.html            (/)
   src/pages/cart.html            -> cart.html
   src/pages/shop/category.html   -> shop/category.html
   عايز لينك مختلف لصفحة معيّنة؟ اكتبها في CUSTOM وخلاص. */
const CUSTOM = { 'home.html': { out: 'index.html' } };

function discoverPages(dir = '') {
  const found = [];
  for (const e of readdirSync(join(ROOT, 'src/pages', dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) { found.push(...discoverPages(rel)); continue; }
    if (!e.name.endsWith('.html')) continue;
    const out = (CUSTOM[rel] && CUSTOM[rel].out) || rel;
    found.push({ tpl: rel, out, loc: '/' + out.replace(/(^|\/)index\.html$/, '$1') });
  }
  return found.sort((a, b) => a.out.localeCompare(b.out));
}
const ROUTES = discoverPages();

const hash = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 8);

function partial(name) {
  const p = join(ROOT, 'src/partials', name + '.html');
  if (!existsSync(p)) throw new Error('partial مش موجود: ' + name);
  return readFileSync(p, 'utf8').trimEnd();
}

function expand(tpl) {
  let out = tpl.replace(/<!--#partial\s+([a-z0-9-]+)\s*-->/gi, (_, n) => partial(n));
  out = out.replace(/\{\{h:([^}]+)\}\}/g, (_, f) => hash(readFileSync(join(ROOT, f))));
  return out;
}

function copyDir(from, to) {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, e.name), b = join(to, e.name);
    if (e.isDirectory()) n += copyDir(a, b);
    else { copyFileSync(a, b); n++; }
  }
  return n;
}

/* نظّف المخرجات القديمة قبل كل بناء */
if (existsSync(APP)) rmSync(APP, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });

/* ١) الصفحات */
const built = [];
for (const r of ROUTES) {
  const tpl = readFileSync(join(ROOT, 'src/pages', r.tpl), 'utf8');
  const outPath = join(APP, r.out);
  mkdirSync(dirname(outPath), { recursive: true });
  const html = expand(tpl);
  writeFileSync(outPath, html);
  built.push({ out: r.out, loc: r.loc, bytes: Buffer.byteLength(html) });
}

/* ٢) التنسيقات والسكربتات */
const cssCount = copyDir(join(ROOT, 'src/styles'), join(APP, 'css'));
const jsCount = copyDir(join(ROOT, 'src/scripts'), join(APP, 'js'));

/* ٣) الأصول: بتتنقل زي ما هي، ومش متكررة في git */
const assetCount = copyDir(join(ROOT, 'assets'), join(APP, 'assets'));

/* ٤) خريطة الموقع */
const urls = built.map(b => `  <url><loc>${SITE}${b.loc}</loc></url>`).join('\n');
writeFileSync(join(APP, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
writeFileSync(join(APP, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);

console.log('صفحات:', built.map(b => `${b.out} (${b.bytes} بايت)`).join(', '));
console.log('ملفات تنسيق:', cssCount, '| سكربتات:', jsCount, '| أصول:', assetCount);
