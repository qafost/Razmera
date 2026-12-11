/* ============================================================
   RAZMERA — يمضي بيان تحديث إصدار منشور ويرفعه
   ------------------------------------------------------------
   بيجيب ملفات الإصدار من GitHub، بيحسب sha256، بيكتب
   update-manifest.json، بيمضيه بمفتاح ed25519، وبيرفع الاتنين
   على نفس الإصدار. التطبيق بيرفض أي تحديث مايتطابقش معاهم.

   التشغيل:
     GITHUB_TOKEN=... UPDATE_SIGNING_KEY=<base64 pkcs8> \
       node desktop/sign-release.mjs desktop-v0.4.0
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const repo = process.env.GITHUB_REPOSITORY || 'qafost/Razmera';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const tag = process.argv[2];
const ver = String(tag || '').replace(/^desktop-v/i, '');
const privB64 = String(process.env.UPDATE_SIGNING_KEY || '').trim();
if (!tag || !token || !privB64) {
  console.error('usage: GITHUB_TOKEN=... UPDATE_SIGNING_KEY=... node sign-release.mjs desktop-vX.Y.Z');
  process.exit(2);
}

const dir = fs.mkdtempSync('/tmp/razmera-sign-');
execFileSync('gh', ['release', 'download', tag, '-R', repo, '-D', dir, '--pattern', 'Razmera-*', '--clobber'], { stdio: 'inherit' });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const files = fs.readdirSync(dir)
  .filter(f => /^Razmera-.*\.(deb|AppImage|exe)$/i.test(f))
  .sort()
  .map(f => ({ name: f, sha256: sha256(path.join(dir, f)), size: fs.statSync(path.join(dir, f)).size }));
if (!files.length) { console.error('no assets in ' + tag); process.exit(1); }

const body = JSON.stringify({ schema: 1, version: ver, files }, null, 2) + '\n';
const key = crypto.createPrivateKey({ key: Buffer.from(privB64, 'base64'), format: 'der', type: 'pkcs8' });
const sig = crypto.sign(null, Buffer.from(body, 'utf8'), key).toString('base64');
fs.writeFileSync(path.join(dir, 'update-manifest.json'), body);
fs.writeFileSync(path.join(dir, 'update-manifest.sig'), sig + '\n');
execFileSync('gh', ['release', 'upload', tag, path.join(dir, 'update-manifest.json'), path.join(dir, 'update-manifest.sig'), '-R', repo, '--clobber'], { stdio: 'inherit' });
console.log('signed ' + tag + ' (' + files.length + ' files)');
