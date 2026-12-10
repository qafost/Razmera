/* ============================================================
   RAZMERA — preload: الجسر الآمن بين الصفحة والتطبيق
   الصفحة بتشوف window.RAZMERA_DESKTOP_API بس (مفيش Node جوّاها).
   ============================================================ */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('RAZMERA_DESKTOP_API', {
  version: '1',
  /* طباعة الشاشة الحالية أو الفاتورة */
  print: (opts) => ipcRenderer.invoke('print', opts || {}),
  /* حفظ PDF على الجهاز */
  exportPdf: () => ipcRenderer.invoke('export-pdf'),
  /* تصدير جدول: { csv: '...', name: 'invoices' } */
  exportTable: (payload) => ipcRenderer.invoke('export-table', payload),
  appInfo: () => ipcRenderer.invoke('app-info'),
  /* التحديثات الفورية: الحالة بتيجي من التطبيق نفسه، والزرار بيقفل ويثبّت */
  updates: {
    status: () => ipcRenderer.invoke('update-status'),
    check: () => ipcRenderer.invoke('update-check'),
    install: () => ipcRenderer.invoke('update-install'),
    /* لما التثبيت التلقائي مش ممكن: بيفتح ملف deb في متجر البرامج */
    openFile: () => ipcRenderer.invoke('update-open'),
    onStatus: (cb) => {
      const h = (_e, st) => cb(st);
      ipcRenderer.on('update:status', h);
      return () => ipcRenderer.removeListener('update:status', h);
    }
  },
  /* أوامر من القوائم native (ملف/عرض/مساعدة) */
  onMenu: (cb) => {
    const h = (_e, cmd) => cb(cmd);
    ipcRenderer.on('menu', h);
    return () => ipcRenderer.removeListener('menu', h);
  }
});
