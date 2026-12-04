/* ============================================================
   RAZMERA desktop — prepare-dist.mjs
   بيجهّز مجلد dist اللي التطبيق بيشتغل منه:
   - ينسخ erp.html + css + js + assets من الريبو
   - ينزّل Firebase SDK محليًا (عشان التطبيق يفتح من غير نت)
   - يحقن إعدادات سطح المكتب في erp.html
   ============================================================ */
import { cp, mkdir, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const repo = path.resolve(here, '..');
const dist = path.join(here, 'dist');
const SDK = '10.12.2';
const SDK_FILES = ['firebase-app.js', 'firebase-firestore.js', 'firebase-auth.js'];

async function copy(from, to) {
  await cp(path.join(repo, from), path.join(dist, to), { recursive: true });
}

async function vendorSdk() {
  const dir = path.join(dist, 'vendor', 'firebase');
  await mkdir(dir, { recursive: true });
  for (const f of SDK_FILES) {
    const out = path.join(dir, f);
    if (!existsSync(out)) {
      const url = `https://www.gstatic.com/firebasejs/${SDK}/${f}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`SDK download failed ${f}: ${res.status}`);
      let src = await res.text();
      /* الروابط المطلقة بقت نسبية عشان تشتغل أوفلاين */
      src = src.split(`https://www.gstatic.com/firebasejs/${SDK}/`).join('./');
      await writeFile(out, src);
      console.log('vendored', f, (src.length / 1024).toFixed(0) + 'KB');
    }
  }
}

/* كل استيراد مطلق لـ gstatic يتحول لمسار محلي (سكربتات عادية: النسبي بيتحسب من الصفحة) */
async function localizeImports(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { await localizeImports(p); continue; }
    if (!e.name.endsWith('.js')) continue;
    const src = await readFile(p, 'utf8');
    if (!src.includes('gstatic.com/firebasejs')) continue;
    const out = src.split(`https://www.gstatic.com/firebasejs/${SDK}/`).join('vendor/firebase/');
    await writeFile(p, out);
    console.log('localized imports in', path.relative(dist, p));
  }
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await copy('erp.html', 'erp.html');
await copy('css', 'css');
await copy('js', 'js');
await copy('assets', 'assets');
await vendorSdk();
await localizeImports(path.join(dist, 'js'));

/* حقن إعدادات سطح المكتب */
const p = path.join(dist, 'erp.html');
let html = await readFile(p, 'utf8');
const inject = `<script>window.__RAZMERA_DESKTOP__=true;window.RAZMERA_SDK_BASE=new URL('vendor/firebase/',document.baseURI).href;</script>\n`;
if (!html.includes('__RAZMERA_DESKTOP__')) html = html.replace('</head>', inject + '</head>');
await writeFile(p, html);

console.log('dist ready:', dist);
