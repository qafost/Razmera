/* ============================================================
   RAZMERA — بيان التحديث الموقّع
   ------------------------------------------------------------
   بيقرا ملفات الإصدار (deb / AppImage / exe)، بيحسب sha256 لكل واحد،
   بيكتب update-manifest.json، وبيمضي عليه بمفتاح ed25519.
   التطبيق جوّاه المفتاح العام بس، وبيتحقق من التوقيع والبصمة قبل أي تثبيت.

   التشغيل:
     UPDATE_SIGNING_KEY=<base64 pkcs8> node desktop/make-update-manifest.mjs <dir> <version>
     (أو --key-file /path/to/key.b64)
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = process.argv[2];
const version = String(process.argv[3] || '').replace(/^v/i, '');
const keyArgIdx = process.argv.indexOf('--key-file');
if (!dir || !version) {
  console.error('usage: node make-update-manifest.mjs <dir> <version> [--key-file key.b64]');
  process.exit(2);
}

let privB64 = '';
if (keyArgIdx > 0 && process.argv[keyArgIdx + 1]) privB64 = fs.readFileSync(process.argv[keyArgIdx + 1], 'utf8').trim();
else privB64 = String(process.env.UPDATE_SIGNING_KEY || '').trim();
if (!privB64) { console.error('missing UPDATE_SIGNING_KEY'); process.exit(2); }

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

/* كل ملفات التطبيق بس — من غير ملفات التحديث نفسها */
const files = fs.readdirSync(dir)
  .filter(f => /^Razmera-.*\.(deb|AppImage|exe)$/i.test(f))
  .sort()
  .map(f => ({ name: f, sha256: sha256(path.join(dir, f)), size: fs.statSync(path.join(dir, f)).size }));

if (!files.length) { console.error('no release files in ' + dir); process.exit(1); }

const manifest = { schema: 1, version, files };
const body = JSON.stringify(manifest, null, 2) + '\n';

const key = crypto.createPrivateKey({ key: Buffer.from(privB64, 'base64'), format: 'der', type: 'pkcs8' });
const sig = crypto.sign(null, Buffer.from(body, 'utf8'), key).toString('base64');

fs.writeFileSync(path.join(dir, 'update-manifest.json'), body);
fs.writeFileSync(path.join(dir, 'update-manifest.sig'), sig + '\n');
console.log('signed ' + files.length + ' files for ' + version + ': ' + files.map(f => f.name).join(', '));
