/* ============================================================
   make-update-yml.mjs — ملفات التحديث اللي electron-updater بيقراها
   ------------------------------------------------------------------
   التطبيق بيسأل GitHub عن ملف اسمه latest-linux.yml (لينكس) أو latest.yml
   (ويندوز). الملف ده فيه رقم النسخة والملف اللي يتنزّل وبصمته. لو الملف
   مش موجود، التطبيق مش هيعرف إن فيه نسخة جديدة — فبنتأكد إنه موجود دايمًا.
   الاستخدام: node make-update-yml.mjs <مجلد النواتج> <linux|win>
   ============================================================ */
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || 'release');
const plat = (process.argv[3] || 'linux').toLowerCase();
const pkg = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const version = pkg.version;

const files = await readdir(dir);
const pick = plat === 'win'
  ? files.find(f => /^Razmera-Setup-.*\.exe$/i.test(f)) || files.find(f => /\.exe$/i.test(f))
  : files.find(f => /\.AppImage$/i.test(f));
if (!pick) { console.error('مفيش ملف تثبيت في ' + dir + ' (' + plat + ')'); process.exit(1); }

const buf = await readFile(path.join(dir, pick));
const sha512 = createHash('sha512').update(buf).digest('base64');
const size = (await stat(path.join(dir, pick))).size;
const yml = [
  'version: ' + version,
  'files:',
  '  - url: ' + pick,
  '    sha512: ' + sha512,
  '    size: ' + size,
  'path: ' + pick,
  'sha512: ' + sha512,
  'releaseDate: ' + new Date().toISOString()
].join('\n') + '\n';

const out = path.join(dir, plat === 'win' ? 'latest.yml' : 'latest-linux.yml');
await writeFile(out, yml);
console.log('wrote', out, '→', pick, version);
