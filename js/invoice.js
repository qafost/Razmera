/* RAZMERA — صفحة فاتورة عامة (قراءة فقط) */
(function () {
  'use strict';

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }
  function arNum(n) { return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
  function formatPrice(n) { return Number(n || 0).toLocaleString('en-EG') + ' ج.م'; }
  function orderDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return ''; }
  }

  const qs = new URLSearchParams(location.search);
  const token = qs.get('t');
  const num = token ? 'فاتورة' : qs.get('num');
  const body = document.getElementById('inv-body');

  function showMsg(title, text) {
    body.innerHTML = `<div class="ad-msg"><b>${esc(title)}</b>${esc(text)}</div>`;
  }

  function render(inv, whatsapp, design) {
    const wa = whatsapp || '201550218946';
    const P = window.RZ_PRINT;
    const d = P ? P.merge(design || {}) : null;
    if (d && !design) { d.footer2 = 'تغليف سري دايمًا · واتساب <span dir="ltr">+' + esc(wa) + '</span>'; }
    body.innerHTML = `
      <div class="inv-card" id="inv-print">${P ? P.render(inv, d) : esc(inv.num)}</div>
      <div class="no-print" style="text-align:center;">
        <button class="cta wide" onclick="window.print()">طباعة / حفظ PDF</button>
      </div>`;
  }

  if (!num) {
    showMsg('فاتورة', 'اللينك ده ناقص رقم الفاتورة.');
    return;
  }

  if (!window.RAZMERA_FIREBASE_CONFIG || !window.RAZMERA_FIREBASE_CONFIG.projectId) {
    showMsg(num, 'الفاتورة مش متاحة دلوقتي — جرّبي تاني بعد شوية.');
    return;
  }

  showMsg(num, 'جاري تحميل الفاتورة…');

  Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]).then(async ([appMod, fsMod]) => {
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    const db = fsMod.getFirestore(app);
    const snap = await Promise.race([
      token ? fsMod.getDoc(fsMod.doc(db, 'invoices_public', token))
            : fsMod.getDoc(fsMod.doc(db, 'invoices', num)),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))
    ]);
    if (!snap.exists()) {
      showMsg(num, 'مفيش فاتورة بالرقم ده — اتأكدي من اللينك.');
      return;
    }
    let whatsapp = null, design = null;
    try {
      const [st, pd] = await Promise.all([
        fsMod.getDoc(fsMod.doc(db, 'settings', 'site')),
        fsMod.getDoc(fsMod.doc(db, 'settings', 'print')).catch(() => null)
      ]);
      if (st.exists() && st.data().whatsapp) whatsapp = st.data().whatsapp;
      if (pd && pd.exists()) design = pd.data();
    } catch (e) { /* الافتراضي */ }
    render({ num: snap.data().num || num, ...snap.data() }, whatsapp, design);
  }).catch(() => {
    showMsg(num, 'حصلت مشكلة في تحميل الفاتورة — جرّبي تاني بعد شوية.');
  });
})();
