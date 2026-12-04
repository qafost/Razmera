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
  return n.toLocaleString('ar-EG');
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

async function loadCart() {
  for (const [id, qty] of cartEntries) {
    const p = await DATA.getProductById(id);
    if (!p || qty < 1) continue;
    items.push({ id: p.id, name: p.name, price: p.price, qty, image: p.image });
    subtotal += p.price * qty;
  }
}

/* ---------- عرض الملخص ---------- */
function renderSummary() {
  const wrap = document.getElementById('co-items');
  wrap.innerHTML = items.map(it => `
    <div class="co-item">
      <img src="${it.image}" alt="${it.name}">
      <div class="co-item-info">
        <b>${it.name}</b>
        <span>الكمية: ${arNum(it.qty)}</span>
      </div>
      <span class="co-item-price">${formatPrice(it.price * it.qty)}</span>
    </div>`).join('');
  document.getElementById('co-subtotal').textContent = formatPrice(subtotal);
  document.getElementById('co-delivery').textContent = formatPrice(DELIVERY_FEE);
  const total = subtotal + DELIVERY_FEE;
  document.getElementById('co-total').textContent = formatPrice(total);
  document.getElementById('co-confirm').textContent = `تأكيد الطلب · الإجمالي ${formatPrice(total)}`;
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

/* ---------- التأكيد ---------- */
async function confirmOrder() {
  if (items.length === 0) return;
  const form = readForm();
  if (!form) {
    document.querySelector('.field.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const order = {
    code: makeOrderCode(),
    createdAt: new Date().toISOString(),
    status: 'new',
    items: items.map(it => ({ id: it.id, name: it.name, price: it.price, qty: it.qty })),
    subtotal,
    delivery: DELIVERY_FEE,
    total: subtotal + DELIVERY_FEE,
    ...form
  };

  const btn = document.getElementById('co-confirm');
  const err = document.getElementById('co-error');
  err.hidden = true;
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
  }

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
    if (Number(s.deliveryFee) >= 0 && s.deliveryFee !== '') DELIVERY_FEE = Number(s.deliveryFee);
  } catch (e) { /* الافتراضي ١٠٠ */
  }
  await loadCart();
  if (items.length === 0) {
    document.getElementById('co-empty').hidden = false;
    document.getElementById('co-form-view').hidden = true;
    return;
  }
  fillGovernorates();
  renderSummary();
  document.getElementById('co-confirm').addEventListener('click', confirmOrder);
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
        subtotal, delivery: DELIVERY_FEE, total: subtotal + DELIVERY_FEE,
        name: 'سارة محمد', phone: '01001234567', gov: 'القاهرة',
        address: '١٥ شارع التحرير، الدقي', notes: ''
      };
      showSuccess(demoOrder);
    }
  }
})();
