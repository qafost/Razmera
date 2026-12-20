/* ============================================================
   RAZMERA app — sign-manifest.mjs
   ------------------------------------------------------------
   بيكتب update-manifest.json فيه اسم/بصمة/حجم كل ملف .deb
   وبيمضيه بمفتاح ed25519 (UPDATE_SIGNING_KEY) — التطبيق بيرفض
   أي تحديث توقيعه مش مطابق للمفتاح العام اللي جوّه الملف التنفيذي.

   استخدام محلي (اختبار):
     APP_UPDATE_SIGNING_KEY=... node app/scripts/sign-manifest.mjs --dir /tmp/upd --version 0.5.1

   استخدام من الريبو (إصدار منشور):
     GITHUB_TOKEN=... APP_UPDATE_SIGNING_KEY=... node app/scripts/sign-manifest.mjs --release app-v0.5.0
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const PUBKEY_B64 = 'MCowBQYDK2VwAyEA8mo27ePLKEt6kdkrTwVE1dSWyHUIOaXJAIYCRLDmDu8=';
const REPO = process.env.GITHUB_REPOSITORY || 'qafost/Razmera';

const argv = process.argv.slice(2);
const arg = (name, def = null) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : def;
};

const privB64 = String(process.env.APP_UPDATE_SIGNING_KEY || '').trim();
if (!privB64) {
  console.error('UPDATE_SIGNING_KEY مش موجود');
  process.exit(2);
}

const key = crypto.createPrivateKey({ key: Buffer.from(privB64, 'base64'), format: 'der', type: 'pkcs8' });
/* تأكيد إن المفتاح الخاص هو نفسه اللي التطبيق بيعرف مفتاحه العام */
const derived = crypto.createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64');
if (derived !== PUBKEY_B64) {
  console.error('المفتاح في السيكرت مش مطابق للمفتاح العام اللي جوّه التطبيق');
  console.error('derived:', derived);
  process.exit(3);
}

const sha256 = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function buildManifest(dir, version) {
  const files = fs.readdirSync(dir)
    .filter(f => f.toLowerCase().endsWith('.deb'))
    .sort()
    .map(f => ({ name: f, sha256: sha256(path.join(dir, f)), size: fs.statSync(path.join(dir, f)).size }));
  if (!files.length) throw new Error('مفيش ملف .deb في ' + dir);
  return JSON.stringify({ schema: 1, version, files }, null, 2) + '\n';
}

function sign(body) {
  return crypto.sign(null, Buffer.from(body, 'utf8'), key).toString('base64') + '\n';
}

const release = arg('release');
if (release) {
  const version = String(release).replace(/^app-v/i, '');
  const dir = fs.mkdtempSync('/tmp/razmera-app-sign-');
  execFileSync('gh', ['release', 'download', release, '-R', REPO, '-D', dir, '--pattern', '*.deb', '--clobber'], { stdio: 'inherit' });
  const body = buildManifest(dir, version);
  fs.writeFileSync(path.join(dir, 'update-manifest.json'), body);
  fs.writeFileSync(path.join(dir, 'update-manifest.sig'), sign(body));
  execFileSync('gh', ['release', 'upload', release, path.join(dir, 'update-manifest.json'), path.join(dir, 'update-manifest.sig'), '-R', REPO, '--clobber'], { stdio: 'inherit' });
  console.log('signed release ' + release + ' v' + version);
} else {
  const dir = path.resolve(arg('dir', '.'));
  const version = arg('version');
  if (!version) { console.error('--version مطلوب'); process.exit(2); }
  const body = buildManifest(dir, version);
  fs.writeFileSync(path.join(dir, 'update-manifest.json'), body);
  fs.writeFileSync(path.join(dir, 'update-manifest.sig'), sign(body));
  console.log('signed ' + path.join(dir, 'update-manifest.json') + ' v' + version);
}
