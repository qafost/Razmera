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
/* المخرجات بتروح على جذر الموقع نفسه: الصفحات جنب الصفحات القديمة،
   والتنسيقات والسكربتات الجديدة في css/v4 و js/v4 عشان مفيش تعارض مع القديم. */
const APP = join(ROOT, 'app');
const CSS_OUT = join(APP, 'css/v4');
const JS_OUT = join(APP, 'js/v4');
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
    if (e.name === 'category.html') continue; /* ده قالب الأقسام، مش صفحة */
    const out = (CUSTOM[rel] && CUSTOM[rel].out) || rel;
    found.push({ tpl: rel, out, loc: '/' + out.replace(/(^|\/)index\.html$/, '$1') });
  }
  return found.sort((a, b) => a.out.localeCompare(b.out));
}
const ROUTES = discoverPages();

/* صفحات الأقسام: قالب واحد بيتكرر لكل قسم. عايز قسم جديد؟ سطر واحد هنا. */
const CATEGORIES = [
  { slug: 'lingerie',    filter: 'lingerie',  title: 'لانجري',        idx: '02' },
  { slug: 'homeware',    filter: 'homeware',  title: 'هوم وير',       idx: '03' },
  { slug: 'new',         filter: 'new',       title: 'وصل حديثًا',    idx: '04' },
  { slug: 'bestsellers', filter: 'bestseller',title: 'الأكثر مبيعًا', idx: '05' },
  { slug: 'offers',      filter: 'sale',      title: 'العروض',        idx: '06' },
];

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

/* نظّف المخرجات المولّدة قبل كل بناء (المجلدات بتاعتنا بس) */
for (const d of [CSS_OUT, JS_OUT]) if (existsSync(d)) rmSync(d, { recursive: true, force: true });
mkdirSync(CSS_OUT, { recursive: true });
mkdirSync(JS_OUT, { recursive: true });

/* ١) الصفحات */
const built = [];
/* صفحات الأقسام من القالب */
if (existsSync(join(ROOT, 'src/pages/category.html'))) {
  const tpl = readFileSync(join(ROOT, 'src/pages/category.html'), 'utf8');
  for (const c of CATEGORIES) {
    ROUTES.push({ tpl: '__cat__', out: c.slug + '.html', cat: c });
  }
}
for (const r of ROUTES) {
  const tpl = readFileSync(join(ROOT, 'src/pages', r.cat ? 'category.html' : r.tpl), 'utf8');
  const outPath = join(APP, r.out);
  mkdirSync(dirname(outPath), { recursive: true });
  let html = expand(tpl);
  if (r.cat) html = html.replace(/\{\{c\.(slug|filter|title|idx)\}\}/g, (_, k) => r.cat[k]);
  writeFileSync(outPath, html);
  built.push({ out: r.out, loc: r.loc, bytes: Buffer.byteLength(html) });
}

/* ٢) التنسيقات والسكربتات */
const cssCount = copyDir(join(ROOT, 'src/styles'), CSS_OUT);
const jsCount = copyDir(join(ROOT, 'src/scripts'), JS_OUT);

/* ٣) الأصول: بتتنقل زي ما هي، ومش متكررة في git */
const assetCount = 0; /* الأصول عندها في مكانها في جذر الموقع */

/* ٤) خريطة الموقع و robots: بتتعمل في مرحلة التنظيف (٧) لما يبقى لكل منتج لينك ثابت.
   دلوقتي مش بنكتبهم عشان ما ننشرش خريطة ناقصة. */

console.log('صفحات:', built.map(b => `${b.out} (${b.bytes} بايت)`).join(', '));
console.log('ملفات تنسيق:', cssCount, '| سكربتات:', jsCount, '| أصول:', assetCount);
