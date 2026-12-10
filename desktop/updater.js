/* ============================================================
   RAZMERA — التحديثات الفورية
   - بيسأل GitHub Releases أول ما التطبيق يفتح، وبعدها كل نص ساعة
   - بينزّل النسخة الجديدة لوحده في الخلفية
   - بيقول جوه التطبيق إن فيه تحديث جاهز، والتطبيق نفسه بيقفل ويثبّت
   - لينكس: بيشتغل مع AppImage. نسخة deb مبتقدرش تحدّث نفسها (دي حقيقة
     الحزم مش عيب في التطبيق) فبتقول للمستخدم ينزّل deb الجديد.
   - ويندوز: بيشتغل مع المثبّت NSIS. النسخة portable ملف واحد مش بتحدّث نفسها.
   ============================================================ */
const { app, BrowserWindow } = require('electron');

const FIRST_CHECK_MS = 8 * 1000;      // بعد ما النافذة تفتح وتستقر
const INTERVAL_MS = 30 * 60 * 1000;   // كل نص ساعة

let autoUpdater = null;
let win = null;
let timer = null;
let status = { state: 'idle', version: app.getVersion(), percent: 0 };

function send(patch) {
  status = Object.assign({}, status, patch, { at: Date.now() });
  /* سطر في اللوج لكل تغيير حالة — بيفيد في اختبار التحديث وللدعم */
  try { console.log('[update] ' + status.state + (status.latest ? ' -> ' + status.latest : '') + (status.percent ? ' ' + status.percent + '%' : '')); } catch (e) { /* */ }
  const w = win && !win.isDestroyed() ? win : BrowserWindow.getAllWindows()[0];
  if (w && w.webContents) w.webContents.send('update:status', status);
}

/* نوع النسخة: هو اللي بيحدد إذا كانت بتحدّث نفسها ولا لأ */
function flavor() {
  if (process.platform === 'linux') return process.env.APPIMAGE ? 'appimage' : 'deb';
  if (process.platform === 'win32') return process.env.PORTABLE_EXECUTABLE_DIR ? 'portable' : 'nsis';
  return 'other';
}
const SELF_UPDATE_OK = { appimage: true, nsis: true };

function init(opts) {
  win = (opts && opts.window) || null;
  const kind = flavor();
  send({ state: 'idle', flavor: kind, selfUpdate: !!SELF_UPDATE_OK[kind] });

  if (!app.isPackaged) { send({ state: 'dev' }); return; }
  if (!SELF_UPDATE_OK[kind]) { send({ state: 'unsupported' }); return; }

  try {
    autoUpdater = require('electron-updater').autoUpdater;
  } catch (e) {
    send({ state: 'error', message: 'electron-updater مش متسطّب' });
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }));
  autoUpdater.on('update-available', (info) => send({ state: 'available', latest: info && info.version }));
  autoUpdater.on('update-not-available', (info) => send({ state: 'current', latest: (info && info.version) || status.version }));
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round((p && p.percent) || 0) }));
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', latest: info && info.version, percent: 100 }));
  autoUpdater.on('error', (err) => send({ state: 'error', message: String((err && err.message) || err).slice(0, 200) }));

  const check = () => {
    if (!autoUpdater) return Promise.resolve(status);
    return autoUpdater.checkForUpdates().catch((e) => {
      send({ state: 'error', message: String((e && e.message) || e).slice(0, 200) });
      return status;
    });
  };

  setTimeout(check, FIRST_CHECK_MS);
  timer = setInterval(check, INTERVAL_MS);
  app.on('before-quit', () => { if (timer) clearInterval(timer); });

  return { check };
}

/* التثبيت: بيقفل التطبيق ويثبّت النسخة اللي اتنزّلت ويفتحه تاني */
function installNow() {
  if (!autoUpdater || status.state !== 'ready') return { ok: false, state: status.state };
  setTimeout(() => { try { autoUpdater.quitAndInstall(false, true); } catch (e) { /* */ } }, 200);
  return { ok: true };
}

function checkNow() {
  if (!autoUpdater) return Promise.resolve(status);
  send({ state: 'checking' });
  return autoUpdater.checkForUpdates().then(() => status).catch((e) => {
    send({ state: 'error', message: String((e && e.message) || e).slice(0, 200) });
    return status;
  });
}

module.exports = { init, installNow, checkNow, getStatus: () => status, flavor };
