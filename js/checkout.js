/* ============================================
   RAZMERA — إتمام الطلب (checkout.html)
   --------------------------------------------
   - بيقرأ السلة من localStorage (rz_cart)
   - توصيل ثابت ١٠٠ ج.م لأي محافظة
   - الدفع عند الاستلام بس
   - التأكيد بيفتح واتساب برسالة فيها الطلب كامل
     على رقم المتجر، وبيحفظ الطلب محليًا (rz_orders)
   - لو Firestore متفعّل في المشروع، بيحفظ نسخة
     من الطلب عليه عشان صفحة التتبع تشوف الحالة
     من أي جهاز (خطوة إعداد واحدة من الكونسول —
     مش لازمة عشان الطلب يشتغل)
   ============================================ */
'use strict';

const DATA = window.RAZMERA_DATA;
const DELIVERY_FEE = 100;
const STORE_NUMBER = (window.RAZMERA_WHATSAPP || {}).storeNumber || '201550218946';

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

/* ---------- رسالة الواتساب ---------- */
function buildWhatsAppMessage(order) {
  const lines = [];
  lines.push('طلب جديد من موقع رازميرا');
  lines.push(`رقم الطلب: ${order.code}`);
  lines.push('----------------');
  for (const it of order.items) {
    lines.push(`• ${it.name} ×${arNum(it.qty)} — ${arNum(it.price * it.qty)} ج.م`);
  }
  lines.push('----------------');
  lines.push(`المجموع: ${arNum(order.subtotal)} ج.م`);
  lines.push(`التوصيل: ${arNum(order.delivery)} ج.م`);
  lines.push(`الإجمالي: ${arNum(order.total)} ج.م (دفع عند الاستلام)`);
  lines.push('----------------');
  lines.push(`الاسم: ${order.name}`);
  lines.push(`الموبايل: ${order.phone}`);
  lines.push(`المحافظة: ${order.gov}`);
  lines.push(`العنوان: ${order.address}`);
  if (order.notes) lines.push(`ملاحظات: ${order.notes}`);
  return lines.join('\n');
}

function whatsappUrl(text) {
  return `https://wa.me/${STORE_NUMBER}?text=${encodeURIComponent(text)}`;
}

/* ---------- حفظ الطلب ---------- */
function saveOrderLocal(order) {
  const orders = store.read('rz_orders', {});
  orders[order.code] = order;
  store.write('rz_orders', orders);
}

/* نسخة على Firestore — بتشتغل أول ما قاعدة البيانات تتفعّل
   من الكونسول (خطوة واحدة موضحة في README). لو مش متفعّلة
   أو حصل أي خطأ، الطلب شغال عادي بالواتساب والنسخة المحلية. */
async function saveOrderRemote(order) {
  try {
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    const db = fsMod.getFirestore(app);
    await fsMod.setDoc(fsMod.doc(db, 'orders', order.code), order);
    return true;
  } catch (e) {
    return false;
  }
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
  btn.disabled = true;
  btn.textContent = 'بنأكد طلبك…';

  const msg = buildWhatsAppMessage(order);
  const url = whatsappUrl(msg);

  saveOrderLocal(order);
  /* فتح واتساب لازم يحصل سينكروناس جوا حدث الضغطة،
     قبل أي await — وإلا المتصفح بيعتبره بوب-أب محظور.
     وحفظ Firestore بيتم في الخلفية من غير ما يعطّل
     شاشة النجاح (قاعدة البيانات ممكن لسه مش متفعّلة). */
  window.open(url, '_blank');
  saveOrderRemote(order);

  if (!DEMO) {
    store.write('rz_cart', []);
  }

  showSuccess(order, url);
}

function showSuccess(order, url) {
  document.getElementById('co-form-view').hidden = true;
  const s = document.getElementById('co-success');
  s.hidden = false;
  document.getElementById('sc-code').textContent = order.code;
  document.getElementById('sc-whatsapp').href = url;
  document.getElementById('sc-track').href = `track.html?code=${encodeURIComponent(order.code)}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- تشغيل ---------- */
(async function init() {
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
      showSuccess(demoOrder, whatsappUrl(buildWhatsAppMessage(demoOrder)));
    }
  }
})();
