/* ============================================
   RAZMERA — إتمام الطلب (checkout.html)
   --------------------------------------------
   - بيقرأ السلة من localStorage (rz_cart)
   - توصيل ثابت ١٠٠ ج.م لأي محافظة
   - الدفع عند الاستلام بس
   - التأكيد بيحفظ الطلب على Firestore (بيوصل
     لوحة تحكم المتجر على طول) + نسخة محلية على
     جهاز العميلة (rz_orders) عشان صفحة «طلباتي»
   - شاشة النجاح بتدي العميلة لينك تتبع خاص بيها
     (track.html?code=...) تفتحه في أي وقت أو
     تشاركه على واتساب لو حابة
   ============================================ */
'use strict';

const DATA = window.RAZMERA_DATA;
/* رسوم التوصيل بتتقرا من إعدادات الموقع (لوحة التحكم ← الإعدادات) */
let DELIVERY_FEE = 100;
/* رسوم التوصيل لكل محافظة: نسخة عامة من إعدادات الـ ERP في settings/shop.
   لو النسخة مش موجودة (لسه مااتحفظتش من الـ ERP) بنكمل بالرسوم العامة زي الأول. */
/* ---------- كود الخصم ----------
   بيتقرا كوبون واحد بالكود (القواعد بتسمح بـ get بس، مفيش list). الخصم على المجموع بعد العروض، ومش على التوصيل أبدًا. */
let COUPON = null;   // { code, kind, value } لما يكون متطبّق
function couponDiscount() {
  if (!COUPON) return 0;
  const d = COUPON.kind === 'pct' ? Math.round(subtotal * COUPON.value) / 100 : Math.min(COUPON.value, subtotal);
  return Math.max(0, Math.min(d, subtotal));
}
function orderTotal() { return subtotal - couponDiscount() + DELIVERY_FEE; }
const arDay = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
/* بترجّع { ok, c } أو { ok:false, msg } بسبب مكتوب بالكلام */
function checkCoupon(c, sub) {
  const now = Date.now();
  if (!c || c.active === false) return { ok: false, msg: 'الكود ده مش موجود أو مش شغّال.' };
  if (c.startsAt && now < c.startsAt) return { ok: false, msg: 'الكود ده لسه ما بدأش، بيشتغل من ' + arDay(c.startsAt) + '.' };
  if (c.endsAt && now > c.endsAt + 864e5 - 1) return { ok: false, msg: 'الكود ده خلص يوم ' + arDay(c.endsAt) + '.' };
  if (c.maxUses && (Number(c.uses) || 0) >= c.maxUses) return { ok: false, msg: 'الكود ده خلّص عدد مرات الاستخدام.' };
  if (c.minSubtotal && sub < c.minSubtotal) return { ok: false, msg: 'الكود ده بيشتغل على طلبات من ' + formatPrice(c.minSubtotal) + ' فأكتر، وطلبك ' + formatPrice(sub) + '.' };
  if (!(Number(c.value) > 0) || (c.kind !== 'pct' && c.kind !== 'amount')) return { ok: false, msg: 'الكود ده مش متظبّط، كلمينا على واتساب.' };
  /* الكود اللي بيتحفظ هو معرّف المستند نفسه بعد تنظيفه — ممنوع يبقى فيه
     "/" أو أي حرف يكسر مسار Firestore وقت تأكيد الطلب. */
  const safeCode = String(c.id || c.code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!safeCode) return { ok: false, msg: 'الكود ده مش متظبّط، كلمينا على واتساب.' };
  return { ok: true, c: { code: safeCode, kind: c.kind, value: Number(c.value) } };
}
async function fetchCoupon(code, fsMod, db) {
  const safe = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!safe) return null;
  const sn = await fsMod.getDoc(fsMod.doc(db, 'coupons', safe));
  return sn.exists() ? Object.assign({ id: sn.id }, sn.data()) : null;
}
async function getFs() {
  const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
  const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
  return { fsMod, db: fsMod.getFirestore(app) };
}
function setCouponMsg(text, kind) { const m = document.getElementById('co-coupon-msg'); if (m) { m.textContent = text || ''; m.className = 'co-coupon-msg' + (kind ? ' ' + kind : ''); } }
async function applyCouponCode() {
  const inp = document.getElementById('co-coupon'), btn = document.getElementById('co-coupon-apply');
  const code = String(inp.value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) { setCouponMsg('اكتبي الكود الأول.', 'bad'); return; }
  btn.disabled = true; setCouponMsg('بنتأكد من الكود…');
  try {
    let c = null;
    if (DEMO) c = (window.__DEMO_COUPONS || {})[code] || null;
    else { const { fsMod, db } = await getFs(); c = await withTimeout(fetchCoupon(code, fsMod, db), 6000, undefined); if (c === undefined) throw new Error('timeout'); }
    const r = checkCoupon(c, subtotal);
    if (!r.ok) { COUPON = null; setCouponMsg(r.msg, 'bad'); }
    else { COUPON = r.c; setCouponMsg('اتطبّق الكود ' + COUPON.code + ' ✓', 'ok'); }
  } catch (e) { COUPON = null; setCouponMsg('معرفناش نتأكد من الكود دلوقتي، جرّبي تاني.', 'bad'); }
  btn.disabled = false; renderSummary();
}
let SHOP_PAY = [];         // طرق دفع المحفظة المفعّلة من الـ ERP (لازم يكون ليها رقم)، فاضية = دفع عند الاستلام بس
let SHOP_FEES = null;       // { default, byGov } أو null
let BASE_FEE = 100;         // رسوم الموقع القديمة، بتتستخدم لو مفيش SHOP_FEES
function feeFor(gov) {
  if (SHOP_FEES) {
    const v = gov && SHOP_FEES.byGov ? SHOP_FEES.byGov[gov] : undefined;
    if (typeof v === 'number' && v >= 0) return v;
    if (typeof SHOP_FEES.default === 'number' && SHOP_FEES.default >= 0) return SHOP_FEES.default;
  }
  return BASE_FEE;
}
function pickShopPay(d) {
  const a = d && Array.isArray(d.payMethods) ? d.payMethods : [];
  return a.filter(m => m && typeof m.id === 'string' && m.id !== 'cash' && String(m.account || '').trim()).map(m => ({ id: m.id, label: String(m.label || m.id), account: String(m.account).trim() }));
}
function pickShopFees(d) {
  const f = d && d.deliveryFees;
  if (!f || typeof f !== 'object') return null;
  const byGov = {};
  Object.keys(f.byGov || {}).forEach(g => { if (typeof f.byGov[g] === 'number' && f.byGov[g] >= 0) byGov[g] = f.byGov[g]; });
  return { default: (typeof f.default === 'number' && f.default >= 0) ? f.default : null, byGov };
}

const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية',
  'الغربية', 'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط',
  'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد',
  'مطروح', 'شمال سيناء', 'جنوب سيناء'
];

/* ---------- أدوات ---------- */
function formatPrice(n) {
  return n.toLocaleString('en-EG') + ' ج.م';
}
function arNum(n) {
  // أرقام لاتينية زي كل الأسعار في المتجر
  return Number(n).toLocaleString('en-EG');
}
const store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
};

function normalizePhone(raw) {
  let digits = String(raw || '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\D/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return /^1[0125]\d{8}$/.test(digits) ? digits : null;
}

function makeOrderCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(5);
  crypto.getRandomValues(buf);
  return 'RZ-' + [...buf].map(b => chars[b % chars.length]).join('');
}

/* ---------- بيانات الطلب ---------- */
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');

let cartEntries = store.read('rz_cart', []);
if (DEMO && cartEntries.length === 0) {
  cartEntries = [['sample-1', 1], ['sample-3', 2]]; // معاينة بس — مش بتتحفظ
}

let items = []; // {id, name, price, qty, image}
let subtotal = 0;

function splitKey(k) { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; }

async function loadCart() {
  for (const [key, qty] of cartEntries) {
    const { id, v } = splitKey(key);
    const p = await DATA.getProductById(id);
    if (!p || qty < 1) continue;
    const vs = Array.isArray(p.variants) ? p.variants : [];
    const vv = v ? vs.find(x => String(x.key != null ? x.key : x.label) === v) : null;
    items.push({ id: p.id, name: p.name, price: p.price, qty, image: p.image, variant: vv ? v : '', variantLabel: vv ? String(vv.label || vv.key) : '' });
    subtotal += p.price * qty;
  }
}

/* ---------- عرض الملخص ---------- */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function renderSummary() {
  const wrap = document.getElementById('co-items');
  wrap.innerHTML = items.map(it => `
    <div class="co-item">
      <img src="${esc(it.image)}" alt="${esc(it.name)}">
      <div class="co-item-info">
        <b>${esc(it.name)}</b>
        ${it.variantLabel ? `<span>المقاس: ${esc(it.variantLabel)}</span>` : ''}
        <span>الكمية: ${arNum(it.qty)}</span>
      </div>
      <span class="co-item-price">${formatPrice(it.price * it.qty)}</span>
    </div>`).join('');
  document.getElementById('co-subtotal').textContent = formatPrice(subtotal);
  document.getElementById('co-delivery').textContent = formatPrice(DELIVERY_FEE);
  const dl = document.getElementById('co-delivery-label');
  if (dl) dl.textContent = document.getElementById('f-gov').value ? 'التوصيل (' + document.getElementById('f-gov').value + ')' : 'التوصيل';
  const dRow = document.getElementById('co-disc-row'), dsc = couponDiscount();
  if (dRow) { dRow.hidden = !dsc; if (dsc) { document.getElementById('co-disc').textContent = '− ' + formatPrice(dsc); document.getElementById('co-disc-label').textContent = 'خصم الكوبون ' + COUPON.code; } }
  const total = orderTotal();
  document.getElementById('co-total').textContent = formatPrice(total);
  document.getElementById('co-confirm').textContent = `تأكيد الطلب · الإجمالي ${formatPrice(total)}`;
}

/* ---------- طريقة الدفع ----------
   الكاش عند الاستلام دايمًا موجود. المحافظ بتظهر بس لو اتفعّلت في إعدادات الـ ERP ومعاها رقم. */
function renderPayment() {
  const card = document.querySelector('.cod-card');
  if (!card) return;
  if (!SHOP_PAY.length) { card.hidden = false; const old = document.getElementById('co-pay'); if (old) old.remove(); return; }
  card.hidden = true;
  let box = document.getElementById('co-pay');
  if (!box) { box = document.createElement('section'); box.id = 'co-pay'; box.className = 'co-card'; card.parentNode.insertBefore(box, card); }
  const cur = (document.querySelector('input[name="co-paym"]:checked') || {}).value || 'cash';
  const opt = (id, title, sub) => `<label class="pay-opt"><input type="radio" name="co-paym" value="${id}"${cur === id ? ' checked' : ''}><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  box.innerHTML = '<h2 class="co-card-title">طريقة الدفع</h2>' +
    opt('cash', 'الدفع عند الاستلام', 'تدفعي كاش وقت ما الطلب يوصلك. التغليف سري دايمًا.') +
    SHOP_PAY.map(m => opt(m.id, m.label, 'حوّلي على: <bdi dir="ltr">' + String(m.account).replace(/[<>&"]/g, '') + '</bdi>')).join('');
}
function chosenPay() {
  const el = document.querySelector('input[name="co-paym"]:checked');
  const id = el ? el.value : 'cash';
  return id === 'cash' || SHOP_PAY.some(m => m.id === id) ? id : 'cash';
}

/* ---------- الفورم ---------- */
function fillGovernorates() {
  const sel = document.getElementById('f-gov');
  sel.innerHTML = '<option value="" selected disabled>اختاري المحافظة</option>' +
    GOVERNORATES.map(g => `<option value="${g}">${g}</option>`).join('');
}

function setInvalid(id, msg) {
  const field = document.getElementById(id).closest('.field');
  field.classList.add('invalid');
  field.querySelector('.err').textContent = msg;
}
function clearInvalid() {
  document.querySelectorAll('.field.invalid').forEach(f => f.classList.remove('invalid'));
}

function readForm() {
  clearInvalid();
  const name = document.getElementById('f-name').value.trim();
  const phone = normalizePhone(document.getElementById('f-phone').value);
  const gov = document.getElementById('f-gov').value;
  const address = document.getElementById('f-address').value.trim();
  const notes = document.getElementById('f-notes').value.trim();

  let ok = true;
  if (name.length < 2) { setInvalid('f-name', 'اكتبي اسمك'); ok = false; }
  if (!phone) { setInvalid('f-phone', 'اكتبي رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)'); ok = false; }
  if (!gov) { setInvalid('f-gov', 'اختاري المحافظة'); ok = false; }
  if (address.length < 10) { setInvalid('f-address', 'اكتبي العنوان بالتفصيل (شارع، عمارة، شقة، علامة مميزة)'); ok = false; }

  return ok ? { name, phone: '0' + phone, gov, address, notes } : null;
}

/* ---------- لينك التتبع ---------- */
function trackUrl(code) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${base}track.html?code=${encodeURIComponent(code)}`;
}

/* ---------- حفظ الطلب ---------- */
function saveOrderLocal(order) {
  const orders = store.read('rz_orders', {});
  orders[order.code] = order;
  store.write('rz_orders', orders);
}

function withTimeout(promise, ms, value) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve(value), ms))
  ]);
}

/* حفظ الطلب على Firestore — ده اللي بيوصّل الطلب للوحة
   تحكم المتجر. محاولتين مع مهلة، ولو فشلت بنقول للعميلة
   تجرب تاني بدل ما الطلب يضيع. */
async function saveOrderRemote(order, attempts = 2) {
  for (let i = 0; i < attempts; i++) {
    try {
      const ok = await withTimeout((async () => {
        const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
        const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
        const app = appMod.getApps().length
          ? appMod.getApp()
          : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
        const db = fsMod.getFirestore(app);
        await fsMod.setDoc(fsMod.doc(db, 'orders', order.code), order);
        /* نسخة التتبّع العامة: حالة وأصناف وإجمالي من غير بيانات شخصية.
           منفصلة عشان لو فشلت الطلب نفسه ميضيعش. */
        try {
          await fsMod.setDoc(fsMod.doc(db, 'orders_public', order.code), {
            code: order.code, createdAt: order.createdAt, status: order.status,
            items: order.items.map(it => ({ name: it.name, price: it.price, qty: it.qty })),
            subtotal: order.subtotal, delivery: order.delivery, total: order.total
          });
        } catch (e) { /* قواعد قديمة — التتبّع هيرجع للنسخة الأصلية */ }
        return true;
      })(), 8000, false);
      if (ok) return true;
    } catch (e) { /* نحاول تاني */ }
    if (i < attempts - 1) await new Promise(r => setTimeout(r, 1500));
  }
  return false;
}

/* ---------- مراجعة الأسعار والمخزون قبل الحفظ ----------
   مهما كان اللي في كاش الجهاز، قبل ما الطلب يتسجل بنقرا المنتجات
   والتوصيل من Firestore. لو سعر أو توصيل اتغير بنحدّث الملخص
   وبنطلب من العميلة تأكد تاني، ولو منتج خلص أو اتشال بنقولها. */
async function verifyFresh() {
  const problems = [];
  let changed = false;
  const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
  const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
  const db = fsMod.getFirestore(app);
  const real = items.filter(it => !String(it.id).startsWith('sample-'));
  const [snaps, st, shop, freshOffers] = await withTimeout(Promise.all([
    Promise.all(real.map(it => fsMod.getDoc(fsMod.doc(db, 'products', it.id)))),
    fsMod.getDoc(fsMod.doc(db, 'settings', 'site')),
    fsMod.getDoc(fsMod.doc(db, 'settings', 'shop')).catch(() => null),
    fsMod.getDocs(fsMod.collection(db, 'offers')).then(q => q.docs.map(d => d.data())).catch(() => null)
  ]), 8000, null) || [null, null, null, null];
  if (!snaps) throw new Error('verify-timeout');
  const gone = [];
  real.forEach((it, i) => {
    const sn = snaps[i];
    const p = sn.exists() ? sn.data() : null;
    if (!p || p.hidden) { gone.push(it.id); problems.push(`«${it.name}» مبقاش متاح واتشال من طلبك.`); return; }
    const pvs = Array.isArray(p.variants) ? p.variants : [];
    let avail = typeof p.stock === 'number' ? p.stock : null;
    if (pvs.length) {
      const pv = it.variant ? pvs.find(x => String(x.key != null ? x.key : x.label) === it.variant) : null;
      avail = pv ? (Number(pv.stock) || 0) : 0;
      if (!it.variant) { gone.push(it.id); problems.push(`«${it.name}» بقى ليه مقاسات، اختاري المقاس من صفحة المنتج.`); return; }
    }
    if (avail != null && avail < it.qty) {
      if (avail <= 0) { gone.push(it.id); problems.push(`«${it.name}»${it.variantLabel ? ' مقاس ' + it.variantLabel : ''} خلص من المخزون واتشال من طلبك.`); return; }
      it.qty = avail; changed = true;
      problems.push(`المتاح من «${it.name}» ${arNum(avail)} بس، عدّلنا الكمية.`);
    }
    const opct = freshOffers ? DATA.offerPctFor({ id: it.id, category: p.category }, freshOffers) : 0;
    const freshPrice = opct ? DATA.priceWithPct(p.price, opct) : Number(p.price);
    if (freshPrice !== Number(it.price)) {
      problems.push(`سعر «${it.name}» اتغير من ${formatPrice(it.price)} لـ ${formatPrice(freshPrice)}.`);
      it.price = freshPrice; changed = true;
    }
    if (p.name && p.name !== it.name) { it.name = p.name; changed = true; }
  });
  if (st && st.exists() && st.data().deliveryFee !== '' && st.data().deliveryFee != null && Number(st.data().deliveryFee) >= 0) BASE_FEE = Number(st.data().deliveryFee);
  SHOP_FEES = shop && shop.exists() ? pickShopFees(shop.data()) : null;
  if (COUPON) {
    let fc = null, failed = false;
    try { const g = await getFs(); fc = await withTimeout(fetchCoupon(COUPON.code, g.fsMod, g.db), 6000, undefined); if (fc === undefined) failed = true; } catch (e) { failed = true; }
    const subNow = items.filter(it => !gone.includes(it.id)).reduce((sum, it) => sum + it.price * it.qty, 0);
    const r = failed ? { ok: false, msg: 'معرفناش نتأكد من الكود دلوقتي.' } : checkCoupon(fc, subNow);
    if (!r.ok) { problems.push('كود الخصم اتشال من طلبك: ' + r.msg); COUPON = null; setCouponMsg(r.msg, 'bad'); changed = true; }
    else if (r.c.kind !== COUPON.kind || r.c.value !== COUPON.value) { COUPON = r.c; problems.push('قيمة كود الخصم اتغيرت.'); changed = true; }
  }
  const pickedPay = (document.querySelector('input[name="co-paym"]:checked') || {}).value || 'cash';
  SHOP_PAY = shop && shop.exists() ? pickShopPay(shop.data()) : [];
  if (pickedPay !== 'cash' && !SHOP_PAY.some(m => m.id === pickedPay)) { problems.push('طريقة الدفع اللي اخترتيها اتشالت، اتحولت لدفع عند الاستلام.'); changed = true; }
  renderPayment();
  const gov = document.getElementById('f-gov').value;
  const freshFee = feeFor(gov);
  if (freshFee !== DELIVERY_FEE) {
    problems.push(`رسوم التوصيل اتغيرت لـ ${formatPrice(freshFee)}.`);
    DELIVERY_FEE = freshFee; changed = true;
  }
  if (gone.length) {
    items = items.filter(it => !gone.includes(it.id));
    cartEntries = cartEntries.filter(([k]) => !gone.includes(splitKey(k).id));
    store.write('rz_cart', cartEntries);
    changed = true;
  }
  if (changed) {
    subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    cartEntries = items.map(it => [it.variant ? it.id + '::' + it.variant : it.id, it.qty]);
    store.write('rz_cart', cartEntries);
    if (items.length) renderSummary();
  }
  return problems;
}

/* بعد الطلب: لو العضوة مسجلة دخول بنحفظ ملخص الطلب في حسابها هي (users/{uid}.myOrders)
   عشان تلاقي طلباتها من أي جهاز. الجزء بتاع activity (اللي الأدمن بيشوفه) لسه مربوط بالموافقة.
   مفيش أي حاجة بتتكتب لو مش مسجلة دخول. */
async function syncMemberActivityAfterOrder(order) {
  const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
  const authMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
  const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
  const auth = authMod.getAuth(app);
  if (auth.authStateReady) await auth.authStateReady();
  const u = auth.currentUser;
  if (!u) return;
  const db = fsMod.getFirestore(app);
  const ref = fsMod.doc(db, 'users', u.uid);
  const snap = await fsMod.getDoc(ref);
  const d = snap.exists() ? snap.data() : {};
  const entry = {
    code: order.code, createdAt: order.createdAt, total: order.total, delivery: order.delivery,
    status: 'new',
    items: order.items.map(it => ({ id: String(it.id), name: it.name, qty: it.qty, price: it.price }))
  };
  const prev = Array.isArray(d.myOrders) ? d.myOrders.filter(o => o && o.code !== entry.code) : [];
  const upd = { myOrders: [entry].concat(prev).slice(0, 20) };
  if (d.consent && d.consent.activity === true) {
    upd.activity = {
      lastVisit: new Date().toISOString(),
      cart: [],
      lastOrder: { code: order.code, at: order.createdAt, total: order.total, items: entry.items }
    };
  }
  await fsMod.setDoc(ref, upd, { merge: true });
}

/* ---------- التأكيد ---------- */
async function confirmOrder() {
  if (items.length === 0) return;
  const form = readForm();
  if (!form) {
    document.querySelector('.field.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const errBox = document.getElementById('co-error');
  if (!window.__errDefault) window.__errDefault = errBox.textContent;
  const confirmBtn = document.getElementById('co-confirm');
  if (!DEMO) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'بنراجع الأسعار…';
    let problems;
    try { problems = await verifyFresh(); }
    catch (e) {
      errBox.hidden = false;
      errBox.textContent = 'مقدرناش نتأكد من الأسعار دلوقتي، جرّبي تاني.';
      confirmBtn.disabled = false;
      confirmBtn.textContent = `تأكيد الطلب · الإجمالي ${formatPrice(orderTotal())}`;
      return;
    }
    if (problems.length) {
      confirmBtn.disabled = false;
      if (items.length === 0) {
        document.getElementById('co-empty').hidden = false;
        document.getElementById('co-form-view').hidden = true;
        return;
      }
      errBox.hidden = false;
      errBox.textContent = problems.join(' ') + ' راجعي الإجمالي واضغطي تأكيد تاني.';
      errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    confirmBtn.disabled = false;
  }

  const order = {
    code: makeOrderCode(),
    createdAt: new Date().toISOString(),
    createdAtMs: Date.now(),   // رقم للترتيب والتقسيم لصفحات (الطلبات القديمة مفيهاش)
    status: 'new',
    items: items.map(it => ({ id: it.id, name: it.name, price: it.price, qty: it.qty, variant: it.variant || null })),
    subtotal,
    delivery: DELIVERY_FEE,
    total: orderTotal(),
    coupon: COUPON ? { code: COUPON.code, discount: couponDiscount() } : null,
    payMethod: chosenPay(),
    ...form
  };

  const btn = document.getElementById('co-confirm');
  const err = document.getElementById('co-error');
  err.hidden = true;
  err.textContent = window.__errDefault || err.textContent;
  btn.disabled = true;
  btn.textContent = 'بنأكد طلبك…';

  const saved = await saveOrderRemote(order);
  if (!saved) {
    err.hidden = false;
    btn.disabled = false;
    btn.textContent = `تأكيد الطلب · الإجمالي ${formatPrice(order.total)}`;
    err.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  saveOrderLocal(order);
  if (!DEMO) {
    store.write('rz_cart', []);
    if (window.RZ_activityChanged) window.RZ_activityChanged();
  }

  if (!DEMO) syncMemberActivityAfterOrder(order).catch(() => {});
  showSuccess(order);
}

function showSuccess(order) {
  document.getElementById('co-form-view').hidden = true;
  const s = document.getElementById('co-success');
  s.hidden = false;
  document.getElementById('sc-code').textContent = order.code;
  const url = trackUrl(order.code);
  document.getElementById('sc-link').value = url;
  document.getElementById('sc-track').href = url;
  document.getElementById('sc-share').href =
    `https://wa.me/?text=${encodeURIComponent('تتبعي طلبك من رازميرا: ' + url)}`;
  const copyBtn = document.getElementById('sc-copy');
  copyBtn.addEventListener('click', async () => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch (e) {
      const field = document.getElementById('sc-link');
      field.focus();
      field.select();
    }
    copyBtn.textContent = copied ? 'اتنسخ ✓' : 'ظلّلي اللينك وانسخيه';
    setTimeout(() => { copyBtn.textContent = 'نسخ اللينك'; }, 2000);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- تشغيل ---------- */
(async function init() {
  try {
    const s = await DATA.getSiteSettings();
    if (Number(s.deliveryFee) >= 0 && s.deliveryFee !== '') BASE_FEE = Number(s.deliveryFee);
  } catch (e) { /* الافتراضي ١٠٠ */
  }
  try {
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    const sh = await withTimeout(fsMod.getDoc(fsMod.doc(fsMod.getFirestore(app), 'settings', 'shop')), 5000, null);
    SHOP_FEES = sh && sh.exists() ? pickShopFees(sh.data()) : null;
    SHOP_PAY = sh && sh.exists() ? pickShopPay(sh.data()) : [];
  } catch (e) { SHOP_FEES = null; SHOP_PAY = []; }
  DELIVERY_FEE = feeFor('');
  await loadCart();
  if (items.length === 0) {
    document.getElementById('co-empty').hidden = false;
    document.getElementById('co-form-view').hidden = true;
    return;
  }
  /* الفورم مستخبي في الـHTML لحد ما السلة تتحمّل — مفيش فورم بشرطات */
  document.getElementById('co-form-view').hidden = false;
  fillGovernorates();
  renderPayment();
  renderSummary();
  document.getElementById('co-confirm').addEventListener('click', confirmOrder);
  document.getElementById('co-coupon-apply').addEventListener('click', applyCouponCode);
  document.getElementById('co-coupon').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyCouponCode(); } });
  document.getElementById('f-gov').addEventListener('change', () => {
    DELIVERY_FEE = feeFor(document.getElementById('f-gov').value);
    renderSummary();
  });
  if (DEMO) {
    document.getElementById('f-name').value = 'مثال: سارة محمد';
    document.getElementById('f-phone').value = '0100 123 4567';
    document.getElementById('f-gov').value = 'القاهرة';
    document.getElementById('f-address').value = '١٥ شارع التحرير، الدقي، عمارة ٣، الدور الثاني';
    document.getElementById('f-notes').value = 'الاتصال قبل التوصيل';
    if (params.has('done')) {
      const demoOrder = {
        code: 'RZ-DEMO1', createdAt: new Date().toISOString(), status: 'new',
        items: items.map(it => ({ id: it.id, name: it.name, price: it.price, qty: it.qty })),
        subtotal, delivery: DELIVERY_FEE, total: orderTotal(),
        name: 'سارة محمد', phone: '01001234567', gov: 'القاهرة',
        address: '١٥ شارع التحرير، الدقي', notes: ''
      };
      showSuccess(demoOrder);
    }
  }
})();
