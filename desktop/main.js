/* ============================================================
   RAZMERA — Electron main process
   - التطبيق بيفتح من ملفات محلية جوّاه (مفيش نت مطلوب للفتح)
   - حجم ومكان النافذة بيتحفظوا
   - قوائم native: ملف / تعديل / عرض / طباعة
   - طباعة + تصدير PDF/Excel كملفات على الجهاز من غير نافذة متصفح
   - تحديث تلقائي من GitHub Releases
   ============================================================ */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const APP_URL = path.join(__dirname, 'dist', 'erp.html');
const STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');

/* ---------- حفظ حجم ومكان النافذة ---------- */
function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (s && Number(s.width) > 400 && Number(s.height) > 300) return s;
  } catch (e) { /* أول تشغيل */ }
  return { width: 1366, height: 820 };
}
function saveState(win) {
  try {
    const b = win.getNormalBounds ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(STATE_FILE, JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() }));
  } catch (e) { /* */ }
}

let mainWin = null;

function createWindow() {
  const st = readState();
  mainWin = new BrowserWindow({
    x: st.x, y: st.y, width: st.width, height: st.height,
    minWidth: 900, minHeight: 600,
    show: false,
    backgroundColor: '#EDEAE3',
    icon: path.join(__dirname, 'dist', 'assets', 'app-icon.png'),
    title: 'RAZMERA — إدارة المتجر',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      /* الطباعة والتصدير بيتمّوا من الملف المحلي */
      sandbox: false
    }
  });

  mainWin.loadFile(APP_URL);
  mainWin.once('ready-to-show', () => {
    if (st.maximized) mainWin.maximize();
    mainWin.show();
  });
  mainWin.on('close', () => saveState(mainWin));
  mainWin.on('closed', () => { mainWin = null; });

  /* أي لينك خارجي يفتح في المتصفح مش جوه التطبيق */
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  return mainWin;
}

/* ---------- الطباعة والتصدير ---------- */
async function printCurrent({ silent } = {}) {
  if (!mainWin) return { ok: false, error: 'no-window' };
  return new Promise(resolve => {
    mainWin.webContents.print(
      { silent: !!silent, printBackground: true, margins: { marginType: 'default' } },
      (ok, reason) => resolve({ ok, reason })
    );
  });
}

async function exportPdf() {
  if (!mainWin) return { ok: false, error: 'no-window' };
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin, {
    title: 'حفظ PDF',
    defaultPath: path.join(app.getPath('documents'), 'razmera-' + Date.now() + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  const data = await mainWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
  fs.writeFileSync(filePath, data);
  return { ok: true, path: filePath };
}

/* تصدير Excel: التطبيق بيبعت جدول (CSV بترميز UTF-8 BOM عشان العربي يفتح صح) */
async function exportTable({ csv, name } = {}) {
  if (!mainWin) return { ok: false, error: 'no-window' };
  if (!csv || typeof csv !== 'string') return { ok: false, error: 'empty' };
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin, {
    title: 'حفظ ملف',
    defaultPath: path.join(app.getPath('documents'), (name || 'razmera') + '.csv'),
    filters: [{ name: 'Excel / CSV', extensions: ['csv'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  fs.writeFileSync(filePath, '\ufeff' + csv, 'utf8');
  return { ok: true, path: filePath };
}

/* ---------- القوائم native ---------- */
function buildMenu() {
  const isDev = !app.isPackaged;
  const template = [
    {
      label: 'ملف',
      submenu: [
        { label: 'فاتورة جديدة', accelerator: 'CmdOrCtrl+N', click: () => mainWin && mainWin.webContents.send('menu', 'new-sale') },
        { label: 'فاتورة مشتريات', accelerator: 'CmdOrCtrl+Shift+N', click: () => mainWin && mainWin.webContents.send('menu', 'new-purchase') },
        { type: 'separator' },
        { label: 'طباعة', accelerator: 'CmdOrCtrl+P', click: () => printCurrent({}) },
        { label: 'حفظ PDF…', accelerator: 'CmdOrCtrl+Shift+P', click: () => exportPdf() },
        { label: 'تصدير Excel…', accelerator: 'CmdOrCtrl+E', click: () => mainWin && mainWin.webContents.send('menu', 'export-excel') },
        { type: 'separator' },
        { label: 'خروج', accelerator: 'CmdOrCtrl+Q', role: 'quit' }
      ]
    },
    {
      label: 'تعديل',
      submenu: [
        { role: 'undo', label: 'تراجع' }, { role: 'redo', label: 'إعادة' },
        { type: 'separator' },
        { role: 'cut', label: 'قص' }, { role: 'copy', label: 'نسخ' }, { role: 'paste', label: 'لصق' },
        { role: 'selectAll', label: 'تحديد الكل' }
      ]
    },
    {
      label: 'عرض',
      submenu: [
        { label: 'الشاشة اللي قبلها', accelerator: 'Alt+Left', click: () => mainWin && mainWin.webContents.send('menu', 'tab-prev') },
        { label: 'الشاشة اللي بعدها', accelerator: 'Alt+Right', click: () => mainWin && mainWin.webContents.send('menu', 'tab-next') },
        { type: 'separator' },
        { label: 'تكبير', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(0.1) },
        { label: 'تصغير', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.1) },
        { label: 'الحجم الطبيعي', accelerator: 'CmdOrCtrl+0', click: () => mainWin && mainWin.webContents.setZoomFactor(1) },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'شاشة كاملة' },
        { role: 'reload', label: 'إعادة تحميل' },
        ...(isDev ? [{ role: 'toggleDevTools', label: 'أدوات المطوّر' }] : [])
      ]
    },
    {
      label: 'مساعدة',
      submenu: [
        { label: 'اختصارات الكيبورد (F1)', click: () => mainWin && mainWin.webContents.send('menu', 'shortcuts') },
        { label: 'الإصدار ' + app.getVersion(), enabled: false },
        { label: 'التحقق من التحديثات…', click: () => checkUpdatesFromMenu() },
        { label: 'دليل التطبيق', click: () => shell.openPath(path.join(__dirname, 'README.md')) }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* من القائمة: بيقول الحالة الحقيقية ويسيب له يحدّث دلوقتي لو جاهز */
async function checkUpdatesFromMenu() {
  const st = updater.getStatus();
  if (st.state === 'unsupported') {
    const why = {
      portable: ['نسخة portable', 'نسخة portable ملف واحد ومبتحدّثش نفسها. نزّل المثبّت Setup عشان التحديث يشتغل لوحده.'],
      unpacked: ['تشغيل من مجلد', 'التطبيق بيتشغّل من مجلد مش من حزمة مثبّتة، فمفيش تحديث تلقائي. ثبّت ملف deb من صفحة الإصدارات.'],
      snap: ['نسخة snap', 'نسخة snap بتتحدّث من متجر البرامج نفسه.'],
      flatpak: ['نسخة flatpak', 'نسخة flatpak بتتحدّث من متجر البرامج نفسه.']
    }[st.flavor] || ['النسخة دي', 'النسخة دي مبتحدّثش نفسها.'];
    return dialog.showMessageBox(mainWin, {
      type: 'info', title: 'التحديثات الفورية',
      message: 'النسخة اللي عندك (' + why[0] + ') مبتحدّثش نفسها.',
      detail: why[1],
      buttons: ['تمام']
    });
  }
  if (st.state === 'dev') return dialog.showMessageBox(mainWin, { type: 'info', title: 'التحديثات', message: 'ده تشغيل تطوير، مفيش تحديثات.' });
  await updater.checkNow();
  const now = updater.getStatus();
  if (now.state === 'ready') {
    const isDeb = now.flavor === 'deb';
    const r = await dialog.showMessageBox(mainWin, {
      type: 'info', title: 'تحديث جاهز',
      message: 'النسخة ' + now.latest + ' اتنزّلت. ' + (isDeb ? 'أثبّتها دلوقتي؟' : 'أعيد التشغيل وأحدّث؟'),
      detail: isDeb ? 'النظام هيطلب منك كلمة السر مرة واحدة، وبعدها التطبيق يفتح على النسخة الجديدة لوحده.' : '',
      buttons: [isDeb ? 'تحديث الآن' : 'إعادة التشغيل والتحديث', 'بعدين'], defaultId: 0, cancelId: 1
    });
    if (r.response === 0) updater.installNow();
    return;
  }
  if (now.state === 'current') return dialog.showMessageBox(mainWin, { type: 'info', title: 'التحديثات', message: 'إنت على آخر نسخة (' + now.version + ').' });
  if (now.state === 'error') return dialog.showMessageBox(mainWin, { type: 'warning', title: 'التحديثات', message: 'مقدرتش أتحقق من التحديثات دلوقتي.', detail: now.message || '' });
  return dialog.showMessageBox(mainWin, { type: 'info', title: 'التحديثات', message: 'بيدوّر على تحديث… هتلاقي التنبيه جوه الشاشة لو فيه نسخة جديدة.' });
}

function zoom(delta) {
  if (!mainWin) return;
  const z = Math.min(2, Math.max(0.7, mainWin.webContents.getZoomFactor() + delta));
  mainWin.webContents.setZoomFactor(z);
}

/* ---------- التحديثات الفورية ---------- */
const updater = require('./updater');

/* ---------- IPC ---------- */
ipcMain.handle('print', (_e, opts) => printCurrent(opts || {}));
ipcMain.handle('export-pdf', () => exportPdf());
ipcMain.handle('export-table', (_e, payload) => exportTable(payload));
ipcMain.handle('app-info', () => ({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, os: process.platform }));
ipcMain.handle('update-status', () => updater.getStatus());
ipcMain.handle('update-check', () => updater.checkNow());
ipcMain.handle('update-install', () => updater.installNow());
ipcMain.handle('update-open', () => updater.openFile());

app.whenReady().then(() => {
  createWindow();
  buildMenu();
  updater.init({ window: mainWin });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

/* إشارة إغلاق من النظام (تسجيل خروج، إعادة تشغيل، قفل الجهاز):
   بنقفل التطبيق بهدوء بدل ما الإشارة تقتله في النص، عشان التحديث اللي
   اتنزّل يتثبّت بدل ما يضيع. */
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(sig, () => { try { app.quit(); } catch (e) { process.exit(0); } });
}
