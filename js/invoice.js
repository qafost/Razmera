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

  function render(inv, whatsapp) {
    const wa = whatsapp || '201550218946';
    body.innerHTML = `
      <div class="inv-card" id="inv-print">
        <div class="inv-head">
          <img src="assets/logo-wordmark.png" alt="RAZMERA">
          <div class="inv-num"><b>${esc(inv.num)}</b><span>${orderDate(inv.createdAt)}</span></div>
        </div>
        <div class="inv-meta">
          <b>العميلة:</b> ${esc(inv.name)}<br>
          ${inv.address ? `<b>العنوان:</b> ${esc(inv.gov ? inv.gov + ' — ' : '')}${esc(inv.address)}<br>` : ''}
          <b>طريقة الدفع:</b> دفع عند الاستلام
          ${inv.orderCode ? `<br><b>رقم الطلب:</b> <span dir="ltr">${esc(inv.orderCode)}</span>` : ''}
        </div>
        <table class="inv-table">
          <thead><tr><th>الصنف</th><th>الكمية</th><th class="num">السعر</th><th class="num">الإجمالي</th></tr></thead>
          <tbody>
            ${(inv.items || []).map(it => `<tr><td>${esc(it.name)}</td><td>${arNum(it.qty)}</td>
              <td class="num">${Number(it.price).toLocaleString('en-EG')}</td>
              <td class="num">${Number(it.price * it.qty).toLocaleString('en-EG')}</td></tr>`).join('')}
          </tbody>
        </table>
        <div class="inv-totals">
          <div class="row"><span>المجموع</span><span>${formatPrice(inv.subtotal)}</span></div>
          <div class="row"><span>التوصيل</span><span>${formatPrice(inv.delivery)}</span></div>
          <div class="row grand"><span>الإجمالي</span><span>${formatPrice(inv.total)}</span></div>
        </div>
        <div class="inv-foot">رازميرا — لانجري وهوم وير · واتساب <span dir="ltr">+${esc(wa)}</span> · تغليف سري دايمًا</div>
      </div>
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
    let whatsapp = null;
    try {
      const st = await fsMod.getDoc(fsMod.doc(db, 'settings', 'site'));
      if (st.exists() && st.data().whatsapp) whatsapp = st.data().whatsapp;
    } catch (e) { /* الرقم الافتراضي */
    }
    render({ num: snap.data().num || num, ...snap.data() }, whatsapp);
  }).catch(() => {
    showMsg(num, 'حصلت مشكلة في تحميل الفاتورة — جرّبي تاني بعد شوية.');
  });
})();
