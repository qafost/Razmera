/* ============================================
   RAZMERA — لوحة تحكم المتجر (admin.html)
   --------------------------------------------
   - دخول بحساب Google الخاص بالمتجر بس
     (window.RAZMERA_ADMIN.email + قواعد Firestore)
   - الطلبات: بتتسجل من صفحة إتمام الطلب على
     collection اسمها orders — ومن هنا بنأكد
     ونشحن ونسلّم (الحالة بتظهر للعميلة في «طلباتي»)
   - الفواتير: إنشاء من طلب أو يدوي، لينك عام
     للعميلة (invoice.html) + طباعة
   - المنتجات: إضافة وتعديل — بتظهر في المتجر
     على طول (js/data.js بيقرأ من نفس الـ collection)
   ============================================ */
'use strict';

const ADMIN_EMAIL = (window.RAZMERA_ADMIN || {}).email || '';
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const STATUS_FLOW = { new: 'confirmed', confirmed: 'shipped', shipped: 'delivered' };
const STATUS_LABELS = {
  new: 'جديد', confirmed: 'اتأكد', shipped: 'في الطريق',
  delivered: 'اتسلّم ✓', cancelled: 'ملغي'
};
const ADVANCE_LABELS = { new: 'تأكيد الطلب', confirmed: 'تم الشحن', shipped: 'تم التسليم' };

const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');

function formatPrice(n) { return Number(n || 0).toLocaleString('en-EG') + ' ج.م'; }
function arNum(n) { return Number(n || 0).toLocaleString('ar-EG'); }
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function orderDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
}
function phoneIntl(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '2' + d; // 01... → 201...
  return d;
}
function waLink(phone, text) {
  return `https://wa.me/${phoneIntl(phone)}?text=${encodeURIComponent(text)}`;
}

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => { el.hidden = true; }, 300);
  }, 2200);
}

/* ---------- Firebase ---------- */
let db = null, auth = null, fsMod = null, authMod = null;
async function initFirebase() {
  if (db) return;
  const appMod = await import(FB + 'firebase-app.js');
  fsMod = await import(FB + 'firebase-firestore.js');
  authMod = await import(FB + 'firebase-auth.js');
  const app = appMod.getApps().length
    ? appMod.getApp()
    : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
  db = fsMod.getFirestore(app);
  auth = authMod.getAuth(app);
}

/* ---------- التنقل بين الشاشات ---------- */
const VIEWS = ['orders', 'order', 'invoices', 'invoice-form', 'invoice-view', 'products', 'product-form'];
function showView(name) {
  VIEWS.forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.hidden = v !== name;
  });
  document.querySelectorAll('.ad-tab').forEach(t => {
    t.classList.toggle('on', t.dataset.v === name ||
      (t.dataset.v === 'orders' && name === 'order') ||
      (t.dataset.v === 'invoices' && (name === 'invoice-form' || name === 'invoice-view')) ||
      (t.dataset.v === 'products' && name === 'product-form'));
  });
  window.scrollTo({ top: 0 });
}

/* ---------- بيانات الديمو للمعاينة ---------- */
const DEMO_ORDERS = [
  { code: 'RZ-3FGA9', createdAt: new Date().toISOString(), status: 'new',
    items: [{ id: 'sample-1', name: 'طقم ساتان كلاسيك', price: 850, qty: 1 }],
    subtotal: 850, delivery: 100, total: 950,
    name: 'سارة محمد', phone: '01001234567', gov: 'الجيزة',
    address: '٢٠ شارع الهرم الرئيسي، برج النور، الدور الخامس', notes: 'الاتصال قبل التوصيل' },
  { code: 'RZ-KP2WD', createdAt: new Date(Date.now() - 86400000).toISOString(), status: 'confirmed',
    items: [{ id: 'sample-2', name: 'روب حرير بحزام', price: 960, qty: 1 },
            { id: 'sample-3', name: 'قميص نوم قطن', price: 650, qty: 2 }],
    subtotal: 2260, delivery: 100, total: 2360,
    name: 'منى علي', phone: '01122334455', gov: 'القاهرة', address: '٧ شارع مصدق، الدقي', notes: '' },
  { code: 'RZ-Q8MTB', createdAt: new Date(Date.now() - 2 * 86400000).toISOString(), status: 'shipped',
    items: [{ id: 'sample-4', name: 'طقم دانتيل فاخر', price: 1450, qty: 1 }],
    subtotal: 1450, delivery: 100, total: 1550,
    name: 'هبة السيد', phone: '01233445566', gov: 'الإسكندرية', address: '١٢ شارع فؤاد، سموحة', notes: '' }
];
const DEMO_INVOICES = [
  { num: 'INV-1042', orderCode: 'RZ-KP2WD', createdAt: new Date().toISOString(),
    name: 'منى علي', phone: '01122334455', gov: 'القاهرة', address: '٧ شارع مصدق، الدقي',
    items: [{ name: 'روب حرير بحزام', qty: 1, price: 960 }, { name: 'قميص نوم قطن', qty: 2, price: 650 }],
    subtotal: 2260, delivery: 100, total: 2360 }
];
const DEMO_PRODUCTS = [
  { id: 'sample-1', name: 'طقم ساتان كلاسيك', price: 850, category: 'lingerie', isNew: true, image: 'assets/products/p1.png' },
  { id: 'sample-2', name: 'روب حرير بحزام', price: 960, oldPrice: 1200, category: 'lingerie', discount: 'خصم ٢٠٪', image: 'assets/products/p2.png' },
  { id: 'sample-3', name: 'قميص نوم قطن', price: 650, category: 'lingerie', isNew: true, image: 'assets/products/p3.png' },
  { id: 'sample-5', name: 'طقم سرير قطن مصري', price: 2400, category: 'homeware', image: 'assets/products/p5.png' }
];

let ordersCache = [];
let productsCache = [];
let invoicesCache = [];

/* ---------- الطلبات ---------- */
async function loadOrders() {
  if (DEMO) { ordersCache = DEMO_ORDERS; renderOrders(); return; }
  const snap = await fsMod.getDocs(fsMod.collection(db, 'orders'));
  ordersCache = snap.docs.map(d => d.data())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  renderOrders();
}

function orderChip(status) {
  return `<span class="ad-chip ${esc(status)}">${STATUS_LABELS[status] || esc(status)}</span>`;
}

function renderOrders() {
  const now = new Date();
  const thisMonth = ordersCache.filter(o => {
    const d = new Date(o.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const sales = thisMonth.filter(o => o.status !== 'cancelled')
    .reduce((s, o) => s + (o.total || 0), 0);
  document.getElementById('stat-new').textContent = arNum(ordersCache.filter(o => o.status === 'new').length);
  document.getElementById('stat-month').textContent = arNum(thisMonth.length);
  document.getElementById('stat-sales').textContent = sales.toLocaleString('en-EG');

  const wrap = document.getElementById('orders-list');
  if (ordersCache.length === 0) {
    wrap.innerHTML = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">
      مفيش طلبات لسه — أول طلب هيظهر هنا على طول.</div>`;
    return;
  }
  wrap.innerHTML = ordersCache.map(o => {
    const itemsSummary = (o.items || []).map(it => `${esc(it.name)} ×${arNum(it.qty)}`).join(' + ');
    const advance = STATUS_FLOW[o.status]
      ? `<button class="ad-btn solid" data-advance="${esc(o.code)}">${ADVANCE_LABELS[o.status]}</button>` : '';
    return `
    <div class="ad-order"${o.status === 'delivered' || o.status === 'cancelled' ? ' style="opacity:.75"' : ''}>
      <div class="ad-order-top">
        <b dir="ltr">${esc(o.code)}</b>
        ${orderChip(o.status)}
      </div>
      <div class="ad-order-meta">
        <b>${esc(o.name)}</b> · ${esc(o.gov)} · <span dir="ltr">${esc(o.phone)}</span><br>
        ${itemsSummary} · الإجمالي <b>${formatPrice(o.total)}</b><br>
        <span style="font-size:12px;">${orderDate(o.createdAt)}</span>
      </div>
      <div class="ad-order-actions">
        ${advance}
        <button class="ad-btn" data-details="${esc(o.code)}">التفاصيل</button>
        <a class="ad-btn gold" href="${waLink(o.phone, 'أهلاً ' + o.name + '، معاكي متجر رازميرا بخصوص طلبك رقم ' + o.code)}" target="_blank" rel="noopener">واتساب العميلة</a>
      </div>
    </div>`;
  }).join('');
}

async function advanceOrder(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o || !STATUS_FLOW[o.status]) return;
  const next = STATUS_FLOW[o.status];
  if (DEMO) { o.status = next; renderOrders(); toast('اتحدّثت الحالة (ديمو)'); return; }
  await fsMod.updateDoc(fsMod.doc(db, 'orders', code), { status: next });
  o.status = next;
  renderOrders();
  toast('اتحدّثت الحالة ✓');
}

async function cancelOrder(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o) return;
  if (!confirm(`إلغاء الطلب ${code}؟`)) return;
  if (DEMO) { o.status = 'cancelled'; renderOrderDetail(code); renderOrders(); return; }
  await fsMod.updateDoc(fsMod.doc(db, 'orders', code), { status: 'cancelled' });
  o.status = 'cancelled';
  renderOrderDetail(code);
  renderOrders();
  toast('اتلغى الطلب');
}

function stepperHtml(status) {
  if (status === 'cancelled') return '<p style="color:#A33B2E; font-weight:500;">الطلب ده اتلغى.</p>';
  const steps = [
    { key: 'new', label: 'استلمنا الطلب' }, { key: 'confirmed', label: 'تم تأكيد الطلب' },
    { key: 'shipped', label: 'في الطريق' }, { key: 'delivered', label: 'تم التسليم' }
  ];
  const now = steps.findIndex(s => s.key === status);
  const idx = now === -1 ? 0 : now;
  return `<ol class="stepper" style="margin-bottom:14px;">` + steps.map((s, i) => {
    const cls = i < idx ? 'done' : (i === idx ? 'now' : '');
    return `<li class="step ${cls}"><span class="dot"></span><span class="step-label">${s.label}</span></li>`;
  }).join('') + '</ol>';
}

function renderOrderDetail(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o) return;
  const advance = STATUS_FLOW[o.status]
    ? `<button class="ad-btn solid" data-advance="${esc(o.code)}">${ADVANCE_LABELS[o.status]}</button>` : '';
  const cancel = (o.status === 'new' || o.status === 'confirmed')
    ? `<button class="ad-btn" data-cancel="${esc(o.code)}" style="border-color:#A33B2E; color:#A33B2E;">إلغاء الطلب</button>` : '';
  document.getElementById('order-detail').innerHTML = `
    <div class="ad-head">
      <h1>طلب <span dir="ltr" style="font-family:var(--font-latin); font-size:19px;">${esc(o.code)}</span></h1>
      ${orderChip(o.status)}
    </div>
    <section class="co-card">
      <h2 class="co-card-title">العميلة</h2>
      <div class="co-row"><span>الاسم</span><b>${esc(o.name)}</b></div>
      <div class="co-row"><span>الموبايل</span><b dir="ltr">${esc(o.phone)}</b></div>
      <div class="co-row"><span>المحافظة</span><b>${esc(o.gov)}</b></div>
      <div class="co-row"><span>العنوان</span><b style="max-width:60%; text-align:left;">${esc(o.address)}</b></div>
      ${o.notes ? `<div class="co-row"><span>ملاحظات</span><b>${esc(o.notes)}</b></div>` : ''}
      <div class="co-row"><span>التاريخ</span><b>${orderDate(o.createdAt)}</b></div>
      <div class="ad-order-actions" style="margin-top:12px;">
        <a class="ad-btn gold" href="tel:${esc(o.phone)}">اتصال</a>
        <a class="ad-btn gold" href="${waLink(o.phone, 'أهلاً ' + o.name + '، معاكي متجر رازميرا بخصوص طلبك رقم ' + o.code)}" target="_blank" rel="noopener">واتساب العميلة</a>
      </div>
    </section>
    <section class="co-card">
      <h2 class="co-card-title">الأصناف</h2>
      ${(o.items || []).map(it => `
        <div class="co-row"><span>${esc(it.name)} ×${arNum(it.qty)}</span><b>${formatPrice(it.price * it.qty)}</b></div>`).join('')}
      <div class="co-rows">
        <div class="co-row"><span>المجموع</span><b>${formatPrice(o.subtotal)}</b></div>
        <div class="co-row"><span>التوصيل</span><b>${formatPrice(o.delivery ?? 100)}</b></div>
        <div class="co-row total"><span>الإجمالي (دفع عند الاستلام)</span><b>${formatPrice(o.total)}</b></div>
      </div>
    </section>
    <section class="co-card">
      <h2 class="co-card-title">حالة الطلب</h2>
      ${stepperHtml(o.status)}
      <div class="ad-order-actions">
        ${advance}
        <button class="ad-btn gold" data-invoice-from="${esc(o.code)}">إنشاء فاتورة</button>
        ${cancel}
      </div>
    </section>`;
  showView('order');
}

/* ---------- الفواتير ---------- */
async function loadInvoices() {
  if (DEMO) { invoicesCache = DEMO_INVOICES; renderInvoices(); return; }
  const snap = await fsMod.getDocs(fsMod.collection(db, 'invoices'));
  invoicesCache = snap.docs.map(d => d.data())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  renderInvoices();
}

function renderInvoices() {
  const wrap = document.getElementById('invoices-list');
  if (invoicesCache.length === 0) {
    wrap.innerHTML = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">
      مفيش فواتير لسه — اعمليها من صفحة الطلب أو بزرار «فاتورة جديدة».</div>`;
    return;
  }
  wrap.innerHTML = invoicesCache.map(inv => `
    <div class="ad-order">
      <div class="ad-order-top"><b dir="ltr">${esc(inv.num)}</b>
        ${inv.orderCode ? `<span class="ad-chip confirmed">للطلب ${esc(inv.orderCode)}</span>` : '<span class="ad-chip confirmed">يدوية</span>'}
      </div>
      <div class="ad-order-meta"><b>${esc(inv.name)}</b> · ${orderDate(inv.createdAt)} · <b>${formatPrice(inv.total)}</b></div>
      <div class="ad-order-actions">
        <button class="ad-btn" data-inv-view="${esc(inv.num)}">عرض</button>
        <a class="ad-btn gold" href="${waLink(inv.phone, 'فاتورتك من رازميرا رقم ' + inv.num + ' بإجمالي ' + formatPrice(inv.total) + ' (دفع عند الاستلام) — التفاصيل: ' + invoiceUrl(inv.num))}" target="_blank" rel="noopener">إرسال واتساب</a>
      </div>
    </div>`).join('');
}

function invoiceUrl(num) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${base}invoice.html?num=${encodeURIComponent(num)}`;
}

/* فورم الفاتورة */
let invItems = [];
function openInvoiceForm(fromOrder) {
  invItems = fromOrder
    ? fromOrder.items.map(it => ({ name: it.name, qty: it.qty, price: it.price }))
    : [{ name: '', qty: 1, price: '' }];
  document.getElementById('inf-name').value = fromOrder?.name || '';
  document.getElementById('inf-phone').value = fromOrder?.phone || '';
  document.getElementById('inf-gov').value = fromOrder?.gov || '';
  document.getElementById('inf-address').value = fromOrder?.address || '';
  document.getElementById('inf-delivery').value = fromOrder?.delivery ?? 100;
  document.getElementById('inf-order-code').value = fromOrder?.code || '';
  renderInvItems();
  calcInvTotals();
  showView('invoice-form');
}

function renderInvItems() {
  document.getElementById('inf-items').innerHTML = invItems.map((it, i) => `
    <div class="inv-item-row">
      <input type="text" placeholder="اسم الصنف" value="${esc(it.name)}" data-inv-name="${i}">
      <input type="number" min="1" value="${it.qty}" data-inv-qty="${i}" dir="ltr">
      <input type="number" min="0" placeholder="السعر" value="${it.price}" data-inv-price="${i}" dir="ltr">
      <button type="button" class="inv-del" data-inv-del="${i}" aria-label="حذف">×</button>
    </div>`).join('');
}

function readInvItems() {
  invItems.forEach((it, i) => {
    it.name = document.querySelector(`[data-inv-name="${i}"]`).value.trim();
    it.qty = Math.max(1, parseInt(document.querySelector(`[data-inv-qty="${i}"]`).value) || 1);
    it.price = parseFloat(document.querySelector(`[data-inv-price="${i}"]`).value) || 0;
  });
}

function calcInvTotals() {
  readInvItems();
  const sub = invItems.reduce((s, it) => s + it.price * it.qty, 0);
  const del = parseFloat(document.getElementById('inf-delivery').value) || 0;
  document.getElementById('inf-subtotal').textContent = formatPrice(sub);
  document.getElementById('inf-total').textContent = formatPrice(sub + del);
}

async function nextInvoiceNumber() {
  if (DEMO) return 'INV-' + (1042 + invoicesCache.length + 1);
  const ref = fsMod.doc(db, 'counters', 'invoices');
  return await fsMod.runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const next = snap.exists() ? (snap.data().next || 1001) : 1001;
    tx.set(ref, { next: next + 1 });
    return 'INV-' + next;
  });
}

async function saveInvoice() {
  readInvItems();
  const items = invItems.filter(it => it.name && it.price > 0);
  const name = document.getElementById('inf-name').value.trim();
  const phone = document.getElementById('inf-phone').value.trim();
  if (!name || items.length === 0) {
    toast('اكتبي اسم العميلة وصنف واحد على الأقل');
    return;
  }
  const sub = items.reduce((s, it) => s + it.price * it.qty, 0);
  const del = parseFloat(document.getElementById('inf-delivery').value) || 0;
  const inv = {
    num: await nextInvoiceNumber(),
    orderCode: document.getElementById('inf-order-code').value.trim() || null,
    createdAt: new Date().toISOString(),
    name, phone,
    gov: document.getElementById('inf-gov').value.trim(),
    address: document.getElementById('inf-address').value.trim(),
    items, subtotal: sub, delivery: del, total: sub + del
  };
  if (!DEMO) {
    await fsMod.setDoc(fsMod.doc(db, 'invoices', inv.num), inv);
  }
  invoicesCache.unshift(inv);
  renderInvoices();
  renderInvoiceView(inv.num);
  toast('الفاتورة اتسجلت ✓');
}

function renderInvoiceView(num) {
  const inv = invoicesCache.find(x => x.num === num);
  if (!inv) return;
  document.getElementById('invoice-view-body').innerHTML = `
    <div class="ad-head">
      <h1>فاتورة <span dir="ltr" style="font-family:var(--font-latin); font-size:19px;">${esc(inv.num)}</span></h1>
    </div>
    <div class="inv-card" id="inv-print">
      <div class="inv-head">
        <img src="assets/logo-wordmark.png" alt="RAZMERA">
        <div class="inv-num"><b>${esc(inv.num)}</b><span>${orderDate(inv.createdAt)}</span></div>
      </div>
      <div class="inv-meta">
        <b>العميلة:</b> ${esc(inv.name)}${inv.phone ? ' · <span dir="ltr">' + esc(inv.phone) + '</span>' : ''}<br>
        ${inv.address ? `<b>العنوان:</b> ${esc(inv.gov ? inv.gov + ' — ' : '')}${esc(inv.address)}<br>` : ''}
        <b>طريقة الدفع:</b> دفع عند الاستلام
        ${inv.orderCode ? `<br><b>رقم الطلب:</b> <span dir="ltr">${esc(inv.orderCode)}</span>` : ''}
      </div>
      <table class="inv-table">
        <thead><tr><th>الصنف</th><th>الكمية</th><th class="num">السعر</th><th class="num">الإجمالي</th></tr></thead>
        <tbody>
          ${inv.items.map(it => `<tr><td>${esc(it.name)}</td><td>${arNum(it.qty)}</td>
            <td class="num">${Number(it.price).toLocaleString('en-EG')}</td>
            <td class="num">${Number(it.price * it.qty).toLocaleString('en-EG')}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="inv-totals">
        <div class="row"><span>المجموع</span><span>${formatPrice(inv.subtotal)}</span></div>
        <div class="row"><span>التوصيل</span><span>${formatPrice(inv.delivery)}</span></div>
        <div class="row grand"><span>الإجمالي</span><span>${formatPrice(inv.total)}</span></div>
      </div>
      <div class="inv-foot">رازميرا — لانجري وهوم وير · واتساب <span dir="ltr">+20 15 50218946</span> · تغليف سري دايمًا</div>
    </div>
    <div class="ad-order-actions no-print" style="justify-content:center;">
      <a class="ad-btn solid" href="${waLink(inv.phone, 'فاتورتك من رازميرا رقم ' + inv.num + ' بإجمالي ' + formatPrice(inv.total) + ' (دفع عند الاستلام) — التفاصيل: ' + invoiceUrl(inv.num))}" target="_blank" rel="noopener">إرسال للعميلة واتساب</a>
      <button class="ad-btn" onclick="window.print()">طباعة / PDF</button>
    </div>`;
  showView('invoice-view');
}

/* ---------- المنتجات ---------- */
async function loadProducts() {
  if (DEMO) { productsCache = DEMO_PRODUCTS; renderProducts(); return; }
  const snap = await fsMod.getDocs(fsMod.collection(db, 'products'));
  productsCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderProducts();
}

function renderProducts() {
  const wrap = document.getElementById('products-list');
  const seedBtn = document.getElementById('seed-products');
  seedBtn.hidden = productsCache.length !== 0;
  if (productsCache.length === 0) {
    wrap.innerHTML = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">
      مفيش منتجات متسجلة في قاعدة البيانات لسه — المتجر شغال دلوقتي بالمنتجات المؤقتة.</div>`;
    return;
  }
  const CAT = { lingerie: 'لانجري', homeware: 'هوم وير' };
  wrap.innerHTML = productsCache.map(p => `
    <div class="ad-prod"${p.hidden ? ' style="opacity:.55"' : ''}>
      <img src="${esc(p.image || 'assets/favicon.png')}" alt="">
      <div class="ad-prod-info">
        <b>${esc(p.name)}${p.hidden ? ' (مخفي)' : ''}</b>
        <span>${CAT[p.category] || esc(p.category)} · ${formatPrice(p.price)}${p.oldPrice ? ' · <s>' + Number(p.oldPrice).toLocaleString('en-EG') + '</s>' : ''}${p.isNew ? ' · <b style="color:var(--gold-deep)">جديد</b>' : ''}${p.bestseller ? ' · الأكثر مبيعًا' : ''}</span>
      </div>
      <button class="ad-btn" data-prod-edit="${esc(p.id)}">تعديل</button>
    </div>`).join('');
}

/* استيراد الكتالوج المؤقت الحالي كنقطة بداية */
async function seedProducts() {
  const current = await window.RAZMERA_DATA.getProducts('all');
  for (const p of current) {
    const { id, ...data } = p;
    await fsMod.setDoc(fsMod.doc(db, 'products', id), data);
  }
  toast('اتسجلت المنتجات الحالية ✓');
  await loadProducts();
}

let editingProductId = null;
function openProductForm(id) {
  const p = id ? productsCache.find(x => x.id === id) : null;
  editingProductId = p ? p.id : null;
  document.getElementById('pf-title').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  document.getElementById('pf-name').value = p?.name || '';
  document.getElementById('pf-price').value = p?.price ?? '';
  document.getElementById('pf-oldprice').value = p?.oldPrice ?? '';
  document.getElementById('pf-category').value = p?.category || 'lingerie';
  document.getElementById('pf-desc').value = p?.description || '';
  document.getElementById('pf-image-url').value = (p?.image && !p.image.startsWith('data:')) ? p.image : '';
  document.getElementById('pf-new').classList.toggle('on', !!p?.isNew);
  document.getElementById('pf-best').classList.toggle('on', !!p?.bestseller);
  document.getElementById('pf-hidden').classList.toggle('on', !!p?.hidden);
  const prev = document.getElementById('pf-preview');
  prev.innerHTML = p?.image ? `<img src="${esc(p.image)}" alt="">` : '<span>من غير<br>صورة</span>';
  showView('product-form');
}

function readSwitch(id) { return document.getElementById(id).classList.contains('on'); }

/* ضغط صورة المنتج لتتخزن داخل Firestore (مجانًا) */
let uploadedImageData = null;
function handleImageFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 900;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.82;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 700_000 && quality > 0.4) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      uploadedImageData = dataUrl;
      document.getElementById('pf-preview').innerHTML = `<img src="${dataUrl}" alt="">`;
      document.getElementById('pf-image-url').value = '';
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function saveProduct() {
  const name = document.getElementById('pf-name').value.trim();
  const price = parseFloat(document.getElementById('pf-price').value);
  if (!name || !(price > 0)) { toast('اكتبي اسم المنتج وسعره'); return; }
  const oldPrice = parseFloat(document.getElementById('pf-oldprice').value) || null;
  const imageUrl = document.getElementById('pf-image-url').value.trim();
  const data = {
    name, price,
    oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
    category: document.getElementById('pf-category').value,
    description: document.getElementById('pf-desc').value.trim() || null,
    image: uploadedImageData || imageUrl || null,
    isNew: readSwitch('pf-new'),
    bestseller: readSwitch('pf-best'),
    hidden: readSwitch('pf-hidden'),
    discount: oldPrice && oldPrice > price ? `خصم ${arNum(Math.round((1 - price / oldPrice) * 100))}٪` : null,
    updatedAt: new Date().toISOString()
  };
  const id = editingProductId || 'p-' + Date.now().toString(36);
  if (DEMO) {
    const existing = productsCache.find(x => x.id === id);
    if (existing) Object.assign(existing, data); else productsCache.unshift({ id, ...data });
    renderProducts(); showView('products'); toast('اتحفظ (ديمو)');
    return;
  }
  await fsMod.setDoc(fsMod.doc(db, 'products', id), { id, ...data });
  toast('المنتج اتحفظ — ظاهر في المتجر ✓');
  uploadedImageData = null;
  await loadProducts();
  showView('products');
}

/* ---------- الدخول ---------- */
async function signIn() {
  try {
    const provider = new authMod.GoogleAuthProvider();
    await authMod.signInWithPopup(auth, provider);
  } catch (e) {
    toast('الدخول ما تمش — جربي تاني');
  }
}

function onUser(user) {
  const gate = document.getElementById('view-gate');
  const app = document.getElementById('ad-app');
  if (user && user.email === ADMIN_EMAIL) {
    gate.hidden = true;
    app.hidden = false;
    document.getElementById('ad-tabs').hidden = false;
    document.getElementById('owner-email').textContent = user.email;
    Promise.all([loadOrders(), loadInvoices(), loadProducts()])
      .catch(() => toast('في مشكلة في تحميل البيانات — راجعي النت'));
  } else {
    app.hidden = true;
    gate.hidden = false;
    document.getElementById('ad-tabs').hidden = true;
    if (user) {
      document.getElementById('gate-msg').textContent =
        `الحساب ${user.email} مش حساب المتجر. سجّلي دخولك بالحساب الصحيح.`;
      authMod.signOut(auth);
    }
  }
}

/* ---------- تشغيل ---------- */
(async function init() {
  /* التبويبات */
  document.querySelectorAll('.ad-tab').forEach(t => {
    t.addEventListener('click', e => { e.preventDefault(); showView(t.dataset.v); });
  });
  document.getElementById('back-to-orders').addEventListener('click', () => showView('orders'));

  /* أكشنات بالتفويض */
  document.addEventListener('click', e => {
    const t = e.target;
    const adv = t.closest('[data-advance]');
    if (adv) { advanceOrder(adv.dataset.advance); return; }
    const det = t.closest('[data-details]');
    if (det) { renderOrderDetail(det.dataset.details); return; }
    const can = t.closest('[data-cancel]');
    if (can) { cancelOrder(can.dataset.cancel); return; }
    const invFrom = t.closest('[data-invoice-from]');
    if (invFrom) {
      const o = ordersCache.find(x => x.code === invFrom.dataset.invoiceFrom);
      openInvoiceForm(o); return;
    }
    const invView = t.closest('[data-inv-view]');
    if (invView) { renderInvoiceView(invView.dataset.invView); return; }
    const prodEdit = t.closest('[data-prod-edit]');
    if (prodEdit) { openProductForm(prodEdit.dataset.prodEdit); return; }
    const invDel = t.closest('[data-inv-del]');
    if (invDel) { readInvItems(); invItems.splice(Number(invDel.dataset.invDel), 1); renderInvItems(); calcInvTotals(); return; }
  });

  /* الفاتورة */
  document.getElementById('new-invoice').addEventListener('click', () => openInvoiceForm(null));
  document.getElementById('inf-add-item').addEventListener('click', () => {
    readInvItems(); invItems.push({ name: '', qty: 1, price: '' }); renderInvItems();
  });
  document.getElementById('inf-items').addEventListener('input', calcInvTotals);
  document.getElementById('inf-delivery').addEventListener('input', calcInvTotals);
  document.getElementById('inf-save').addEventListener('click', saveInvoice);

  /* المنتجات */
  document.getElementById('new-product').addEventListener('click', () => openProductForm(null));
  document.getElementById('seed-products').addEventListener('click', seedProducts);
  document.getElementById('pf-save').addEventListener('click', saveProduct);
  document.getElementById('pf-image-file').addEventListener('change', e => {
    if (e.target.files[0]) handleImageFile(e.target.files[0]);
  });
  ['pf-new', 'pf-best', 'pf-hidden'].forEach(id => {
    document.getElementById(id).addEventListener('click', () =>
      document.getElementById(id).classList.toggle('on'));
  });

  /* الدخول */
  document.getElementById('gate-signin').addEventListener('click', signIn);
  document.getElementById('sign-out').addEventListener('click', () => authMod.signOut(auth));

  if (DEMO) {
    document.getElementById('view-gate').hidden = true;
    document.getElementById('ad-app').hidden = false;
    document.getElementById('ad-tabs').hidden = false;
    document.getElementById('owner-email').textContent = ADMIN_EMAIL + ' (معاينة)';
    loadOrders(); loadInvoices(); loadProducts();
    const v = params.get('view');
    if (v === 'order') renderOrderDetail('RZ-3FGA9');
    else if (v === 'invoice-view') renderInvoiceView('INV-1042');
    else if (v === 'invoice-form') openInvoiceForm(DEMO_ORDERS[1]);
    else if (v === 'product-form') openProductForm(null);
    else if (v) showView(v);
    return;
  }

  await initFirebase();
  authMod.onAuthStateChanged(auth, onUser);
})();
