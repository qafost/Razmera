/* ============================================================
   RAZMERA — التحديثات الفورية
   - بيسأل GitHub Releases أول ما التطبيق يفتح، وبعدها كل نص ساعة
   - بينزّل النسخة الجديدة لوحده في الخلفية
   - بيقول جوه التطبيق إن فيه تحديث جاهز
   - التثبيت حسب نوع النسخة:
       AppImage → بيستبدل الملف نفسه (electron-updater)
       deb      → بينزّل ملف deb الجديد ويثبّته بـ pkexec dpkg -i
                  (طلب كلمة سر واحد من النظام)
       Setup    → مثبّت ويندوز NSIS (electron-updater)
       portable → ملف واحد، مبتحدّثش نفسها
   ============================================================ */
const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const https = require('node:https');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

/* المفتاح العام اللي بيوقّع بيه بيان التحديث (ed25519, SPKI DER base64).
   المفتاح الخاص مش هنا ومش في الريبو: بيتحفظ في GitHub Actions secret
   وبيمضي بيه make-update-manifest.mjs وقت النشر. */
const UPDATE_PUBKEY = 'MCowBQYDK2VwAyEAXD9VfVKcNtE1DnN+qJq1lhCFrE79Wt/5tvDG4lv/BHs=';

const OWNER = 'qafost';
const REPO = 'Razmera';
const FIRST_CHECK_MS = 8 * 1000;      // بعد ما النافذة تفتح وتستقر
const INTERVAL_MS = 30 * 60 * 1000;   // كل نص ساعة
const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest';
const UA = 'RAZMERA-Desktop-Updater';

let autoUpdater = null;
let win = null;
let timer = null;
let status = { state: 'idle', version: app.getVersion(), percent: 0 };

/* مسار ملف deb اللي اتنزّل، لو النسخة deb */
let debFile = null;
let debVersion = null;
let debBusy = false;

function send(patch) {
  status = Object.assign({}, status, patch, { at: Date.now() });
  /* سطر في اللوج لكل تغيير حالة — بيفيد في اختبار التحديث وللدعم */
  try { console.log('[update] ' + status.state + (status.latest ? ' -> ' + status.latest : '') + (status.percent ? ' ' + status.percent + '%' : '')); } catch (e) { /* */ }
  const w = win && !win.isDestroyed() ? win : BrowserWindow.getAllWindows()[0];
  if (w && w.webContents) w.webContents.send('update:status', status);
}

/* ---------- نوع النسخة ---------- */
/* deb بيتثبّت في /opt/Razmera، وده اللي بيميّزه عن AppImage */
function isDebInstall() {
  try {
    const exe = fs.realpathSync(process.execPath);
    if (exe.indexOf('/opt/') === 0) return true;
    const info = '/var/lib/dpkg/info';
    for (const f of fs.readdirSync(info)) {
      if (!f.endsWith('.list')) continue;
      try {
        const t = fs.readFileSync(path.join(info, f), 'utf8');
        if (t.indexOf(exe) !== -1) return true;
      } catch (e) { /* ملف مش مقروء */ }
    }
  } catch (e) { /* مش ديبيان/أوبونتو */ }
  return false;
}

function flavor() {
  /* مفتاح للاختبار بس — بيسمح بتشغيل مسار deb من غير تثبيت حقيقي */
  const forced = process.env.RAZMERA_UPDATE_FLAVOR;
  if (forced) return forced;
  if (process.platform === 'linux') {
    if (process.env.APPIMAGE) return 'appimage';
    if (process.env.SNAP) return 'snap';
    if (process.env.FLATPAK_ID) return 'flatpak';
    return isDebInstall() ? 'deb' : 'unpacked';
  }
  if (process.platform === 'win32') return process.env.PORTABLE_EXECUTABLE_DIR ? 'portable' : 'nsis';
  return 'other';
}
const SELF_UPDATE_OK = { appimage: true, nsis: true, deb: true };

/* ---------- أدوات ---------- */
function vnum(v) {
  return String(v || '').replace(/^desktop-v/i, '').replace(/^v/i, '').split(/[.+-]/).map(function (x) { return parseInt(x, 10) || 0; });
}
function newer(a, b) {
  const A = vnum(a), B = vnum(b);
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const x = A[i] || 0, y = B[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

function getJson(url, depth) {
  depth = depth || 0;
  return new Promise(function (resolve, reject) {
    const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) {
        res.resume();
        return getJson(res.headers.location, depth + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let d = '';
      res.setEncoding('utf8');
      res.on('data', function (c) { d += c; });
      res.on('end', function () { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.setTimeout(20000, function () { req.destroy(new Error('timeout')); });
  });
}

/* تنزيل ملف كبير مع نسبة تقدّم */
function download(url, dest, onPercent, depth) {
  depth = depth || 0;
  return new Promise(function (resolve, reject) {
    const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/octet-stream' } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 6) {
        res.resume();
        return download(res.headers.location, dest, onPercent, depth + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
      let got = 0, lastPct = -1;
      const tmp = dest + '.part';
      const out = fs.createWriteStream(tmp);
      res.on('data', function (c) {
        got += c.length;
        if (total) {
          const p = Math.round((got / total) * 100);
          if (p !== lastPct) { lastPct = p; try { onPercent(p); } catch (e) { /* */ } }
        }
      });
      res.pipe(out);
      out.on('finish', function () {
        out.close(function () {
          try {
            if (total && got !== total) throw new Error('نزّل ' + got + ' من ' + total);
            if (fs.existsSync(dest)) fs.unlinkSync(dest);
            fs.renameSync(tmp, dest);
            resolve({ bytes: got });
          } catch (e) { reject(e); }
        });
      });
      out.on('error', reject);
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(120000, function () { req.destroy(new Error('timeout')); });
  });
}

/* ---------- التحقق من التحديث ----------
   قبل أي تثبيت (deb أو AppImage) بنجيب بيان التحديث الموقّع من نفس
   الإصدار، ونتحقق من توقيعه بالمفتاح العام، وبعدها من sha256 للملف.
   أي اختلاف = رفض، ورسالة عربية بتقول السبب. */
function pubKey() {
  return crypto.createPublicKey({ key: Buffer.from(UPDATE_PUBKEY, 'base64'), format: 'der', type: 'spki' });
}

function sha256File(file) {
  return new Promise(function (resolve, reject) {
    const h = crypto.createHash('sha256');
    const st = fs.createReadStream(file);
    st.on('data', function (c) { h.update(c); });
    st.on('end', function () { resolve(h.digest('hex')); });
    st.on('error', reject);
  });
}

function getBuffer(url, depth) {
  depth = depth || 0;
  return new Promise(function (resolve, reject) {
    const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/octet-stream' } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 6) {
        res.resume();
        return getBuffer(res.headers.location, depth + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () { resolve(Buffer.concat(chunks)); });
    });
    req.on('error', reject);
    req.setTimeout(20000, function () { req.destroy(new Error('timeout')); });
  });
}

/* بيرجّع { ok, version, files, reason } — التوقيع الأول، وبعده الثقة في المحتوى */
async function signedManifest(release, expectVersion) {
  const assets = (release && release.assets) || [];
  const mAsset = assets.filter(function (a) { return a.name === 'update-manifest.json'; })[0];
  const sAsset = assets.filter(function (a) { return a.name === 'update-manifest.sig'; })[0];
  if (!mAsset || !sAsset) return { ok: false, reason: 'no-manifest' };
  let body, sigText;
  try {
    body = await getBuffer(mAsset.browser_download_url);
    sigText = (await getBuffer(sAsset.browser_download_url)).toString('utf8').trim();
  } catch (e) { return { ok: false, reason: 'manifest-download' }; }
  let good = false;
  try { good = crypto.verify(null, body, pubKey(), Buffer.from(sigText, 'base64')); } catch (e) { good = false; }
  if (!good) return { ok: false, reason: 'bad-signature' };
  let man;
  try { man = JSON.parse(body.toString('utf8')); } catch (e) { return { ok: false, reason: 'bad-manifest' }; }
  if (!man || !Array.isArray(man.files)) return { ok: false, reason: 'bad-manifest' };
  if (expectVersion && String(man.version) !== String(expectVersion)) return { ok: false, reason: 'version-mismatch' };
  return { ok: true, version: String(man.version), files: man.files };
}

/* فحص ملف اتنزّل: لازم اسمه يكون في البيان وبصمته تطابق */
async function verifyFile(file, release, expectVersion, nameHint) {
  const man = await signedManifest(release, expectVersion);
  if (!man.ok) return man;
  const base = nameHint || path.basename(file);
  const entry = man.files.filter(function (f) { return f.name === base; })[0];
  if (!entry) return { ok: false, reason: 'not-in-manifest', version: man.version };
  let digest;
  try { digest = await sha256File(file); } catch (e) { return { ok: false, reason: 'read-file' }; }
  if (String(entry.sha256).toLowerCase() !== digest) return { ok: false, reason: 'digest-mismatch', version: man.version };
  return { ok: true, version: man.version };
}

const REJECT_TEXT = {
  'no-manifest': 'مفيش بيان تحديث موقّع للنسخة دي',
  'manifest-download': 'مقدرتش أجيب بيان التحديث',
  'bad-signature': 'توقيع البيان مش توقيع RAZMERA',
  'bad-manifest': 'بيان التحديث مش مقروء',
  'version-mismatch': 'البيان الموقّع لنسخة تانية',
  'not-in-manifest': 'الملف مش موجود في البيان الموقّع',
  'digest-mismatch': 'بصمة الملف مش مطابقة للبيان الموقّع',
  'read-file': 'مقدرتش أقرا الملف'
};
function rejected(res) {
  const why = REJECT_TEXT[res && res.reason] || 'الملف مش مطابق';
  send({ state: 'rejected', reason: (res && res.reason) || 'unknown', message: 'التحديث اترفض: ' + why + '. مش هثبّت حاجة مش موقّعة مننا.' });
  return { ok: false, state: 'rejected', reason: res && res.reason };
}

/* ---------- مسار deb ---------- */
function debDir() {
  const d = path.join(app.getPath('userData'), 'updates');
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) { /* */ }
  return d;
}

function debCheck() {
  if (debBusy) return Promise.resolve(status);
  debBusy = true;
  send({ state: 'checking' });
  return getJson(API).then(function (rel) {
    const latest = String(rel.tag_name || '').replace(/^desktop-v/i, '').replace(/^v/i, '');
    if (!latest || !newer(latest, app.getVersion())) {
      send({ state: 'current', latest: app.getVersion() });
      debBusy = false;
      return status;
    }
    const asset = (rel.assets || []).filter(function (a) { return /amd64\.deb$/i.test(a.name); })[0];
    if (!asset) {
      send({ state: 'error', message: 'النسخة الجديدة مفيهاش ملف deb' });
      debBusy = false;
      return status;
    }
    send({ state: 'available', latest: latest });
    const dest = path.join(debDir(), 'Razmera-' + latest + '-amd64.deb');
    return download(asset.browser_download_url, dest, function (p) {
      send({ state: 'downloading', latest: latest, percent: p });
    }).then(async function (r) {
      /* مفيش تثبيت من غير توقيع: بنتحقق من البيان والبصمة قبل أي حاجة */
      send({ state: 'verifying', latest: latest, percent: 100 });
      const v = await verifyFile(dest, rel, latest, asset.name);
      if (!v.ok) {
        try { fs.unlinkSync(dest); } catch (e) { /* */ }
        debFile = null; debVersion = null; debBusy = false;
        rejected(v);
        return status;
      }
      debFile = dest;
      debVersion = latest;
      send({ state: 'ready', latest: latest, percent: 100, size: r.bytes, verified: true });
      debBusy = false;
      return status;
    });
  }).catch(function (e) {
    debBusy = false;
    send({ state: 'error', message: String((e && e.message) || e).slice(0, 200) });
    return status;
  });
}

/* التثبيت: pkexec بيسأل كلمة السر مرة واحدة، وبعدها dpkg بيثبّت.
   لو dpkg فشل بسبب اعتماديات، apt بيكمّل في نفس الطلب. */
function debInstall() {
  if (!debFile || !fs.existsSync(debFile)) return { ok: false, state: status.state };
  if (status.state === 'rejected') return { ok: false, state: 'rejected' };
  if (status.state === 'installing') return { ok: true, state: 'installing' };
  send({ state: 'installing', message: 'هتظهرلك نافذة كلمة السر مرة واحدة' });

  const script = 'dpkg -i "$1" || apt-get install -y "$1"';
  let child;
  try {
    child = spawn('pkexec', ['sh', '-c', script, 'razmera-update', debFile], { stdio: 'ignore', detached: false });
  } catch (e) {
    send({ state: 'manual', message: 'مفيش pkexec على الجهاز' });
    return { ok: false, state: 'manual' };
  }

  child.on('error', function (err) {
    /* pkexec مش موجود أو مش قابل للتشغيل */
    send({ state: 'manual', message: String((err && err.message) || err).slice(0, 120) });
  });
  child.on('exit', function (code) {
    if (code === 0) {
      send({ state: 'installed', latest: debVersion });
      setTimeout(function () { try { app.relaunch(); } catch (e) { /* */ } app.exit(0); }, 1500);
      return;
    }
    if (code === 126 || code === 127) {
      /* اتلغى أو مفيش تصريح — الحل إنه يفتح الملف بنفسه */
      send({ state: 'manual', message: 'التثبيت محتاج كلمة السر' });
      return;
    }
    send({ state: 'error', message: 'التثبيت مكملش (كود ' + code + ')' });
  });
  return { ok: true, state: 'installing' };
}

/* لو التثبيت التلقائي مش ممكن: نفتح ملف deb في متجر البرامج */
function debOpenFile() {
  if (!debFile || !fs.existsSync(debFile)) return Promise.resolve({ ok: false });
  return shell.openPath(debFile).then(function (err) {
    if (err) send({ state: 'manual', message: err.slice(0, 120) });
    return { ok: !err, path: debFile };
  });
}

/* ---------- التشغيل ---------- */
function init(opts) {
  win = (opts && opts.window) || null;
  const kind = flavor();
  send({ state: 'idle', flavor: kind, selfUpdate: !!SELF_UPDATE_OK[kind] });

  if (!app.isPackaged) { send({ state: 'dev' }); return; }
  if (!SELF_UPDATE_OK[kind]) { send({ state: 'unsupported' }); return; }

  /* لينكس deb: مسار خاص بينزّل الحزمة ويثبّتها */
  if (kind === 'deb') {
    setTimeout(debCheck, FIRST_CHECK_MS);
    timer = setInterval(debCheck, INTERVAL_MS);
    app.on('before-quit', function () { if (timer) clearInterval(timer); });
    return { check: debCheck };
  }

  try {
    autoUpdater = require('electron-updater').autoUpdater;
  } catch (e) {
    send({ state: 'error', message: 'electron-updater مش متسطّب' });
    return;
  }

  autoUpdater.autoDownload = true;
  /* التثبيت وقت الخروج بيتفعّل بعد التحقق بس */
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', function () { send({ state: 'checking' }); });
  let lastRelease = null, pendingVersion = null;
  autoUpdater.on('update-available', function (info) {
    pendingVersion = info && info.version;
    send({ state: 'available', latest: pendingVersion });
    /* بنجيب بيانات الإصدار بدري عشان البيان الموقّع يبقى جاهز وقت التنزيل */
    getJson(API).then(function (r) { lastRelease = r; }).catch(function () { /* */ });
  });
  autoUpdater.on('update-not-available', function (info) { send({ state: 'current', latest: (info && info.version) || status.version }); });
  autoUpdater.on('download-progress', function (p) { send({ state: 'downloading', percent: Math.round((p && p.percent) || 0) }); });
  autoUpdater.on('update-downloaded', async function (info) {
    const ver = (info && info.version) || pendingVersion;
    send({ state: 'verifying', latest: ver, percent: 100 });
    if (!lastRelease) { try { lastRelease = await getJson(API); } catch (e) { /* */ } }
    const hint = (lastRelease && (lastRelease.assets || []).filter(function (a) {
      return new RegExp('^Razmera-' + String(ver).replace(/\./g, '\\.') + '-.*\.(AppImage|exe)$').test(a.name);
    })[0] || {}).name;
    const v = await verifyFile(info && info.downloadedFile, lastRelease, ver, hint);
    if (!v.ok) { rejected(v); return; }
    autoUpdater.autoInstallOnAppQuit = true;
    send({ state: 'ready', latest: ver, percent: 100, verified: true });
  });
  autoUpdater.on('error', function (err) { send({ state: 'error', message: String((err && err.message) || err).slice(0, 200) }); });

  const check = function () {
    if (!autoUpdater) return Promise.resolve(status);
    return autoUpdater.checkForUpdates().catch(function (e) {
      send({ state: 'error', message: String((e && e.message) || e).slice(0, 200) });
      return status;
    });
  };

  setTimeout(check, FIRST_CHECK_MS);
  timer = setInterval(check, INTERVAL_MS);
  app.on('before-quit', function () { if (timer) clearInterval(timer); });

  return { check: check };
}

/* التثبيت */
function installNow() {
  if (flavor() === 'deb') return debInstall();
  if (!autoUpdater || status.state !== 'ready' || !status.verified) return { ok: false, state: status.state };
  setTimeout(function () { try { autoUpdater.quitAndInstall(false, true); } catch (e) { /* */ } }, 200);
  return { ok: true };
}

function checkNow() {
  if (flavor() === 'deb') return debCheck();
  if (!autoUpdater) return Promise.resolve(status);
  send({ state: 'checking' });
  return autoUpdater.checkForUpdates().then(function () { return status; }).catch(function (e) {
    send({ state: 'error', message: String((e && e.message) || e).slice(0, 200) });
    return status;
  });
}

module.exports = {
  init: init,
  installNow: installNow,
  checkNow: checkNow,
  openFile: debOpenFile,
  getStatus: function () { return status; },
  flavor: flavor
};
