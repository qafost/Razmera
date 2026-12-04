/* ============================================
   RAZMERA — لوحة تحكم المتجر (admin.html)
   --------------------------------------------
   سيستم كامل لإدارة المتجر:
   - الرئيسية: إحصائيات + أحدث الطلبات + اختصارات
   - الطلبات: تأكيد/شحن/تسليم/إلغاء/حذف + واتساب العميلة
   - الفواتير: إنشاء من طلب أو يدوي + لينك عام + حذف
   - المنتجات: إضافة/تعديل/حذف/إخفاء + صور مضغوطة
   - الأقسام: إضافة/تعديل/حذف/ترتيب/إخفاء
   - محتوى الموقع: شريط الإعلان، الهيرو (نصوص وصور)،
     البانر، عناوين الأقسام، الفوتر
   - المودات: مواسم وأعياد (js/themes.js) بتتطبق
     على المتجر كله
   - الإعدادات: رسوم التوصيل + رقم الواتساب
   البيانات كلها على Firestore (مجاني):
   orders, invoices, products, categories, settings/site,
   media/{hero-*}, counters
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
  if (d.startsWith('0')) d = '2' + d;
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

/* ---------- نشر الباقة للمتجر ----------
   المتجر بيقرا باقة واحدة (settings/catalog_N) بدل كل منتج لوحده،
   فلازم تتحدث بعد أي تعديل. بتتم لوحدها بعد ٣ ثواني من آخر تعديل. */
const PUBLISH_PATHS = /^(products|categories|media)\/|^settings\/site$/;
let _pubTimer = null;
function wrapPublishHooks(ns) {
  const hook = fn => (ref, ...a) => {
    /* updatedAt على كل كتابة: الـ ERP بيعتمد عليه عشان يجيب الجديد بس */
    if (ref && ref.path && a.length && a[0] && typeof a[0] === 'object' && !Array.isArray(a[0])) {
      a = [Object.assign({}, a[0], { updatedAt: Date.now() })].concat(a.slice(1));
    }
    const res = fn(ref, ...a);
    if (ref && ref.path) admCacheClear(String(ref.path).split('/')[0]);
    if (ref && ref.path && PUBLISH_PATHS.test(ref.path)) {
      Promise.resolve(res).then(() => { clearTimeout(_pubTimer); _pubTimer = setTimeout(() => publishCatalog(true), 3000); }).catch(() => {});
    }
    return res;
  };
  return { ...ns, setDoc: hook(ns.setDoc), updateDoc: hook(ns.updateDoc), deleteDoc: hook(ns.deleteDoc) };
}
async function publishCatalog(silent) {
  if (DEMO) { if (!silent) toast('تجربة بس — مفيش نشر'); return; }
  try {
    const [ps, cs, st, old] = await Promise.all([
      fsMod.getDocs(fsMod.collection(db, 'products')),
      fsMod.getDocs(fsMod.collection(db, 'categories')),
      fsMod.getDoc(fsMod.doc(db, 'settings', 'site')),
      fsMod.getDoc(fsMod.doc(db, 'settings', 'catalog_0'))
    ]);
    const json = JSON.stringify({
      products: ps.docs.map(d => ({ id: d.id, ...d.data() })),
      categories: cs.docs.map(d => ({ id: d.id, ...d.data() })),
      settings: st.exists() ? st.data() : {}
    });
    const SIZE = 400000, parts = Math.max(1, Math.ceil(json.length / SIZE)), v = Date.now();
    for (let i = 0; i < parts; i++) {
      await fsMod.setDoc(fsMod.doc(db, 'settings', 'catalog_' + i), { parts, v, d: json.slice(i * SIZE, (i + 1) * SIZE) });
    }
    await fsMod.setDoc(fsMod.doc(db, 'settings', 'catalog_v'), { v });   // آخر حاجة: المتاجر بتشوف النسخة الجديدة بعد ما الأجزاء تكمل
    const oldParts = old.exists() ? (old.data().parts || 1) : 0;
    for (let i = parts; i < oldParts; i++) await fsMod.deleteDoc(fsMod.doc(db, 'settings', 'catalog_' + i));
    if (!silent) toast(`اتنشر المتجر ✓ (${arNum(ps.size)} منتج)`);
  } catch (e) {
    console.error('publish', e);
    toast('النشر فشل — جرّبي زرار «نشر المتجر» من الإعدادات');
  }
}

/* ---------- كاش القراءة (تقليل قراءات Firestore) ----------
   نفس فكرة الـ ERP: بنقرا من كاش المتصفح لو لسه صالح، وبنعرض القديم
   فورًا ونجيب الجديد في الخلفية. أي كتابة بتلغي كاش المجموعة. */
const RC_TTL = { orders: 60000, invoices: 60000, products: 300000, categories: 600000, users: 120000, shifts: 60000 };
const RC = name => 'rz.adm.' + name;
function lsGet(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function admCacheClear(col) { try { localStorage.removeItem(RC(col)); } catch (e) {} }
const _admFlight = {};
const ADM = window.ADM_METER = { reads: 0, cached: 0 };
async function admCacheDocs(col) { try { return await fsMod.getDocsFromCache(fsMod.collection(db, col)); } catch (e) { return null; } }
function admRefresh(col) {
  if (_admFlight[col]) return _admFlight[col];
  _admFlight[col] = fsMod.getDocs(fsMod.collection(db, col))
    .then(() => { lsSet(RC(col), { at: Date.now() }); })
    .catch(() => {})
    .then(() => { delete _admFlight[col]; });
  return _admFlight[col];
}
async function readColLimited(col, limit, orderField) {
  const ttl = RC_TTL[col] || 120000;
  const key = RC(col) + '.' + limit + '.' + (orderField || 'id');
  const meta = lsGet(key) || {};
  const q = orderField
    ? fsMod.query(fsMod.collection(db, col), fsMod.orderBy(orderField, 'desc'), fsMod.limit(limit))
    : fsMod.query(fsMod.collection(db, col), fsMod.orderBy(fsMod.documentId()), fsMod.limit(limit));
  if (Date.now() - (meta.at || 0) < ttl) {
    try { const s = await fsMod.getDocsFromCache(q); if (s && s.size) { ADM.cached++; return s.docs; } } catch (e) {}
  }
  if (meta.at) {
    try { const s = await fsMod.getDocsFromCache(q); if (s && s.size) { ADM.cached++; admRefreshLimited(q, key); return s.docs; } } catch (e) {}
  }
  try {
    const s = await fsMod.getDocs(q);
    ADM.reads += s.size;
    lsSet(key, { at: Date.now() });
    return s.docs;
  } catch (e) {
    return readCol(col);   /* ترتيب مش ممكن على بيانات قديمة: نرجع للقراءة العادية */
  }
}
function admRefreshLimited(q, key) {
  fsMod.getDocs(q).then(() => { lsSet(key, { at: Date.now() }); }).catch(() => {});
}

async function readCol(col) {
  const ttl = RC_TTL[col] || 120000;
  const meta = lsGet(RC(col)) || {};
  if (Date.now() - (meta.at || 0) < ttl) {
    const s = await admCacheDocs(col);
    if (s && s.size) { ADM.cached++; return s.docs; }
  }
  if (meta.at) {
    const s = await admCacheDocs(col);
    if (s && s.size) { ADM.cached++; admRefresh(col); return s.docs; }
  }
  const s = await fsMod.getDocs(fsMod.collection(db, col));
  ADM.reads += s.size;
  lsSet(RC(col), { at: Date.now() });
  return s.docs;
}

/* ---------- Firebase ---------- */
let db = null, auth = null, fsMod = null, authMod = null;
async function initFirebase() {
  if (db) return;
  const appMod = await import(FB + 'firebase-app.js');
  fsMod = wrapPublishHooks(await import(FB + 'firebase-firestore.js'));
  authMod = await import(FB + 'firebase-auth.js');
  const app = appMod.getApps().length
    ? appMod.getApp()
    : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
  try {
    db = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager(), cacheSizeBytes: 40 * 1024 * 1024 })
    });
  } catch (e) { db = fsMod.getFirestore(app); }
  auth = authMod.getAuth(app);
}

/* ---------- التنقل بين الشاشات ---------- */
const VIEWS = ['home', 'orders', 'order', 'invoices', 'invoice-form', 'invoice-view',
  'products', 'product-form', 'shift', 'shift-history', 'shift-view', 'categories', 'category-form', 'content', 'themes', 'settings', 'users', 'user', 'pos', 'more'];
const TAB_OF = {
  home: 'home', shift: 'more', 'shift-history': 'more', 'shift-view': 'more',
  orders: 'orders', order: 'orders',
  invoices: 'invoices', 'invoice-form': 'invoices', 'invoice-view': 'invoices',
  products: 'products', 'product-form': 'products',
  categories: 'more', 'category-form': 'more', content: 'more',
  themes: 'more', settings: 'more', users: 'users', user: 'users', pos: 'pos', more: 'more'
};
function showView(name) {
  VIEWS.forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.hidden = v !== name;
  });
  document.querySelectorAll('.ad-tab').forEach(t => {
    t.classList.toggle('on', t.dataset.v === TAB_OF[name]);
  });
  const SIDE_OF = { order: 'orders', 'invoice-form': 'invoices', 'invoice-view': 'invoices', 'product-form': 'products',
    'category-form': 'categories', user: 'users', 'shift-history': 'shift', 'shift-view': 'shift', more: 'home' };
  document.querySelectorAll('.sb-item').forEach(t => t.classList.toggle('on', t.dataset.side === (SIDE_OF[name] || name)));
  if (name === 'shift') { try { renderShift(); } catch (e) {} }
  if (name === 'users') { loadUsers().catch(() => {}); }
  if (name === 'pos') { renderPos(); setTimeout(() => { const c = document.getElementById('pos-code'); if (c && window.matchMedia('(min-width:960px)').matches) c.focus(); }, 60); }
  window.scrollTo({ top: 0 });
}

/* ---------- ضغط الصور لتتخزن في Firestore (مجانًا) ---------- */
function compressImage(file, maxDim, targetBytes) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > targetBytes && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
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
  { id: 'sample-1', code: '1001', stock: 8, name: 'طقم ساتان كلاسيك', price: 850, category: 'lingerie', isNew: true, image: 'assets/products/p1.png' },
  { id: 'sample-2', code: '1002', stock: 3, name: 'روب حرير بحزام', price: 960, oldPrice: 1200, category: 'lingerie', discount: 'خصم ٢٠٪', image: 'assets/products/p2.png' },
  { id: 'sample-3', code: '1003', stock: 12, name: 'قميص نوم قطن', price: 650, category: 'pajamas', isNew: true, image: 'assets/products/p3.png' },
  { id: 'sample-5', code: '1005', stock: 0, name: 'طقم سرير قطن مصري', price: 2400, category: 'homeware', image: 'assets/products/p5.png' }
];
const DEMO_CATEGORIES = [
  { id: 'lingerie', name: 'لانجري', subtitle: 'قطع ناعمة بتفاصيل فاخرة', order: 1, hidden: false, image: null },
  { id: 'homeware', name: 'هوم وير', subtitle: 'لمسة دفء لبيتك', order: 2, hidden: false, image: null },
  { id: 'pajamas', name: 'بيجامات', subtitle: 'راحة طول الليل', order: 3, hidden: false, image: null }
];
const DEMO_SETTINGS = {
  announce: ['توصيل لكل المحافظات', 'الدفع عند الاستلام', 'تغليف سري'],
  heroCaption: 'مجموعة الموسم الجديدة', heroCta: 'تسوّقي الآن ←',
  heroMain: null, heroTile1: null, heroTile2: null,
  bannerTitle: 'قطع تُقتنى', bannerText: 'خامات مختارة وتفاصيل مدروسة، من أول غرزة لآخر تغليف.',
  bannerCta: 'اكتشفي قصة رازميرا',
  secNew: 'وصل حديثًا', secCats: 'تسوّقي حسب القسم', secBest: 'الأكثر مبيعًا',
  footerTagline: 'صُنع بحب في القاهرة',
  promises: ['تغليف سري', 'توصيل لكل المحافظات', 'الدفع عند الاستلام'],
  whatsapp: '201550218946', deliveryFee: 100, theme: 'default'
};

let ordersCache = [];
let productsCache = [];
let invoicesCache = [];
let categoriesCache = [];
let invoicesLimit = 100, usersLimit = 100;
function moreBtn(container, onMore) {
  if (!container) return;
  const box = document.createElement('div');
  box.style.cssText = 'text-align:center;margin:14px';
  const b = document.createElement('button');
  b.className = 'ad-btn'; b.textContent = 'عرض المزيد';
  b.onclick = () => { b.disabled = true; onMore(); };
  box.appendChild(b); container.appendChild(box);
}
let settingsCache = { ...DEMO_SETTINGS };
let orderFilter = 'all';

/* ---------- الطلبات ---------- */
async function loadOrders() {
  if (DEMO) { ordersCache = DEMO_ORDERS; renderOrders(); return; }
  const docs = await readCol('orders');
  ordersCache = docs.map(d => d.data())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  renderOrders();
}
function orderChip(s) { return `<span class="ad-chip ${esc(s)}">${STATUS_LABELS[s] || esc(s)}</span>`; }

function orderCard(o) {
  const items = (o.items || []).map(it => `${esc(it.name)} ×${arNum(it.qty)}`).join(' + ');
  const adv = STATUS_FLOW[o.status]
    ? `<button class="ad-btn solid" data-advance="${esc(o.code)}">${ADVANCE_LABELS[o.status]}</button>` : '';
  return `<div class="ad-order"${o.status === 'delivered' || o.status === 'cancelled' ? ' style="opacity:.75"' : ''}>
    <div class="ad-order-top"><b dir="ltr">${esc(o.code)}</b>${orderChip(o.status)}</div>
    <div class="ad-order-meta"><b>${esc(o.name)}</b> · ${esc(o.gov)} · <span dir="ltr">${esc(o.phone)}</span><br>
      ${items} · الإجمالي <b>${formatPrice(o.total)}</b><br><span style="font-size:12px;">${orderDate(o.createdAt)}</span></div>
    <div class="ad-order-actions">${adv}
      <button class="ad-btn" data-details="${esc(o.code)}">التفاصيل</button>
      <a class="ad-btn gold" href="${waLink(o.phone, 'أهلاً ' + o.name + '، معاكي متجر رازميرا بخصوص طلبك رقم ' + o.code)}" target="_blank" rel="noopener">واتساب</a>
    </div></div>`;
}

function orderTable(list) {
  return `<table class="ad-table"><thead><tr><th>الطلب</th><th>العميلة</th><th>المحافظة</th><th>الأصناف</th><th>الإجمالي</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>` +
    list.map(o => `<tr>
      <td class="num"><b>${esc(o.code)}</b></td>
      <td><b>${esc(o.name)}</b><br><span class="num" dir="ltr" style="font-size:12px;color:var(--ink-soft)">${esc(o.phone)}</span></td>
      <td>${esc(o.gov)}</td>
      <td style="max-width:240px;font-size:12.5px;">${(o.items || []).map(it => esc(it.name) + ' ×' + arNum(it.qty)).join('، ')}</td>
      <td class="num"><b>${formatPrice(o.total)}</b></td>
      <td style="font-size:12.5px;white-space:nowrap;">${orderDate(o.createdAt)}</td>
      <td>${orderChip(o.status)}</td>
      <td class="act">${STATUS_FLOW[o.status] ? `<button class="ad-btn solid" data-advance="${esc(o.code)}">${ADVANCE_LABELS[o.status]}</button>` : ''}<button class="ad-btn" data-details="${esc(o.code)}">التفاصيل</button></td>
    </tr>`).join('') + '</tbody></table>';
}

function renderOrders() {
  const now = new Date();
  const month = ordersCache.filter(o => { const d = new Date(o.createdAt); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  const sales = month.filter(o => o.status !== 'cancelled').reduce((s, o) => s + (o.total || 0), 0);
  const newCount = ordersCache.filter(o => o.status === 'new').length;
  document.getElementById('stat-new').textContent = arNum(newCount);
  document.getElementById('stat-month').textContent = arNum(month.length);
  document.getElementById('stat-sales').textContent = sales.toLocaleString('en-EG');
  document.getElementById('orders-dot').hidden = newCount === 0;
  const empty = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">مفيش طلبات هنا.</div>`;
  const list = ordersCache.filter(o => orderFilter === 'all' || o.status === orderFilter);
  document.getElementById('orders-list').innerHTML = list.length
    ? `<div class="m-only">${list.map(orderCard).join('')}</div><div class="d-only">${orderTable(list)}</div>` : empty;
  document.getElementById('home-orders').innerHTML = ordersCache.length
    ? `<div class="m-only">${ordersCache.slice(0, 3).map(orderCard).join('')}</div><div class="d-only">${orderTable(ordersCache.slice(0, 6))}</div>` : empty;
  const sb = document.getElementById('sb-new');
  if (sb) { sb.hidden = newCount === 0; sb.textContent = newCount; }
  renderShift();
}

/* ---------- النسخ العامة (تتبّع الطلب / لينك الفاتورة) ---------- */
function publicOrderData(o, extra) {
  return Object.assign({
    code: o.code, createdAt: o.createdAt, status: o.status,
    items: (o.items || []).map(it => ({ name: it.name, price: it.price, qty: it.qty })),
    subtotal: o.subtotal, delivery: o.delivery ?? 0, total: o.total
  }, extra || {});
}
async function syncPublicOrder(o, upd) {
  try {
    await fsMod.setDoc(fsMod.doc(db, 'orders_public', o.code), publicOrderData(o, upd));
  } catch (e) { console.warn('orders_public', e); }
}
function newInvoiceToken() {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}
async function syncPublicInvoice(inv) {
  if (!inv.token) return;
  try { await fsMod.setDoc(fsMod.doc(db, 'invoices_public', inv.token), inv); }
  catch (e) { console.warn('invoices_public', e); }
}
async function backfillPublic() {
  if (DEMO) { toast('تجربة بس — مفيش مزامنة'); return; }
  if (!confirm('مزامنة الطلبات والفواتير القديمة للنسخ العامة؟')) return;
  let n = 0, f = 0;
  for (const o of ordersCache) {
    try { await fsMod.setDoc(fsMod.doc(db, 'orders_public', o.code), publicOrderData(o)); n++; } catch (e) { f++; }
  }
  for (const inv of invoicesCache) {
    try {
      if (!inv.token) { inv.token = newInvoiceToken(); await fsMod.updateDoc(fsMod.doc(db, 'invoices', inv.num), { token: inv.token }); }
      await fsMod.setDoc(fsMod.doc(db, 'invoices_public', inv.token), inv); n++;
    } catch (e) { f++; }
  }
  toast(f ? `تمت مزامنة ${arNum(n)} وفشل ${arNum(f)}` : `تمت مزامنة ${arNum(n)} ✓`);
}
async function advanceOrder(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o || !STATUS_FLOW[o.status]) return;
  const next = STATUS_FLOW[o.status];
  const upd = next === 'delivered' ? { status: next, deliveredAt: new Date().toISOString() } : { status: next };
  if (!DEMO) { await fsMod.updateDoc(fsMod.doc(db, 'orders', code), upd); await syncPublicOrder(o, upd); }
  Object.assign(o, upd); renderOrders();
  if (!document.getElementById('view-order').hidden) renderOrderDetail(code);
  toast('اتحدّثت الحالة ✓');
}
async function cancelOrder(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o || !confirm(`إلغاء الطلب ${code}؟`)) return;
  if (!DEMO) { await fsMod.updateDoc(fsMod.doc(db, 'orders', code), { status: 'cancelled' }); await syncPublicOrder(o, { status: 'cancelled' }); }
  o.status = 'cancelled'; renderOrders(); renderOrderDetail(code); toast('اتلغى الطلب');
}
async function deleteOrder(code) {
  if (!confirm(`حذف الطلب ${code} نهائيًا؟ مش هترجعه تاني.`)) return;
  if (!DEMO) {
    await fsMod.deleteDoc(fsMod.doc(db, 'orders', code));
    try { await fsMod.deleteDoc(fsMod.doc(db, 'orders_public', code)); } catch (e) { /* مفيش نسخة */ }
  }
  ordersCache = ordersCache.filter(x => x.code !== code);
  renderOrders(); showView('orders'); toast('اتحذف الطلب');
}

function stepperHtml(status) {
  if (status === 'cancelled') return '<p style="color:#A33B2E; font-weight:500;">الطلب ده اتلغى.</p>';
  const steps = [['new', 'استلمنا الطلب'], ['confirmed', 'تم تأكيد الطلب'], ['shipped', 'في الطريق'], ['delivered', 'تم التسليم']];
  const idx = Math.max(0, steps.findIndex(s => s[0] === status));
  return `<ol class="stepper" style="margin-bottom:14px;">` + steps.map((s, i) =>
    `<li class="step ${i < idx ? 'done' : (i === idx ? 'now' : '')}"><span class="dot"></span><span class="step-label">${s[1]}</span></li>`).join('') + '</ol>';
}

function renderOrderDetail(code) {
  const o = ordersCache.find(x => x.code === code);
  if (!o) return;
  const adv = STATUS_FLOW[o.status] ? `<button class="ad-btn solid" data-advance="${esc(o.code)}">${ADVANCE_LABELS[o.status]}</button>` : '';
  const cancel = (o.status === 'new' || o.status === 'confirmed') ? `<button class="ad-btn danger" data-cancel="${esc(o.code)}">إلغاء الطلب</button>` : '';
  document.getElementById('order-detail').innerHTML = `
    <div class="ad-head"><h1>طلب <span dir="ltr" style="font-family:var(--font-latin); font-size:19px;">${esc(o.code)}</span></h1>${orderChip(o.status)}</div>
    <section class="co-card"><h2 class="co-card-title">العميلة</h2>
      <div class="co-row"><span>الاسم</span><b>${esc(o.name)}</b></div>
      <div class="co-row"><span>الموبايل</span><b dir="ltr">${esc(o.phone)}</b></div>
      <div class="co-row"><span>المحافظة</span><b>${esc(o.gov)}</b></div>
      <div class="co-row"><span>العنوان</span><b style="max-width:60%; text-align:left;">${esc(o.address)}</b></div>
      ${o.notes ? `<div class="co-row"><span>ملاحظات</span><b>${esc(o.notes)}</b></div>` : ''}
      <div class="co-row"><span>التاريخ</span><b>${orderDate(o.createdAt)}</b></div>
      <div class="ad-order-actions" style="margin-top:12px;">
        <a class="ad-btn gold" href="tel:${esc(o.phone)}">اتصال</a>
        <a class="ad-btn gold" href="${waLink(o.phone, 'أهلاً ' + o.name + '، معاكي متجر رازميرا بخصوص طلبك رقم ' + o.code)}" target="_blank" rel="noopener">واتساب العميلة</a>
      </div></section>
    <section class="co-card"><h2 class="co-card-title">الأصناف</h2>
      ${(o.items || []).map(it => `<div class="co-row"><span>${esc(it.name)} ×${arNum(it.qty)}</span><b>${formatPrice(it.price * it.qty)}</b></div>`).join('')}
      <div class="co-rows">
        <div class="co-row"><span>المجموع</span><b>${formatPrice(o.subtotal)}</b></div>
        <div class="co-row"><span>التوصيل</span><b>${formatPrice(o.delivery ?? 100)}</b></div>
        <div class="co-row total"><span>الإجمالي (دفع عند الاستلام)</span><b>${formatPrice(o.total)}</b></div>
      </div></section>
    <section class="co-card"><h2 class="co-card-title">حالة الطلب</h2>${stepperHtml(o.status)}
      <div class="ad-order-actions">${adv}<button class="ad-btn gold" data-invoice-from="${esc(o.code)}">إنشاء فاتورة</button>${cancel}
        <button class="ad-btn danger" data-del-order="${esc(o.code)}">حذف</button></div></section>`;
  showView('order');
}

/* ---------- الفواتير ---------- */
async function loadInvoices() {
  if (DEMO) { invoicesCache = DEMO_INVOICES; renderInvoices(); return; }
  const docs = await readColLimited('invoices', invoicesLimit, 'createdAt');
  invoicesCache = docs.map(d => d.data())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  renderInvoices();
}
function invoiceUrl(num) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const inv = invoicesCache.find(x => x.num === num);
  return inv && inv.token ? `${base}invoice.html?t=${inv.token}` : `${base}invoice.html?num=${encodeURIComponent(num)}`;
}
function invWaLink(inv) {
  return waLink(inv.phone, 'فاتورتك من رازميرا رقم ' + inv.num + ' بإجمالي ' + formatPrice(inv.total) + ' (دفع عند الاستلام) — التفاصيل: ' + invoiceUrl(inv.num));
}
function renderInvoices() {
  const wrap = document.getElementById('invoices-list');
  if (invoicesCache.length === 0) {
    wrap.innerHTML = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">مفيش فواتير لسه. اعمليها من صفحة الطلب أو بزرار «فاتورة جديدة».</div>`;
    return;
  }
  const tbl = `<div class="d-only"><table class="ad-table"><thead><tr><th>الرقم</th><th>العميلة</th><th>النوع</th><th>التاريخ</th><th>الإجمالي</th><th></th></tr></thead><tbody>` +
    invoicesCache.map(inv => `<tr><td class="num"><b>${esc(inv.num)}</b></td><td>${esc(inv.name)}</td>
      <td>${inv.orderCode ? 'للطلب <span class="num">' + esc(inv.orderCode) + '</span>' : 'يدوية'}</td><td>${orderDate(inv.createdAt)}</td>
      <td class="num"><b>${formatPrice(inv.total)}</b></td>
      <td class="act"><button class="ad-btn" data-inv-view="${esc(inv.num)}">عرض</button><a class="ad-btn gold" href="${invWaLink(inv)}" target="_blank" rel="noopener">واتساب</a><button class="ad-btn danger" data-inv-del-btn="${esc(inv.num)}">حذف</button></td></tr>`).join('') + '</tbody></table></div>';
  wrap.innerHTML = tbl + '<div class="m-only">' + invoicesCache.map(inv => `
    <div class="ad-order">
      <div class="ad-order-top"><b dir="ltr">${esc(inv.num)}</b>
        <span class="ad-chip confirmed">${inv.orderCode ? 'للطلب ' + esc(inv.orderCode) : 'يدوية'}</span></div>
      <div class="ad-order-meta"><b>${esc(inv.name)}</b> · ${orderDate(inv.createdAt)} · <b>${formatPrice(inv.total)}</b></div>
      <div class="ad-order-actions">
        <button class="ad-btn" data-inv-view="${esc(inv.num)}">عرض</button>
        <a class="ad-btn gold" href="${invWaLink(inv)}" target="_blank" rel="noopener">إرسال واتساب</a>
        <button class="ad-btn danger" data-inv-del-btn="${esc(inv.num)}">حذف</button>
      </div>
    </div>`).join('') + '</div>';
  if (invoicesCache.length >= invoicesLimit) moreBtn(wrap, () => { invoicesLimit += 100; loadInvoices(); });
}
async function deleteInvoice(num) {
  if (!confirm(`حذف الفاتورة ${num} نهائيًا؟`)) return;
  if (!DEMO) {
    const old = invoicesCache.find(x => x.num === num);
    await fsMod.deleteDoc(fsMod.doc(db, 'invoices', num));
    if (old && old.token) { try { await fsMod.deleteDoc(fsMod.doc(db, 'invoices_public', old.token)); } catch (e) { /* مفيش */ } }
  }
  invoicesCache = invoicesCache.filter(x => x.num !== num);
  renderInvoices(); showView('invoices'); toast('اتحذفت الفاتورة');
}

let invItems = [];
function openInvoiceForm(fromOrder) {
  invItems = fromOrder
    ? fromOrder.items.map(it => ({ name: it.name, qty: it.qty, price: it.price }))
    : [{ name: '', qty: 1, price: '' }];
  document.getElementById('inf-name').value = fromOrder?.name || '';
  document.getElementById('inf-phone').value = fromOrder?.phone || '';
  document.getElementById('inf-gov').value = fromOrder?.gov || '';
  document.getElementById('inf-address').value = fromOrder?.address || '';
  document.getElementById('inf-delivery').value = fromOrder?.delivery ?? (settingsCache.deliveryFee ?? 100);
  document.getElementById('inf-order-code').value = fromOrder?.code || '';
  renderInvItems(); calcInvTotals(); showView('invoice-form');
}
function renderInvItems() {
  const dl = document.getElementById('inv-products');
  if (dl) dl.innerHTML = productsCache.map(p => `<option value="${esc(p.name)}"></option>`).join('');
  document.getElementById('inf-items').innerHTML = invItems.map((it, i) => `
    <div class="inv-item-row">
      <input type="text" list="inv-products" placeholder="اسم الصنف" value="${esc(it.name)}" data-inv-name="${i}">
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
function invPreview() {
  const items = invItems.filter(it => it.name && it.price > 0);
  const sub = invItems.reduce((s, it) => s + (it.price || 0) * it.qty, 0);
  const del = parseFloat(document.getElementById('inf-delivery').value) || 0;
  const inv = { num: 'مسودة', orderCode: document.getElementById('inf-order-code').value, createdAt: new Date().toISOString(),
    name: document.getElementById('inf-name').value || '—', phone: document.getElementById('inf-phone').value,
    gov: document.getElementById('inf-gov').value, address: document.getElementById('inf-address').value,
    items, subtotal: sub, delivery: del, total: sub + del };
  document.getElementById('inf-preview').innerHTML = invoiceCardHtml(inv, false);
}
function calcInvTotals() {
  readInvItems();
  const sub = invItems.reduce((s, it) => s + it.price * it.qty, 0);
  const del = parseFloat(document.getElementById('inf-delivery').value) || 0;
  document.getElementById('inf-subtotal').textContent = formatPrice(sub);
  document.getElementById('inf-total').textContent = formatPrice(sub + del);
  invPreview();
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
  if (!name || items.length === 0) { toast('اكتبي اسم العميلة وصنف واحد على الأقل'); return; }
  const sub = items.reduce((s, it) => s + it.price * it.qty, 0);
  const del = parseFloat(document.getElementById('inf-delivery').value) || 0;
  const inv = {
    num: await nextInvoiceNumber(),
    token: newInvoiceToken(),
    orderCode: document.getElementById('inf-order-code').value.trim() || null,
    createdAt: new Date().toISOString(),
    name, phone: document.getElementById('inf-phone').value.trim(),
    gov: document.getElementById('inf-gov').value.trim(),
    address: document.getElementById('inf-address').value.trim(),
    items, subtotal: sub, delivery: del, total: sub + del
  };
  if (!DEMO) { await fsMod.setDoc(fsMod.doc(db, 'invoices', inv.num), inv); await syncPublicInvoice(inv); }
  invoicesCache.unshift(inv);
  renderInvoices(); renderInvoiceView(inv.num); toast('الفاتورة اتسجلت ✓');
}
function invoiceCardHtml(inv, printId) {
  const wa = String(settingsCache.whatsapp || '201550218946');
  return `<div class="inv-card" ${printId ? 'id="inv-print"' : ''}>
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
        <tbody>${inv.items.map(it => `<tr><td>${esc(it.name)}</td><td>${arNum(it.qty)}</td>
          <td class="num">${Number(it.price).toLocaleString('en-EG')}</td>
          <td class="num">${Number(it.price * it.qty).toLocaleString('en-EG')}</td></tr>`).join('')}</tbody>
      </table>
      <div class="inv-totals">
        <div class="row"><span>المجموع</span><span>${formatPrice(inv.subtotal)}</span></div>
        <div class="row"><span>التوصيل</span><span>${formatPrice(inv.delivery)}</span></div>
        <div class="row grand"><span>الإجمالي</span><span>${formatPrice(inv.total)}</span></div>
      </div>
      <div class="inv-foot">رازميرا · لانجري وهوم وير · واتساب <span dir="ltr">+${esc(wa)}</span> · تغليف سري دايمًا</div>
    </div>`;
}
function renderInvoiceView(num) {
  const inv = invoicesCache.find(x => x.num === num);
  if (!inv) return;
  document.getElementById('invoice-view-body').innerHTML = `
    <div class="ad-head"><h1>فاتورة <span dir="ltr" style="font-family:var(--font-latin); font-size:19px;">${esc(inv.num)}</span></h1></div>
    ${invoiceCardHtml(inv, true)}
    <div class="ad-order-actions no-print" style="justify-content:center;">
      <a class="ad-btn solid" href="${invWaLink(inv)}" target="_blank" rel="noopener">إرسال للعميلة واتساب</a>
      <button class="ad-btn" onclick="window.print()">طباعة / PDF</button>
      <button class="ad-btn danger" data-inv-del-btn="${esc(inv.num)}">حذف</button>
    </div>`;
  showView('invoice-view');
}

/* ---------- المنتجات ---------- */
async function loadProducts() {
  if (DEMO) { productsCache = DEMO_PRODUCTS; renderProducts(); return; }
  const docs = await readCol('products');
  productsCache = docs.map(d => ({ id: d.id, ...d.data() }));
  renderProducts();
}
function catLabel(id) {
  const c = categoriesCache.find(x => x.id === id);
  return c ? c.name : (id || 'من غير قسم');
}
function stockBadge(p) {
  if (typeof p.stock !== 'number') return '';
  if (p.stock <= 0) return ' · <b style="color:#A33B2E">خلص</b>';
  if (p.stock <= 3) return ' · <b style="color:#A33B2E">باقي ' + arNum(p.stock) + '</b>';
  return ' · <span style="color:var(--ink-soft)">مخزون ' + arNum(p.stock) + '</span>';
}

function nextProductCode() {
  let max = 1000;
  productsCache.forEach(p => { const n = parseInt(String(p.code || ''), 10); if (n > max) max = n; });
  return String(max + 1);
}

async function ensureCodes() {
  const missing = productsCache.filter(p => !String(p.code || '').trim());
  if (!missing.length) { toast('كل المنتجات عندها أكواد'); return; }
  let max = 1000;
  productsCache.forEach(p => { const n = parseInt(String(p.code || ''), 10); if (n > max) max = n; });
  for (const p of missing) {
    max += 1;
    p.code = String(max);
    if (!DEMO) await fsMod.updateDoc(fsMod.doc(db, 'products', p.id), { code: p.code });
  }
  renderProducts();
  toast('اتولد ' + arNum(missing.length) + ' كود');
}

function csvCell(v) {
  return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
}

function downloadCsv(filename, rows) {
  const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function exportProducts() {
  if (!productsCache.length) { toast('مفيش منتجات'); return; }
  downloadCsv('razmera-products-' + new Date().toISOString().slice(0, 10) + '.csv',
    [['الكود', 'الاسم', 'القسم', 'السعر', 'المخزون', 'ظاهر']].concat(
      productsCache.map(p => [p.code || '', p.name, catLabel(p.category), p.price,
        typeof p.stock === 'number' ? p.stock : '', p.hidden ? 'لا' : 'أيوة'])));
  toast('اتنزّل ملف المنتجات');
}

function exportOrders() {
  if (!ordersCache.length) { toast('مفيش طلبات'); return; }
  downloadCsv('razmera-orders-' + new Date().toISOString().slice(0, 10) + '.csv',
    [['الكود', 'التاريخ', 'الاسم', 'الموبايل', 'المحافظة', 'الإجمالي', 'الحالة']].concat(
      ordersCache.map(o => [o.code, o.createdAt, o.name, o.phone, o.gov, o.total, o.status])));
  toast('اتنزّل ملف الطلبات');
}

function renderProducts() {
  const wrap = document.getElementById('products-list');
  const seedBtn = document.getElementById('seed-products');
  seedBtn.hidden = productsCache.length !== 0;
  const sp = document.getElementById('stat-products');
  if (sp) sp.textContent = arNum(productsCache.length);
  if (productsCache.length === 0) {
    wrap.innerHTML = `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">مفيش منتجات متسجلة لسه. المتجر شغال دلوقتي بالمنتجات المؤقتة.</div>`;
    return;
  }
  const ptbl = `<div class="d-only"><table class="ad-table"><thead><tr><th></th><th>المنتج</th><th>القسم</th><th>السعر</th><th>الحالة</th><th></th></tr></thead><tbody>` +
    productsCache.map(p => `<tr${p.hidden ? ' style="opacity:.55"' : ''}><td style="width:60px"><img class="t-img" src="${esc(p.image || 'assets/favicon.png')}" alt=""></td>
      <td><b>${esc(p.name)}</b><br><span style="font-family:var(--font-latin); font-size:11.5px; color:var(--ink-soft);">${p.code ? '#' + esc(p.code) : '—'}</span></td>
      <td>${esc(catLabel(p.category))}</td>
      <td class="num">${formatPrice(p.price)}${p.oldPrice ? ' <s style="color:var(--ink-soft)">' + Number(p.oldPrice).toLocaleString('en-EG') + '</s>' : ''}</td>
      <td>${p.hidden ? 'مخفي' : 'ظاهر'}${p.isNew ? ' · جديد' : ''}${p.bestseller ? ' · الأكثر مبيعًا' : ''}${stockBadge(p)}</td>
      <td class="act"><button class="ad-btn" data-prod-edit="${esc(p.id)}">تعديل</button></td></tr>`).join('') + '</tbody></table></div>';
  wrap.innerHTML = ptbl + '<div class="m-only">' + productsCache.map(p => `
    <div class="ad-prod"${p.hidden ? ' style="opacity:.55"' : ''}>
      <img src="${esc(p.image || 'assets/favicon.png')}" alt="">
      <div class="ad-prod-info">
        <b>${esc(p.name)}${p.hidden ? ' (مخفي)' : ''}${stockBadge(p)}</b>
        <span>${p.code ? '#' + esc(p.code) + ' · ' : ''}${esc(catLabel(p.category))} · ${formatPrice(p.price)}${p.oldPrice ? ' · <s>' + Number(p.oldPrice).toLocaleString('en-EG') + '</s>' : ''}${p.isNew ? ' · <b style="color:var(--gold-deep)">جديد</b>' : ''}${p.bestseller ? ' · الأكثر مبيعًا' : ''}</span>
      </div>
      <button class="ad-btn" data-prod-edit="${esc(p.id)}">تعديل</button>
    </div>`).join('') + '</div>';
}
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
let uploadedImageData = null;
function readSwitch(id) { return document.getElementById(id).classList.contains('on'); }
function openProductForm(id) {
  const p = id ? productsCache.find(x => x.id === id) : null;
  editingProductId = p ? p.id : null;
  uploadedImageData = null;
  document.getElementById('pf-title').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  document.getElementById('pf-name').value = p?.name || '';
  document.getElementById('pf-price').value = p?.price ?? '';
  document.getElementById('pf-oldprice').value = p?.oldPrice ?? '';
  document.getElementById('pf-code').value = p ? (p.code || '') : nextProductCode();
  document.getElementById('pf-stock').value = (p && typeof p.stock === 'number') ? p.stock : '';
  const sel = document.getElementById('pf-category');
  const cats = categoriesCache.slice();
  if (p?.category && !cats.find(c => c.id === p.category)) cats.push({ id: p.category, name: p.category });
  sel.innerHTML = cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  sel.value = p?.category || (cats[0] && cats[0].id) || '';
  document.getElementById('pf-desc').value = p?.description || '';
  document.getElementById('pf-image-url').value = (p?.image && !p.image.startsWith('data:')) ? p.image : '';
  document.getElementById('pf-new').classList.toggle('on', !!p?.isNew);
  document.getElementById('pf-best').classList.toggle('on', !!p?.bestseller);
  document.getElementById('pf-hidden').classList.toggle('on', !!p?.hidden);
  document.getElementById('pf-preview').innerHTML = p?.image ? `<img src="${esc(p.image)}" alt="">` : '<span>من غير<br>صورة</span>';
  document.getElementById('pf-delete').hidden = !p;
  showView('product-form');
}
async function saveProduct() {
  const name = document.getElementById('pf-name').value.trim();
  const price = parseFloat(document.getElementById('pf-price').value);
  if (!name || !(price > 0)) { toast('اكتبي اسم المنتج وسعره'); return; }
  const oldPrice = parseFloat(document.getElementById('pf-oldprice').value) || null;
  const imageUrl = document.getElementById('pf-image-url').value.trim();
  const existing = editingProductId ? productsCache.find(x => x.id === editingProductId) : null;
  const data = {
    name, price,
    oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
    category: document.getElementById('pf-category').value,
    description: document.getElementById('pf-desc').value.trim() || null,
    image: uploadedImageData || imageUrl || (existing && existing.image) || null,
    code: document.getElementById('pf-code').value.trim() || null,
    stock: (function () {
      const v = document.getElementById('pf-stock').value.trim();
      return v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
    })(),
    isNew: readSwitch('pf-new'),
    bestseller: readSwitch('pf-best'),
    hidden: readSwitch('pf-hidden'),
    discount: oldPrice && oldPrice > price ? `خصم ${arNum(Math.round((1 - price / oldPrice) * 100))}٪` : null,
    updatedAt: new Date().toISOString()
  };
  const id = editingProductId || 'p-' + Date.now().toString(36);
  if (DEMO) {
    if (existing) Object.assign(existing, data); else productsCache.unshift({ id, ...data });
    renderProducts(); showView('products'); toast('اتحفظ (ديمو)'); return;
  }
  await fsMod.setDoc(fsMod.doc(db, 'products', id), { id, ...data });
  toast('المنتج اتحفظ وظاهر في المتجر ✓');
  await loadProducts(); showView('products');
}
async function deleteProduct() {
  if (!editingProductId || !confirm('حذف المنتج ده نهائيًا من المتجر؟')) return;
  if (!DEMO) await fsMod.deleteDoc(fsMod.doc(db, 'products', editingProductId));
  productsCache = productsCache.filter(x => x.id !== editingProductId);
  renderProducts(); showView('products'); toast('اتحذف المنتج');
}

/* ---------- الأقسام ---------- */
async function loadCategories() {
  if (DEMO) { categoriesCache = DEMO_CATEGORIES.map(c => ({ ...c })); renderCategories(); return; }
  const docs = await readCol('categories');
  categoriesCache = docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  if (categoriesCache.length === 0) categoriesCache = (window.RAZMERA_DATA.DEFAULT_CATEGORIES || []).map(c => ({ ...c, _default: true }));
  renderCategories();
}
function renderCategories() {
  const wrap = document.getElementById('categories-list');
  const ctbl = `<div class="d-only"><table class="ad-table"><thead><tr><th></th><th>القسم</th><th>الوصف</th><th>الترتيب</th><th>المنتجات</th><th>الحالة</th><th></th></tr></thead><tbody>` +
    categoriesCache.map(c => `<tr${c.hidden ? ' style="opacity:.55"' : ''}><td style="width:60px"><img class="t-img" src="${esc(c.image || 'assets/favicon.png')}" alt=""></td>
      <td><b>${esc(c.name)}</b></td><td>${esc(c.subtitle || '')}</td><td class="num">${arNum(c.order ?? 0)}</td>
      <td class="num">${arNum(productsCache.filter(p => p.category === c.id).length)}</td><td>${c.hidden ? 'مخفي' : 'ظاهر'}</td>
      <td class="act"><button class="ad-btn" data-cat-edit="${esc(c.id)}">تعديل</button></td></tr>`).join('') + '</tbody></table></div>';
  wrap.innerHTML = ctbl + '<div class="m-only">' + categoriesCache.map(c => {
    const n = productsCache.filter(p => p.category === c.id).length;
    return `<div class="ad-prod"${c.hidden ? ' style="opacity:.55"' : ''}>
      <img src="${esc(c.image || 'assets/favicon.png')}" alt="">
      <div class="ad-prod-info"><b>${esc(c.name)}${c.hidden ? ' (مخفي)' : ''}</b>
        <span>${esc(c.subtitle || '')} · ترتيب ${arNum(c.order ?? 0)} · ${arNum(n)} منتج</span></div>
      <button class="ad-btn" data-cat-edit="${esc(c.id)}">تعديل</button></div>`;
  }).join('') + '</div>' || '';
}
/* ---------- الأعضاء (users/{uid}) ---------- */
let usersCache = [], usersDenied = false;

function waLink(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.charAt(0) === '0') d = '20' + d.slice(1);
  else if (d.indexOf('20') !== 0 && d.length <= 10) d = '20' + d;
  return 'https://wa.me/' + d;
}

async function loadUsers() {
  if (DEMO) {
    usersCache = [
      { uid: 'demo1', name: 'سارة أحمد', phone: '01001234567', email: 'sara@example.com', provider: 'google', consent: true, consentAt: '2026-12-04T09:11:00Z', activity: { lastVisit: '2026-12-04T11:50:00Z', cart: [{ id: 'sample-1', qty: 1 }, { id: 'sample-3', qty: 2 }], wishlist: ['sample-2'], lastOrder: { code: 'RZ-3FGA9', at: '2026-12-04T11:30:00Z', total: 950, items: [{ id: 'sample-1', name: 'طقم ساتان كلاسيك', qty: 1, price: 850 }] } }, joinedAt: '2026-12-04T09:10:00Z', lastAt: '2026-12-04T09:10:00Z' },
      { uid: '+201198765432', name: '', phone: '+201198765432', email: '', provider: 'whatsapp', joinedAt: '2026-12-03T18:40:00Z', lastAt: '2026-12-03T18:40:00Z' }
    ];
    usersDenied = false; renderUsers(); return;
  }
  try {
    const docs = await readColLimited('users', usersLimit, null);
    usersCache = docs.map(d => {
      const v = d.data() || {};
      const waUid = /^\+?\d{10,15}$/.test(d.id);     // دخول واتساب: الـ uid هو الرقم
      const provider = v.provider || (waUid ? 'whatsapp' : (v.email ? 'google' : ''));
      return { uid: d.id, name: v.name || '', email: v.email || '',
        phone: v.phone || (waUid ? d.id : ''), provider,
        consent: !!(v.consent && v.consent.activity === true), consentAt: (v.consent && v.consent.at) || '', activity: v.activity || null,
        joinedAt: v.joinedAt || '', lastAt: v.lastLoginAt || v.phoneUpdatedAt || v.updatedAt || '' };
    }).sort((a, b) => String(b.joinedAt || b.lastAt || '').localeCompare(String(a.joinedAt || a.lastAt || '')));
    usersDenied = false;
  } catch (e) {
    console.error('users', e);
    usersDenied = true; usersCache = [];
  }
  renderUsers();
}

function renderUsers() {
  const wrap = document.getElementById('users-list');
  if (!wrap) return;
  const cnt = document.getElementById('users-count');
  if (usersDenied) {
    if (cnt) cnt.textContent = '';
    wrap.innerHTML = '<div class="ad-hint">صفحة الأعضاء محتاجة سطر واحد في قواعد Firestore (مرة واحدة من الكونسول):<br>' +
      '<code dir="ltr" style="display:block;margin-top:8px;font-size:11.5px;white-space:pre-wrap;">allow read: if request.auth != null &amp;&amp; (request.auth.uid == uid || isAdmin());</code>' +
      'جوه <code dir="ltr">match /users/{uid}</code></div>';
    return;
  }
  const box = document.getElementById('users-search');
  const q = (box && box.value || '').trim().toLowerCase();
  const list = usersCache.filter(u => !q || (u.name + ' ' + u.phone + ' ' + localPh(u.phone) + ' ' + u.email).toLowerCase().indexOf(q) > -1);
  if (cnt) cnt.textContent = arNum(list.length) + ' عضو';
  if (!list.length) {
    wrap.innerHTML = '<div class="ad-hint">' + (usersCache.length ? 'مفيش نتايج للبحث.' : 'لسه مفيش أعضاء مسجّلين — أي حد بيدخل بجوجل ويحط رقمه بيظهر هنا.') + '</div>';
    return;
  }
  const wa = u => {
    const l = u.phone ? waLink(localPh(u.phone)) : '';
    return l ? '<a class="ad-btn solid" href="' + l + '" target="_blank" rel="noopener">واتساب</a>' : '';
  };
  const name = u => esc(u.name || (u.provider === 'whatsapp' ? 'دخلت بالواتساب' : 'بدون اسم'));
  const phone = u => u.phone ? '<span dir="ltr">' + esc(localPh(u.phone)) + '</span>' : '<span style="opacity:.45">لسه ماحطّتش رقمها</span>';
  const dash = '<span style="opacity:.45">—</span>';
  const prov = u => u.provider === 'whatsapp' ? 'واتساب' : u.provider === 'google' ? 'جوجل' : (u.provider || '—');
  const joined = u => u.joinedAt ? orderDate(u.joinedAt) : (u.lastAt ? 'آخر نشاط ' + orderDate(u.lastAt) : '—');
  const orders = u => userOrders(u);
  const ordSum = u => { const o = orders(u); return o.length ? arNum(o.length) + ' · ' + formatPrice(o.filter(x => x.status !== 'cancelled').reduce((t, x) => t + (x.total || 0), 0)) : dash; };
  const ordList = u => { const o = orders(u); return o.length ? '<div style="margin-top:8px;display:grid;gap:6px;">' + o.map(x =>
    '<button class="ad-btn" style="justify-content:space-between;width:100%;" data-details="' + esc(x.code) + '"><span dir="ltr">' + esc(x.code) + '</span><span>' +
    orderDate(x.createdAt) + ' · ' + formatPrice(x.total || 0) + ' · ' + (STATUS_LABELS[x.status] || esc(x.status)) + '</span></button>').join('') + '</div>' : ''; };
  wrap.innerHTML =
    '<div class="d-only"><table class="ad-table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>الإيميل</th><th>الدخول</th><th>التسجيل</th><th>الطلبات</th><th></th></tr></thead><tbody>' +
    list.map(u => '<tr><td><button class="ad-btn" data-user="' + esc(u.uid) + '"><b>' + name(u) + '</b></button></td><td>' + phone(u) + '</td><td dir="ltr" style="font-size:12px;">' +
      (esc(u.email) || dash) + '</td><td>' + prov(u) + '</td><td>' + joined(u) + '</td><td>' + ordSum(u) + '</td><td class="act">' + wa(u) + '</td></tr>' +
      (orders(u).length ? '<tr><td colspan="7" style="padding-top:0;">' + ordList(u) + '</td></tr>' : '')).join('') +
    '</tbody></table></div>' +
    '<div class="m-only">' + list.map(u =>
      '<div class="ad-order"><div class="ad-order-top"><b>' + name(u) + '</b><span class="ad-chip confirmed">' + prov(u) + '</span></div>' +
      '<div class="ad-order-meta"><span dir="ltr">' + (u.phone ? esc(localPh(u.phone)) : 'لسه ماحطّتش رقمها') + '</span>' +
      (u.email ? '<br><span dir="ltr">' + esc(u.email) + '</span>' : '') +
      '<br>التسجيل: ' + joined(u) + '<br>الطلبات: ' + ordSum(u) + '</div>' + ordList(u) +
      '<div class="ad-order-actions"><button class="ad-btn" data-user="' + esc(u.uid) + '">الملف الكامل</button>' + wa(u) + '</div></div>').join('') + '</div>';
  if (usersCache.length >= usersLimit) moreBtn(wrap, () => { usersLimit += 100; loadUsers(); });
}

/* رقم بصيغة محلية (01…) من +20… أو 20… أو 01… */
function localPh(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length >= 10) return '0' + d.slice(-10);
  return d;
}
function userInvoices(u) {
  if (!u.phone) return [];
  const key = localPh(u.phone);
  return invoicesCache.filter(i => localPh(i.phone) === key).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
function renderUserProfile(uid) {
  const u = usersCache.find(x => x.uid === uid);
  const box = document.getElementById('user-detail');
  if (!u || !box) return;
  const ords = userOrders(u), invs = userInvoices(u);
  const live = ords.filter(o => o.status !== 'cancelled');
  const spent = live.reduce((t, o) => t + (o.total || 0), 0);
  const delivered = ords.filter(o => o.status === 'delivered').length;
  const cancelled = ords.filter(o => o.status === 'cancelled').length;
  const last = ords[0], first = ords[ords.length - 1];
  const prov = u.provider === 'whatsapp' ? 'واتساب' : u.provider === 'google' ? 'جوجل' : (u.provider || '—');
  const ph = u.phone ? localPh(u.phone) : '';
  const waBtn = (text, cls) => { const l = ph ? waLink(ph) + (text ? '?text=' + encodeURIComponent(text) : '') : ''; return l ? '<a class="ad-btn ' + (cls || 'solid') + '" href="' + l + '" target="_blank" rel="noopener">واتساب</a>' : ''; };
  const row = (k, v) => '<div class="co-row"><span>' + k + '</span><b>' + v + '</b></div>';
  const nm = u.name || (u.provider === 'whatsapp' ? 'دخلت بالواتساب' : 'بدون اسم');
  box.innerHTML =
    '<div class="ad-head"><h1>' + esc(nm) + '</h1>' + waBtn('أهلاً ' + (u.name || '') + '، معاكي رازميرا 🌸') + '</div>' +
    '<section class="co-card"><h2 class="co-card-title">بياناتها</h2>' +
      row('الموبايل', ph ? '<span dir="ltr">' + esc(ph) + '</span>' : 'لسه ماحطّتش رقمها') +
      row('الإيميل', u.email ? '<span dir="ltr">' + esc(u.email) + '</span>' : '—') +
      row('طريقة الدخول', prov) +
      row('تاريخ التسجيل', u.joinedAt ? fmtDT(u.joinedAt) : 'هيظهر في أول دخول جديد') +
      row('آخر دخول', u.lastAt ? fmtDT(u.lastAt) : '—') + '</section>' +
    '<section class="co-card"><h2 class="co-card-title">نشاطها (بموافقتها)</h2>' + (u.consent && u.activity ? (() => {
      const pn = id => { const p = productsCache.find(x => x.id === id); return p ? esc(p.name) : esc(id); };
      const cart = (u.activity.cart || []), wish = (u.activity.wishlist || []);
      return row('آخر نشاط مسجّل', u.activity.lastVisit ? fmtDT(u.activity.lastVisit) : '—') +
        row('السلة دلوقتي', cart.length ? cart.map(c => pn(c.id) + ' ×' + arNum(c.qty)).join('<br>') : 'فاضية') +
        (u.activity.lastOrder ? row('سلة آخر طلب', '<span dir="ltr">' + esc(u.activity.lastOrder.code) + '</span> · ' + fmtDT(u.activity.lastOrder.at) + '<br>' +
          (u.activity.lastOrder.items || []).map(it => esc(it.name) + ' ×' + arNum(it.qty)).join('<br>') + '<br>' + formatPrice(u.activity.lastOrder.total || 0)) : '') +
        row('المفضلة', wish.length ? wish.map(pn).join('<br>') : 'فاضية') +
        row('وافقت بتاريخ', u.consentAt ? fmtDT(u.consentAt) : '—');
    })() : u.consent ? '<div class="ad-hint">وافقت، ولسه مفيش نشاط اتسجل.</div>'
         : '<div class="ad-hint">ما وافقتش على حفظ السلة والمفضلة، فمفيش بيانات نشاط. (لو سحبت موافقتها بتتمسح.)</div>') + '</section>' +
    '<section class="co-card"><h2 class="co-card-title">ملخصها</h2>' +
      row('عدد الطلبات', arNum(ords.length)) + row('اتسلّمت', arNum(delivered)) + row('اتلغت', arNum(cancelled)) +
      row('إجمالي ما طلبته (من غير الملغي)', formatPrice(spent)) +
      row('متوسط الطلب', live.length ? formatPrice(Math.round(spent / live.length)) : '—') +
      row('أول طلب', first ? orderDate(first.createdAt) : '—') + row('آخر طلب', last ? orderDate(last.createdAt) : '—') + '</section>' +
    '<section class="co-card"><h2 class="co-card-title">طلباتها</h2>' + (ords.length ? ords.map(o =>
      '<div class="ad-order"><div class="ad-order-top"><b dir="ltr">' + esc(o.code) + '</b>' + orderChip(o.status) + '</div>' +
      '<div class="ad-order-meta">' + fmtDT(o.createdAt) + ' · <b>' + formatPrice(o.total || 0) + '</b><br>' +
      (o.items || []).map(it => esc(it.name) + ' ×' + arNum(it.qty)).join(' + ') +
      (o.address ? '<br>' + esc((o.gov ? o.gov + ' — ' : '') + o.address) : '') +
      (o.notes ? '<br>ملاحظات: ' + esc(o.notes) : '') + '</div>' +
      '<div class="ad-order-actions"><button class="ad-btn" data-details="' + esc(o.code) + '">فتح الطلب</button>' +
      waBtn('بخصوص طلبك ' + o.code + ' من رازميرا', 'gold') + '</div></div>').join('') : '<div class="ad-hint">مفيش طلبات بنفس رقمها لسه.</div>') + '</section>' +
    (invs.length ? '<section class="co-card"><h2 class="co-card-title">فواتيرها</h2>' + invs.map(i =>
      '<div class="co-row"><span dir="ltr">' + esc(i.num) + ' · ' + orderDate(i.createdAt) + '</span><b>' + formatPrice(i.total || 0) +
      ' <button class="ad-btn" data-inv-view="' + esc(i.num) + '">عرض</button></b></div>').join('') + '</section>' : '') +
    '<p class="ad-hint">الصفحة دي بتعرض بس اللي هي سجّلته بنفسها في المتجر: بيانات الحساب وطلباتها وفواتيرها، والسلة والمفضلة وآخر زيارة بس لو هي وافقت (زي سياسة الخصوصية).</p>';
  showView('user');
}
function userOrders(u) {
  if (!u.phone) return [];
  const key = localPh(u.phone);
  return ordersCache.filter(o => localPh(o.phone) === key).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

let editingCatId = null, catImageData;
function openCategoryForm(id) {
  const c = id ? categoriesCache.find(x => x.id === id) : null;
  editingCatId = c ? c.id : null;
  catImageData = undefined;
  document.getElementById('cf-title').textContent = c ? 'تعديل قسم' : 'قسم جديد';
  document.getElementById('cf-name').value = c?.name || '';
  document.getElementById('cf-subtitle').value = c?.subtitle || '';
  document.getElementById('cf-order').value = c?.order ?? (categoriesCache.length + 1);
  document.getElementById('cf-hidden').classList.toggle('on', !!c?.hidden);
  document.getElementById('cf-preview').innerHTML = c?.image ? `<img src="${esc(c.image)}" alt="">` : '<span>من غير<br>صورة</span>';
  document.getElementById('cf-delete').hidden = !c;
  showView('category-form');
}
async function saveCategory() {
  const name = document.getElementById('cf-name').value.trim();
  if (!name) { toast('اكتبي اسم القسم'); return; }
  const existing = editingCatId ? categoriesCache.find(x => x.id === editingCatId) : null;
  const id = editingCatId || 'c-' + Date.now().toString(36);
  const data = {
    name,
    subtitle: document.getElementById('cf-subtitle').value.trim(),
    order: parseInt(document.getElementById('cf-order').value) || 0,
    hidden: readSwitch('cf-hidden'),
    image: catImageData !== undefined ? catImageData : (existing ? existing.image || null : null)
  };
  if (!DEMO) {
    /* لو القسم من الافتراضي (لسه متسجلش) نسجل كل الأقسام الأول */
    if (categoriesCache.some(c => c._default)) {
      for (const c of categoriesCache) {
        const { _default, ...rest } = c;
        if (c.id !== id) await fsMod.setDoc(fsMod.doc(db, 'categories', c.id), rest);
      }
    }
    await fsMod.setDoc(fsMod.doc(db, 'categories', id), data);
    await loadCategories();
  } else {
    if (existing) Object.assign(existing, data); else categoriesCache.push({ id, ...data });
    categoriesCache.sort((a, b) => a.order - b.order);
    renderCategories();
  }
  showView('categories'); toast('القسم اتحفظ ✓');
}
async function deleteCategory() {
  if (!editingCatId || !confirm('حذف القسم؟ المنتجات اللي فيه هتفضل موجودة.')) return;
  if (!DEMO) {
    if (categoriesCache.some(c => c._default)) {
      for (const c of categoriesCache) {
        const { _default, ...rest } = c;
        if (c.id !== editingCatId) await fsMod.setDoc(fsMod.doc(db, 'categories', c.id), rest);
      }
    } else {
      await fsMod.deleteDoc(fsMod.doc(db, 'categories', editingCatId));
    }
    await loadCategories();
    if (categoriesCache.some(c => c.id === editingCatId)) categoriesCache = categoriesCache.filter(c => c.id !== editingCatId);
  } else categoriesCache = categoriesCache.filter(c => c.id !== editingCatId);
  renderCategories(); showView('categories'); toast('اتحذف القسم');
}

/* ---------- محتوى الموقع ---------- */
const HERO_SLOTS = [
  { key: 'hero-slide-1', field: 'heroMain', id: 'ct-hero-main' },
  { key: 'hero-slide-2', field: 'heroTile1', id: 'ct-hero-t1' },
  { key: 'hero-slide-3', field: 'heroTile2', id: 'ct-hero-t2' }
];
let pendingHero = {}; // field -> dataUrl | null (null = إزالة)

async function loadSettings() {
  if (DEMO) { settingsCache = { ...DEMO_SETTINGS }; return; }
  const snap = await fsMod.getDoc(fsMod.doc(db, 'settings', 'site'));
  settingsCache = { ...(window.RAZMERA_DATA.DEFAULT_SETTINGS || {}), ...(snap.exists() ? snap.data() : {}) };
}
function setVal(id, v) { document.getElementById(id).value = v ?? ''; }
function getVal(id) { return document.getElementById(id).value.trim(); }

async function fillContentForm() {
  const s = settingsCache;
  pendingHero = {};
  const an = s.announce || [];
  setVal('ct-an1', an[0]); setVal('ct-an2', an[1]); setVal('ct-an3', an[2]);
  setVal('ct-hero-cap', s.heroCaption); setVal('ct-hero-go', s.heroCta);
  setVal('ct-banner-title', s.bannerTitle); setVal('ct-banner-text', s.bannerText); setVal('ct-banner-cta', s.bannerCta);
  setVal('ct-sec-new', s.secNew); setVal('ct-sec-cats', s.secCats); setVal('ct-sec-best', s.secBest);
  setVal('ct-footer', s.footerTagline);
  const pr = s.promises || [];
  setVal('ct-pr1', pr[0]); setVal('ct-pr2', pr[1]); setVal('ct-pr3', pr[2]);
  for (const h of HERO_SLOTS) {
    const prev = document.getElementById(h.id + '-preview');
    prev.innerHTML = '<span>الافتراضية</span>';
    if (s[h.field] && !DEMO) {
      const data = await window.RAZMERA_DATA.getMedia(s[h.field]);
      if (data) prev.innerHTML = `<img src="${data}" alt="">`;
    }
  }
}

async function saveContent() {
  const btn = document.getElementById('ct-save');
  btn.disabled = true;
  const patch = {
    announce: [getVal('ct-an1'), getVal('ct-an2'), getVal('ct-an3')],
    heroCaption: getVal('ct-hero-cap'), heroCta: getVal('ct-hero-go'),
    bannerTitle: getVal('ct-banner-title'), bannerText: getVal('ct-banner-text'), bannerCta: getVal('ct-banner-cta'),
    secNew: getVal('ct-sec-new'), secCats: getVal('ct-sec-cats'), secBest: getVal('ct-sec-best'),
    footerTagline: getVal('ct-footer'),
    promises: [getVal('ct-pr1'), getVal('ct-pr2'), getVal('ct-pr3')],
    updatedAt: new Date().toISOString()
  };
  try {
    for (const h of HERO_SLOTS) {
      if (!(h.field in pendingHero)) continue;
      const data = pendingHero[h.field];
      if (data) {
        if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'media', h.key), { data, updatedAt: new Date().toISOString() });
        patch[h.field] = h.key + '@' + Date.now().toString(36);
        if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'media', patch[h.field]), { data });
      } else {
        patch[h.field] = null;
      }
    }
    if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'settings', 'site'), patch, { merge: true });
    Object.assign(settingsCache, patch);
    pendingHero = {};
    toast('محتوى الموقع اتحفظ ✓ وظاهر في المتجر');
  } catch (e) {
    toast('الحفظ ما تمش، راجعي النت أو الصلاحيات');
  }
  btn.disabled = false;
}

/* ---------- المودات ---------- */
function renderThemes() {
  const cur = settingsCache.theme || 'default';
  document.getElementById('themes-list').innerHTML = window.RAZMERA_THEMES.THEMES.map(t => `
    <button class="ad-order" data-theme-pick="${esc(t.id)}" style="display:flex; align-items:center; gap:12px; width:100%; text-align:right; ${t.id === cur ? 'border-color:var(--gold-deep); box-shadow:0 0 0 1.5px var(--gold-deep);' : ''}">
      <span style="display:flex; gap:3px; flex:none;">${t.dots.map(c => `<i style="width:20px; height:34px; border-radius:6px; background:${c}; border:1px solid rgba(0,0,0,.12); display:block;"></i>`).join('')}</span>
      <span style="flex:1;"><b style="display:block;">${esc(t.name)}</b><span style="font-size:12.5px; color:var(--ink-soft);">${esc(t.desc)}</span></span>
      ${t.id === cur ? '<span class="ad-chip confirmed">شغال دلوقتي</span>' : ''}
    </button>`).join('');
}
async function pickTheme(id) {
  try {
    if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'settings', 'site'), { theme: id }, { merge: true });
    settingsCache.theme = id;
    window.RAZMERA_THEMES.apply(id);
    renderThemes();
    toast('المود اتطبق على المتجر ✓');
  } catch (e) { toast('ما اتحفظش، راجعي الصلاحيات'); }
}

/* ---------- الإعدادات ---------- */
function fillSettings() {
  setVal('st-delivery', settingsCache.deliveryFee ?? 100);
  setVal('st-whatsapp', settingsCache.whatsapp || '');
}
async function saveSettings() {
  const fee = parseFloat(getVal('st-delivery'));
  const wa = getVal('st-whatsapp').replace(/\D/g, '');
  if (!(fee >= 0) || wa.length < 10) { toast('راجعي رسوم التوصيل ورقم الواتساب'); return; }
  const patch = { deliveryFee: fee, whatsapp: wa };
  try {
    if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'settings', 'site'), patch, { merge: true });
    Object.assign(settingsCache, patch);
    toast('الإعدادات اتحفظت ✓');
  } catch (e) { toast('ما اتحفظش، راجعي الصلاحيات'); }
}

/* ---------- الدخول ---------- */
async function signIn() {
  try {
    await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());
  } catch (e) { toast('الدخول ما تمش، جربي تاني'); }
}

async function loadAll() {
  await loadSettings().catch(() => {});
  await Promise.all([loadProducts(), loadCategories().catch(() => {})]);
  renderProducts(); renderCategories();
  await Promise.all([loadOrders(), loadInvoices()]);
  await loadShifts().catch(() => {});
  await loadUsers().catch(() => {});
  renderThemes(); fillSettings(); fillContentForm();
}

function onUser(user) {
  const gate = document.getElementById('view-gate');
  const app = document.getElementById('ad-app');
  if (user && user.email === ADMIN_EMAIL) {
    gate.hidden = true; app.hidden = false;
    document.getElementById('ad-tabs').hidden = false;
    document.getElementById('owner-email').textContent = user.email;
    document.getElementById('sb-email').textContent = user.email;
    showView('pos');
    loadAll().catch(() => toast('في مشكلة في تحميل البيانات، راجعي النت أو الصلاحيات'));
  } else {
    app.hidden = true; gate.hidden = false;
    document.getElementById('ad-tabs').hidden = true;
    if (user) {
      document.getElementById('gate-msg').textContent = `الحساب ${user.email} مش حساب المتجر. سجّلي دخولك بالحساب الصحيح.`;
      authMod.signOut(auth);
    }
  }
}

function bindImagePick(inputId, onData, maxDim, target) {
  document.getElementById(inputId).addEventListener('change', async e => {
    const f = e.target.files[0];
    if (f) onData(await compressImage(f, maxDim, target || 700000));
  });
}


/* ---------- قفل الوردية ---------- */
let shiftsCache = [];
const DEMO_SHIFTS = [
  { id: 'S-20261202-2200', startedAt: new Date(Date.now() - 2 * 86400000).toISOString(), closedAt: new Date(Date.now() - 86400000).toISOString(),
    newOrders: 4, deliveredCount: 3, cancelledCount: 1, ordersSales: 4260, cashOrders: 3300, manualSales: 650, invoicesCount: 2,
    opening: 500, expenses: 120, expected: 4330, counted: 4330, diff: 0, notes: '' }
];
async function loadShifts() {
  if (DEMO) { shiftsCache = DEMO_SHIFTS.slice(); renderShift(); return; }
  const docs = await readCol('shifts');
  shiftsCache = docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)));
  renderShift();
}
function shiftStart() {
  if (shiftsCache.length) return new Date(shiftsCache[0].closedAt);
  const d = new Date(); d.setHours(0, 0, 0, 0); return d;
}
function computeShift() {
  const start = shiftStart();
  const after = iso => iso && new Date(iso) >= start;
  const inP = ordersCache.filter(o => after(o.createdAt));
  const delivered = ordersCache.filter(o => o.status === 'delivered' && after(o.deliveredAt || o.createdAt));
  const manual = invoicesCache.filter(i => !i.orderCode && after(i.createdAt));
  return {
    start,
    newOrders: inP.length,
    cancelledCount: inP.filter(o => o.status === 'cancelled').length,
    ordersSales: inP.filter(o => o.status !== 'cancelled').reduce((s, o) => s + (o.total || 0), 0),
    deliveredCount: delivered.length,
    cashOrders: delivered.reduce((s, o) => s + (o.total || 0), 0),
    manualSales: manual.reduce((s, i) => s + (i.total || 0), 0),
    invoicesCount: invoicesCache.filter(i => after(i.createdAt)).length,
    pendingCount: ordersCache.filter(o => o.status === 'shipped').length,
    pendingCash: ordersCache.filter(o => o.status === 'shipped').reduce((s, o) => s + (o.total || 0), 0)
  };
}
function fmtDT(d) {
  return new Date(d).toLocaleString('ar-EG', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
}
function shiftNums() {
  const c = computeShift();
  const opening = parseFloat(document.getElementById('sh-open').value) || 0;
  const expenses = parseFloat(document.getElementById('sh-exp').value) || 0;
  const countedRaw = document.getElementById('sh-count').value;
  const counted = countedRaw === '' ? null : parseFloat(countedRaw) || 0;
  const expected = opening + c.cashOrders + c.manualSales - expenses;
  return { ...c, opening, expenses, counted, expected, diff: counted === null ? null : counted - expected };
}
function renderShift() {
  const el = document.getElementById('shift-kpis');
  if (!el) return;
  const n = shiftNums();
  document.getElementById('shift-period').textContent = 'الوردية الحالية من ' + fmtDT(n.start) + ' لحد دلوقتي';
  const k = (label, val, cls) => `<div class="ad-kpi ${cls || ''}"><span>${label}</span><b>${val}</b></div>`;
  el.innerHTML =
    k('طلبات جديدة في الوردية', arNum(n.newOrders)) +
    k('اتسلّمت', arNum(n.deliveredCount)) +
    k('ملغية', arNum(n.cancelledCount)) +
    k('فواتير اتعملت', arNum(n.invoicesCount)) +
    k('مبيعات الطلبات', formatPrice(n.ordersSales)) +
    k('كاش من الطلبات المسلّمة', formatPrice(n.cashOrders)) +
    k('مبيعات يدوية (فواتير)', formatPrice(n.manualSales)) +
    k('لسه في الطريق (مش اتحصّل)', arNum(n.pendingCount) + ' · ' + formatPrice(n.pendingCash));
  const diffCls = n.diff === null ? '' : (n.diff === 0 ? 'diff-ok' : 'diff-bad');
  const diffTxt = n.diff === null ? 'اكتبي الكاش الفعلي' : (n.diff === 0 ? 'مظبوط ✓' : (n.diff > 0 ? 'زيادة ' : 'عجز ') + formatPrice(Math.abs(n.diff)));
  document.getElementById('shift-calc').innerHTML = `
    <div class="inv-total-line"><span>العهدة</span><b>${formatPrice(n.opening)}</b></div>
    <div class="inv-total-line"><span>+ كاش الطلبات المسلّمة</span><b>${formatPrice(n.cashOrders)}</b></div>
    <div class="inv-total-line"><span>+ مبيعات يدوية</span><b>${formatPrice(n.manualSales)}</b></div>
    <div class="inv-total-line"><span>− مصروفات</span><b>${formatPrice(n.expenses)}</b></div>
    <div class="inv-total-line grand"><span>المفروض في الدرج</span><b>${formatPrice(n.expected)}</b></div>
    <div class="inv-total-line"><span>الفعلي</span><b>${n.counted === null ? '—' : formatPrice(n.counted)}</b></div>
    <div class="inv-total-line grand ${diffCls}"><span>الفرق</span><b>${diffTxt}</b></div>`;
  const hist = document.getElementById('shift-history-list');
  hist.innerHTML = shiftsCache.length ? `
    <div class="d-only"><table class="ad-table"><thead><tr><th>الوردية</th><th>من</th><th>لحد</th><th>الطلبات</th><th>المبيعات</th><th>الفرق</th><th></th></tr></thead><tbody>
    ${shiftsCache.map(s => `<tr><td class="num">${esc(s.id)}</td><td>${fmtDT(s.startedAt)}</td><td>${fmtDT(s.closedAt)}</td><td>${arNum(s.newOrders)}</td><td class="num">${formatPrice((s.ordersSales || 0) + (s.manualSales || 0))}</td><td class="num ${s.diff === 0 ? 'diff-ok' : 'diff-bad'}">${s.diff === 0 ? 'مظبوط' : formatPrice(s.diff)}</td><td class="act"><button class="ad-btn" data-shift-view="${esc(s.id)}">التقرير</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="m-only">${shiftsCache.map(s => `<div class="ad-order"><div class="ad-order-top"><b dir="ltr">${esc(s.id)}</b><span class="ad-chip ${s.diff === 0 ? 'confirmed' : 'cancelled'}">${s.diff === 0 ? 'مظبوط' : formatPrice(s.diff)}</span></div>
      <div class="ad-order-meta">${fmtDT(s.closedAt)} · المبيعات <b>${formatPrice((s.ordersSales || 0) + (s.manualSales || 0))}</b></div>
      <div class="ad-order-actions"><button class="ad-btn" data-shift-view="${esc(s.id)}">التقرير</button></div></div>`).join('')}</div>`
    : `<div class="ad-order" style="text-align:center; color:var(--ink-soft); padding:26px;">مفيش ورديات مقفولة لسه.</div>`;
}
function openShift() {
  const last = shiftsCache[0];
  document.getElementById('sh-open').value = last ? last.counted : 0;
  document.getElementById('sh-exp').value = 0;
  document.getElementById('sh-count').value = '';
  document.getElementById('sh-notes').value = '';
  renderShift(); showView('shift');
}
async function closeShift() {
  const n = shiftNums();
  if (n.counted === null) { toast('اكتبي الكاش الفعلي الأول'); return; }
  if (!confirm('قفل الوردية دلوقتي؟ التقرير مش هيتعدل بعد كده.')) return;
  const now = new Date();
  const p = x => String(x).padStart(2, '0');
  const s = {
    id: `S-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`,
    startedAt: n.start.toISOString(), closedAt: now.toISOString(),
    newOrders: n.newOrders, deliveredCount: n.deliveredCount, cancelledCount: n.cancelledCount,
    ordersSales: n.ordersSales, cashOrders: n.cashOrders, manualSales: n.manualSales, invoicesCount: n.invoicesCount,
    opening: n.opening, expenses: n.expenses, expected: n.expected, counted: n.counted, diff: n.diff,
    notes: document.getElementById('sh-notes').value.trim()
  };
  if (!DEMO) await fsMod.setDoc(fsMod.doc(db, 'shifts', s.id), s);
  shiftsCache.unshift(s);
  renderShiftView(s.id); toast('الوردية اتقفلت ✓');
}
function renderShiftView(id) {
  const s = shiftsCache.find(x => x.id === id);
  if (!s) return;
  const row = (a, b, cls) => `<div class="row ${cls || ''}"><span>${a}</span><span>${b}</span></div>`;
  document.getElementById('shift-view-body').innerHTML = `
    <div class="ad-head"><h1>تقرير الوردية</h1><button class="ad-btn" data-go="shift-history">→ السجل</button></div>
    <div class="inv-card" id="inv-print">
      <div class="inv-head"><img src="assets/logo-wordmark.png" alt="RAZMERA">
        <div class="inv-num"><b>${esc(s.id)}</b><span>${fmtDT(s.startedAt)} ← ${fmtDT(s.closedAt)}</span></div></div>
      <div class="inv-meta"><b>طلبات جديدة:</b> ${arNum(s.newOrders)} · <b>اتسلّمت:</b> ${arNum(s.deliveredCount)} · <b>ملغية:</b> ${arNum(s.cancelledCount)} · <b>فواتير:</b> ${arNum(s.invoicesCount)}</div>
      <div class="inv-totals">
        ${row('مبيعات الطلبات', formatPrice(s.ordersSales))}
        ${row('مبيعات يدوية', formatPrice(s.manualSales))}
        ${row('العهدة', formatPrice(s.opening))}
        ${row('كاش الطلبات المسلّمة', formatPrice(s.cashOrders))}
        ${row('مصروفات', formatPrice(s.expenses))}
        ${row('المفروض في الدرج', formatPrice(s.expected))}
        ${row('الفعلي', formatPrice(s.counted))}
        ${row('الفرق', s.diff === 0 ? 'مظبوط' : formatPrice(s.diff), 'grand')}
      </div>
      ${s.notes ? `<div class="inv-meta" style="margin-top:10px;"><b>ملاحظات:</b> ${esc(s.notes)}</div>` : ''}
      <div class="inv-foot">رازميرا · تقرير قفل وردية</div>
    </div>
    <div class="ad-order-actions no-print" style="justify-content:center;"><button class="ad-btn solid" onclick="window.print()">طباعة / PDF</button></div>`;
  showView('shift-view');
}


/* ---------- الشيت (كل الأقسام) + الشريط ---------- */
const SECTIONS = [
  { v: 'pos', label: 'بيع جديد', d: 'M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 0 1 6 0v2M12 12v4M10 14h4' },
  { v: 'home', label: 'الرئيسية', d: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9z' },
  { v: 'orders', label: 'الطلبات', d: 'M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 0 1 6 0v2' },
  { v: 'invoices', label: 'الفواتير', d: 'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21zM9 8h6M9 12h6' },
  { v: 'products', label: 'المنتجات', d: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5' },
  { v: 'categories', label: 'الأقسام', d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { v: 'users', label: 'الأعضاء', d: 'M9 5a3.4 3.4 0 1 0 0 6.8A3.4 3.4 0 0 0 9 5zM3 20c1.2-3 3.4-4.6 6-4.6s4.8 1.6 6 4.6M16 5.2a3.4 3.4 0 0 1 0 6.6' },
  { v: 'shift', label: 'قفل الوردية', d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2' },
  { v: 'content', label: 'تعديل الموقع', d: 'M4 20h16M6 16l9-9 2 2-9 9H6v-2z' },
  { v: 'themes', label: 'المودات', d: 'M12 4a8 8 0 1 0 0 16c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5 3-1 3-3-2.5-3-6-3z' },
  { v: 'settings', label: 'الإعدادات', d: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3' }
];

function buildSheet() {
  const grid = document.getElementById('sheet-grid');
  if (!grid) return;
  grid.innerHTML = SECTIONS.map(s =>
    '<button class="sheet-tile" data-go="' + s.v + '"><svg viewBox="0 0 24 24"><path d="' + s.d + '"/></svg>' + s.label + '</button>'
  ).join('');
}

function openSheet() {
  const bd = document.getElementById('sheet-bd'), sh = document.getElementById('sheet');
  if (!bd || !sh) return;
  buildSheet();
  document.querySelectorAll('.sheet-tile').forEach(t => t.classList.toggle('on', !document.getElementById('view-' + t.dataset.go).hidden));
  bd.hidden = false; sh.hidden = false;
}
function closeSheet() {
  const bd = document.getElementById('sheet-bd'), sh = document.getElementById('sheet');
  if (bd) bd.hidden = true;
  if (sh) sh.hidden = true;
}

/* ---------- البيع (POS) ---------- */
let posLines = [];

function posFindByCode(code) {
  const c = String(code || '').trim();
  if (!c) return null;
  return productsCache.find(p => String(p.code || '').trim() === c) ||
         productsCache.find(p => String(p.id || '').trim() === c) || null;
}

function posAddProduct(p) {
  if (!p) return;
  const line = posLines.find(l => l.id === p.id);
  if (line) line.qty += 1;
  else posLines.push({ id: p.id, name: p.name, price: Number(p.price) || 0, qty: 1, stock: p.stock });
  renderPos();
  const c = document.getElementById('pos-code');
  if (c) { c.value = ''; c.focus(); }
  const q = document.getElementById('pos-q');
  if (q) q.value = '';
  renderPosResults('');
}

function posTotal() {
  const sub = posLines.reduce((s, l) => s + l.price * l.qty, 0);
  const d = parseFloat(document.getElementById('pos-disc').value) || 0;
  return { sub, disc: Math.min(d, sub), total: Math.max(0, sub - Math.min(d, sub)) };
}

function renderPosResults(q) {
  const box = document.getElementById('pos-results');
  if (!box) return;
  const term = String(q || '').trim().toLowerCase();
  if (!term) { box.innerHTML = ''; return; }
  const hits = productsCache.filter(p => String(p.name || '').toLowerCase().indexOf(term) > -1).slice(0, 6);
  box.innerHTML = hits.length ? hits.map(p =>
    '<button class="pos-hit" data-pos-add="' + esc(p.id) + '"><b>' + esc(p.name) + '</b><span dir="ltr">' +
    (p.code ? '#' + esc(p.code) + ' · ' : '') + formatPrice(p.price) + '</span></button>'
  ).join('') : '<div class="ad-hint">مفيش منتج بالاسم ده.</div>';
}

function renderPos() {
  const box = document.getElementById('pos-lines');
  if (!box) return;
  if (!posLines.length) {
    box.innerHTML = '<div class="pos-empty">اكتب كود المنتج فوق وأضفه، أو دوّر بالاسم.<br>الأصناف هتظهر هنا والفواتير هتتطبع في الآخر.</div>';
  } else {
    box.innerHTML = posLines.map((l, i) =>
      '<div class="pos-line"><div class="pos-line-info"><b>' + esc(l.name) + '</b><span>' + formatPrice(l.price) + '</span></div>' +
      '<div style="display:flex; align-items:center; gap:10px;"><div class="pos-qty">' +
      '<button data-pos-qty="' + i + '" data-d="-1">−</button><b>' + arNum(l.qty) + '</b><button data-pos-qty="' + i + '" data-d="1">+</button></div>' +
      '<span class="pos-line-sum">' + formatPrice(l.price * l.qty) + '</span>' +
      '<button data-pos-del="' + i + '" aria-label="حذف" style="color:#A33B2E; font-size:17px;">×</button></div></div>'
    ).join('');
  }
  const t = posTotal();
  document.getElementById('pos-total').textContent = formatPrice(t.total);
  const cnt = document.getElementById('pos-count');
  if (cnt) cnt.textContent = arNum(posLines.length) + ' صنف';
}

function posClear() {
  posLines = [];
  const d = document.getElementById('pos-disc'); if (d) d.value = 0;
  ['pos-name', 'pos-phone', 'pos-q', 'pos-code'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  renderPos(); renderPosResults('');
}

function posPrint() {
  if (!posLines.length) { toast('ضيف صنف الأول'); return; }
  const t = posTotal();
  const name = document.getElementById('pos-name').value.trim();
  const phone = document.getElementById('pos-phone').value.trim();
  const now = new Date();
  const rows = posLines.map(l =>
    '<tr><td>' + esc(l.name) + '</td><td>' + arNum(l.qty) + '</td><td>' + formatPrice(l.price * l.qty) + '</td></tr>'
  ).join('');
  const html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>إيصال رازميرا</title>' +
    '<style>@page{size:80mm auto;margin:4mm}body{font-family:"Tajawal",system-ui,sans-serif;font-size:12px;color:#161412;margin:0}' +
    '.h{text-align:center;margin-bottom:6px}.h img{height:34px}.h b{display:block;font-size:14px;margin-top:2px}' +
    '.m{font-size:11px;color:#555;text-align:center;margin-bottom:8px}' +
    'table{width:100%;border-collapse:collapse}th,td{text-align:right;padding:3px 0;font-size:11.5px}' +
    'th{border-bottom:1px dashed #bbb;font-weight:500;color:#555}' +
    '.tot{margin-top:8px;border-top:1px dashed #bbb;padding-top:6px;display:flex;justify-content:space-between;font-size:14px;font-weight:700}' +
    '.sm{font-size:11px;color:#555;display:flex;justify-content:space-between;margin-top:2px}' +
    '.f{text-align:center;margin-top:10px;font-size:11px;color:#555}</style></head><body>' +
    '<div class="h"><img src="' + location.origin + location.pathname.replace(/admin\.html.*$/, '') + 'assets/logo-mark.png" alt="">' +
    '<b>رازميرا — RAZMERA</b></div>' +
    '<div class="m">' + now.toLocaleDateString('ar-EG') + ' · ' + now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    (name || phone ? '<div class="m">' + esc(name) + (phone ? ' · ' + esc(phone) : '') + '</div>' : '') +
    '<table><thead><tr><th>الصنف</th><th>كمية</th><th>إجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="sm"><span>المجموع</span><span>' + formatPrice(t.sub) + '</span></div>' +
    (t.disc ? '<div class="sm"><span>خصم</span><span>−' + formatPrice(t.disc) + '</span></div>' : '') +
    '<div class="tot"><span>الإجمالي</span><span>' + formatPrice(t.total) + '</span></div>' +
    '<div class="f">شكرًا لتعاملك مع رازميرا 🤍<br>الاستبدال خلال 14 يوم بالتيكت</div>' +
    '</body></html>';
  const w = window.open('', '_blank', 'width=380,height=620');
  if (!w) { toast('المتصفح منع نافذة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 350);
  posRecordSale(t);
}

async function posRecordSale(t) {
  const name = document.getElementById('pos-name').value.trim() || 'بيع في المحل';
  const phone = document.getElementById('pos-phone').value.trim();
  const items = posLines.map(l => ({ name: l.name, qty: l.qty, price: l.price }));
  try {
    const num = await nextInvoiceNumber();
    const inv = { num, token: newInvoiceToken(), createdAt: new Date().toISOString(), name, phone, gov: '', address: '',
      items, subtotal: t.sub, delivery: 0, discount: t.disc, total: t.total, source: 'pos' };
    if (!DEMO) {
      await fsMod.setDoc(fsMod.doc(db, 'invoices', num), inv);
      await syncPublicInvoice(inv);
      posLines.forEach(l => { const p = productsCache.find(x => x.id === l.id); if (p && typeof p.stock === 'number') p.stock = Math.max(0, p.stock - l.qty); });
    }
    invoicesCache.unshift(inv);
    renderInvoices();
    posClear();
    toast('البيع اتسجل ✓');
  } catch (e) {
    console.error('pos sale', e);
    toast('الإيصال اتطبع بس السجل مااتحفظش');
  }
}

(async function init() {
  document.querySelectorAll('.ad-tab').forEach(t => {
    t.addEventListener('click', e => { e.preventDefault(); showView(t.dataset.v); });
  });
  document.getElementById('back-to-orders').addEventListener('click', () => showView('orders'));
  document.getElementById('back-to-users').addEventListener('click', () => showView('users'));

  document.addEventListener('click', e => {
    const t = e.target;
    let m;
    if ((m = t.closest('[data-shift-view]'))) { renderShiftView(m.dataset.shiftView); return; }
    if ((m = t.closest('[data-go]'))) { closeSheet(); m.dataset.go === 'shift' ? openShift() : showView(m.dataset.go); return; }
    if ((m = t.closest('[data-pos-add]'))) { posAddProduct(productsCache.find(p => p.id === m.dataset.posAdd)); return; }
    if ((m = t.closest('[data-pos-qty]'))) {
      const i = Number(m.dataset.posQty), d = Number(m.dataset.d);
      if (posLines[i]) { posLines[i].qty = Math.max(1, posLines[i].qty + d); renderPos(); }
      return;
    }
    if ((m = t.closest('[data-pos-del]'))) { posLines.splice(Number(m.dataset.posDel), 1); renderPos(); return; }
    if ((m = t.closest('[data-of]'))) {
      orderFilter = m.dataset.of;
      document.querySelectorAll('[data-of]').forEach(c => c.classList.toggle('active', c === m));
      renderOrders(); return;
    }
    if ((m = t.closest('[data-advance]'))) { advanceOrder(m.dataset.advance); return; }
    if ((m = t.closest('[data-user]'))) { renderUserProfile(m.dataset.user); return; }
    if ((m = t.closest('[data-details]'))) { renderOrderDetail(m.dataset.details); return; }
    if ((m = t.closest('[data-cancel]'))) { cancelOrder(m.dataset.cancel); return; }
    if ((m = t.closest('[data-del-order]'))) { deleteOrder(m.dataset.delOrder); return; }
    if ((m = t.closest('[data-invoice-from]'))) { openInvoiceForm(ordersCache.find(x => x.code === m.dataset.invoiceFrom)); return; }
    if ((m = t.closest('[data-inv-view]'))) { renderInvoiceView(m.dataset.invView); return; }
    if ((m = t.closest('[data-inv-del-btn]'))) { deleteInvoice(m.dataset.invDelBtn); return; }
    if ((m = t.closest('[data-prod-edit]'))) { openProductForm(m.dataset.prodEdit); return; }
    if ((m = t.closest('[data-cat-edit]'))) { openCategoryForm(m.dataset.catEdit); return; }
    if ((m = t.closest('[data-theme-pick]'))) { pickTheme(m.dataset.themePick); return; }
    if ((m = t.closest('[data-inv-del]'))) { readInvItems(); invItems.splice(Number(m.dataset.invDel), 1); renderInvItems(); calcInvTotals(); return; }
  });

  document.getElementById('users-search').addEventListener('input', renderUsers);

  /* الشيت والبيع */
  document.getElementById('open-sheet').addEventListener('click', openSheet);
  document.getElementById('fab-sheet').addEventListener('click', openSheet);
  document.getElementById('sheet-close').addEventListener('click', closeSheet);
  document.getElementById('sheet-bd').addEventListener('click', closeSheet);
  document.getElementById('pos-add').addEventListener('click', () => {
    const el = document.getElementById('pos-code');
    const p = posFindByCode(el.value);
    if (!p) { toast('مفيش منتج بالكود ده'); return; }
    posAddProduct(p);
  });
  document.getElementById('pos-code').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const p = posFindByCode(e.target.value);
    if (!p) { toast('مفيش منتج بالكود ده'); return; }
    posAddProduct(p);
  });
  document.getElementById('pos-q').addEventListener('input', e => renderPosResults(e.target.value));
  document.getElementById('pos-disc').addEventListener('input', renderPos);
  document.getElementById('pos-clear').addEventListener('click', posClear);
  document.getElementById('pos-print').addEventListener('click', posPrint);

  document.getElementById('new-invoice').addEventListener('click', () => openInvoiceForm(null));
  document.getElementById('inf-add-item').addEventListener('click', () => { readInvItems(); invItems.push({ name: '', qty: 1, price: '' }); renderInvItems(); });
  document.getElementById('inf-items').addEventListener('change', e => {
    const m = e.target.dataset && e.target.dataset.invName;
    if (m === undefined) return;
    const p = productsCache.find(x => x.name === e.target.value.trim());
    const pr = document.querySelector(`[data-inv-price="${m}"]`);
    if (p && pr && !parseFloat(pr.value)) { pr.value = p.price; calcInvTotals(); }
  });
  document.getElementById('inf-items').addEventListener('input', calcInvTotals);
  ['inf-name', 'inf-phone', 'inf-gov', 'inf-address'].forEach(id => document.getElementById(id).addEventListener('input', invPreview));
  document.getElementById('inf-delivery').addEventListener('input', calcInvTotals);
  document.getElementById('inf-save').addEventListener('click', saveInvoice);

  document.getElementById('new-product').addEventListener('click', () => openProductForm(null));
  document.getElementById('seed-products').addEventListener('click', seedProducts);
  document.getElementById('ensure-codes').addEventListener('click', ensureCodes);
  document.getElementById('export-products').addEventListener('click', exportProducts);
  document.getElementById('pf-save').addEventListener('click', saveProduct);
  document.getElementById('pf-delete').addEventListener('click', deleteProduct);
  bindImagePick('pf-image-file', d => {
    uploadedImageData = d;
    document.getElementById('pf-preview').innerHTML = `<img src="${d}" alt="">`;
    document.getElementById('pf-image-url').value = '';
  }, 600, 50000);   // صغيرة عشان باقة المتجر تفضل خفيفة
  ['pf-new', 'pf-best', 'pf-hidden', 'cf-hidden'].forEach(id => {
    document.getElementById(id).addEventListener('click', () => document.getElementById(id).classList.toggle('on'));
  });

  document.getElementById('new-category').addEventListener('click', () => openCategoryForm(null));
  document.getElementById('cf-save').addEventListener('click', saveCategory);
  document.getElementById('cf-delete').addEventListener('click', deleteCategory);
  bindImagePick('cf-image-file', d => {
    catImageData = d;
    document.getElementById('cf-preview').innerHTML = `<img src="${d}" alt="">`;
  }, 500, 40000);

  HERO_SLOTS.forEach(h => {
    bindImagePick(h.id + '-file', d => {
      pendingHero[h.field] = d;
      document.getElementById(h.id + '-preview').innerHTML = `<img src="${d}" alt="">`;
    }, 1200);
    document.getElementById(h.id + '-clear').addEventListener('click', () => {
      pendingHero[h.field] = null;
      document.getElementById(h.id + '-preview').innerHTML = '<span>الافتراضية</span>';
    });
  });
  ['sh-open', 'sh-exp', 'sh-count'].forEach(id => document.getElementById(id).addEventListener('input', renderShift));
  document.getElementById('sh-close').addEventListener('click', closeShift);
  document.getElementById('ct-save').addEventListener('click', saveContent);
  document.getElementById('st-save').addEventListener('click', saveSettings);
  document.getElementById('st-sync').addEventListener('click', backfillPublic);
  document.getElementById('st-publish').addEventListener('click', () => publishCatalog(false));

  document.getElementById('gate-signin').addEventListener('click', signIn);
  ['sign-out', 'st-signout', 'sb-signout'].forEach(id => document.getElementById(id).addEventListener('click', () => authMod && authMod.signOut(auth)));

  if (DEMO) {
    document.getElementById('view-gate').hidden = true;
    document.getElementById('ad-app').hidden = false;
    document.getElementById('ad-tabs').hidden = false;
    document.getElementById('owner-email').textContent = ADMIN_EMAIL + ' (معاينة)';
    productsCache = DEMO_PRODUCTS;
    await loadCategories(); await loadOrders(); await loadInvoices(); renderProducts(); renderCategories();
    renderThemes(); fillSettings(); fillContentForm();
    shiftsCache = DEMO_SHIFTS.slice(); document.getElementById('sb-email').textContent = ADMIN_EMAIL + ' (معاينة)';
    if (params.get('view') === 'shift') openShift();
    const th = params.get('theme');
    if (th) { window.RAZMERA_THEMES.apply(th); settingsCache.theme = th; renderThemes(); }
    const v = params.get('view');
    if (v === 'order') renderOrderDetail('RZ-3FGA9');
    else if (v === 'shift') openShift();
    else if (v === 'shift-view') renderShiftView(DEMO_SHIFTS[0].id);
    else if (v === 'invoice-view') renderInvoiceView('INV-1042');
    else if (v === 'invoice-form') openInvoiceForm(DEMO_ORDERS[1]);
    else if (v === 'product-form') openProductForm('sample-1');
    else if (v === 'category-form') openCategoryForm('pajamas');
    else if (v) showView(v);
    else showView('pos');
    return;
  }
  await initFirebase();
  /* وضع القياس على المحاكي: محلي بس (127.0.0.1) */
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu')) {
    fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8181);
    onUser({ email: ADMIN_EMAIL || 'emu@razmera' });
    return;
  }
  authMod.onAuthStateChanged(auth, onUser);
})();





