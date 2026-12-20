/* ============================================================
   RAZMERA app — prepare-ui.mjs
   يجهّز مجلد app/ui اللي التطبيق بيحزمه جوّه الملف التنفيذي:
   - ينسخ erp.html + css + js + assets من جذر الريبو (نفس ملفات الويب بالظبط)
   - ينزّل Firebase SDK + الخطوط محليًا (التطبيق يفتح من غير نت خالص)
   - يحوّل أي رابط gstatic مطلق لمسار محلي
   - يحقن جسر التطبيق (desktop-bridge.js) وإعدادات سطح المكتب
   التشغيل: node app/prepare-ui.mjs
   ============================================================ */
import { cp, mkdir, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const ui = path.join(here, 'ui');
const SDK = '10.12.2';
const SDK_FILES = ['firebase-app.js', 'firebase-firestore.js', 'firebase-auth.js'];
const SDK_BASE = `https://www.gstatic.com/firebasejs/${SDK}/`;

const version = JSON.parse(await readFile(path.join(here, 'src-tauri', 'tauri.conf.json'), 'utf8')).version;

const copy = (from, to) => cp(path.join(repo, from), path.join(ui, to), { recursive: true });

async function vendorSdk() {
  const dir = path.join(ui, 'vendor', 'firebase');
  await mkdir(dir, { recursive: true });
  for (const f of SDK_FILES) {
    const res = await fetch(SDK_BASE + f);
    if (!res.ok) throw new Error(`SDK download failed ${f}: ${res.status}`);
    let src = await res.text();
    /* الروابط المطلقة بقت نسبية عشان تشتغل أوفلاين */
    src = src.split(SDK_BASE).join('./');
    await writeFile(path.join(dir, f), src);
    console.log('vendored', f, (src.length / 1024).toFixed(0) + 'KB');
  }
}

/* لينك خطوط جوجل جوه نافذة طباعة الفاتورة يتحول لملف الخطوط المحلي
   (نفس شكل الطباعة على الويب، بس من غير نت) */
const GOOGLE_CSS = 'https://fonts.googleapis.com/css2?family=Marcellus&family=Tajawal:wght@400;500;700&display=swap';

/* كل استيراد مطلق لـ gstatic يتحول لمسار محلي */
async function localizeImports(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { await localizeImports(p); continue; }
    if (!e.name.endsWith('.js')) continue;
    let src = await readFile(p, 'utf8');
    const before = src;
    if (src.includes('gstatic.com/firebasejs')) src = src.split(SDK_BASE).join('vendor/firebase/');
    if (src.includes(GOOGLE_CSS)) src = src.split(GOOGLE_CSS).join('fonts.css');
    if (src === before) continue;
    await writeFile(p, src);
    console.log('localized imports in', path.relative(ui, p));
  }
}

/* الخطوط: بننزّلها جوّه التطبيق عشان يفتح من غير نت */
async function vendorFonts() {
  const cssUrl = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Marcellus&family=Tajawal:wght@400;500;700&family=Alexandria:wght@400;500;700&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap';
  const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
  const res = await fetch(cssUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('fonts css failed: ' + res.status);
  let css = await res.text();
  const dir = path.join(ui, 'fonts');
  await mkdir(dir, { recursive: true });
  const urls = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2/g) || [])];
  for (const u of urls) {
    const name = u.split('/').pop();
    const r = await fetch(u);
    if (!r.ok) throw new Error('font download failed ' + name);
    await writeFile(path.join(dir, name), Buffer.from(await r.arrayBuffer()));
    css = css.split(u).join('fonts/' + name);
  }
  await writeFile(path.join(ui, 'fonts.css'), css);
  console.log('fonts vendored:', urls.length);
}

await rm(ui, { recursive: true, force: true });
await mkdir(ui, { recursive: true });
await copy('erp.html', 'erp.html');
await cp(path.join(here, 'error.html'), path.join(ui, 'error.html'));
await copy('css', 'css');
await copy('js', 'js');
await copy('assets', 'assets');
await cp(path.join(here, 'probe'), path.join(ui, 'probe'), { recursive: true });
await vendorSdk();
await localizeImports(path.join(ui, 'js'));
await vendorFonts();

/* جسر التطبيق: نفس واجهة RAZMERA_DESKTOP_API اللي الشل بيعرفها */
await cp(path.join(here, 'bridge', 'desktop-bridge.js'), path.join(ui, 'desktop-bridge.js'));

/* حقن إعدادات سطح المكتب في erp.html (نسخة ui بس — erp.html الأصلي مش بيتلمس) */
const p = path.join(ui, 'erp.html');
let html = await readFile(p, 'utf8');
const inject = `<script>window.__RAZMERA_DESKTOP__=true;window.__RAZMERA_APP_VERSION__=${JSON.stringify(version)};window.RAZMERA_SDK_BASE=new URL('vendor/firebase/',document.baseURI).href;</script>\n`;
if (!html.includes('__RAZMERA_DESKTOP__')) html = html.replace('</head>', inject + '</head>');
/* مفيش أي طلب شبكة للـ SDK أو الخطوط وقت الفتح */
html = html.replace(/<link rel="modulepreload" href="https:\/\/www\.gstatic\.com\/[^"]*">\s*/g, '');
html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com\/[^"]*" rel="stylesheet">/g, '<link rel="stylesheet" href="fonts.css">');
/* الجسر قبل الشل عشان window.RAZMERA_DESKTOP_API يكون موجود وقت البناء */
html = html.replace('</head>', '<script src="desktop-bridge.js"></script>\n</head>');
await writeFile(p, html);

/* تقرير سريع: أي رابط خارجي فاضل في صفحة الـ ERP */
const leftover = [...html.matchAll(/https?:\/\/[^"'\s>]+/g)].map(m => m[0]).filter(u => !u.includes('razmera-eg.firebaseapp.com'));
console.log('remaining absolute URLs in erp.html:', leftover.length ? leftover : 'none');
const total = (await readdir(ui, { recursive: true })).length;
console.log('ui ready: version', version, '| entries', total, '|', path.relative(repo, ui));
