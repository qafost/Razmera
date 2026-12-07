/* ============================================
   RAZMERA — تتبع الطلب (track.html)
   --------------------------------------------
   العميلة بتدخل رقم الطلب (RZ-XXXXX) فبنشوف:
   1. على Firestore لو متفعّل — الحالة لايف من أي جهاز
   2. ولو لأ، في الطلبات المحفوظة على نفس الجهاز
      اللي اتعمل منه الطلب (rz_orders)

   لو الطلب مش موجود، بنوجّهها تسأل على واتساب
   برسالة جاهزة فيها رقم الطلب.
   ============================================ */
'use strict';

const STORE_NUMBER = (window.RAZMERA_WHATSAPP || {}).storeNumber || '201550218946';

const STATUS_STEPS = [
  { key: 'new',       label: 'استلمنا طلبك' },
  { key: 'confirmed', label: 'تم تأكيد الطلب' },
  { key: 'shipped',   label: 'طلبك في الطريق' },
  { key: 'delivered', label: 'تم التسليم' }
];

function formatPrice(n) {
  return n.toLocaleString('en-EG') + ' ج.م';
}
function arNum(n) {
  return n.toLocaleString('ar-EG-u-nu-latn');
}
function inquiryUrl(code) {
  const text = `أهلاً، عايزة أطمن على حالة طلبي رقم ${code}`;
  return `https://wa.me/${STORE_NUMBER}?text=${encodeURIComponent(text)}`;
}

function normalizeCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\s+/g, '');
}

/* ---------- البحث ---------- */
const localStore = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
};

async function fetchRemoteOrder(code) {
  try {
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    const db = fsMod.getFirestore(app);
    try {
      const pub = await fsMod.getDoc(fsMod.doc(db, 'orders_public', code));
      if (pub.exists()) return pub.data();
    } catch (e) { /* قواعد قديمة */ }
    const snap = await fsMod.getDoc(fsMod.doc(db, 'orders', code));
    return snap.exists() ? snap.data() : null;
  } catch (e) {
    return null; // Firestore مش متفعّل لسه — بنكمّل بالمحلي
  }
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve(null), ms))
  ]);
}

async function findOrder(code) {
  /* Firestore ممكن يفضل يحاول لو قاعدة البيانات مش متفعّلة لسه،
     فبنديله ٦ ثواني بالكتير وبعدين بنكمّل بالنسخة المحلية. */
  const remote = await withTimeout(fetchRemoteOrder(code), 6000);
  if (remote) return remote;
  const orders = localStore.read('rz_orders', {});
  return orders[code] || null;
}

/* ---------- العرض ---------- */
function stepIndex(status) {
  const i = STATUS_STEPS.findIndex(s => s.key === status);
  return i === -1 ? 0 : i;
}


function stepsMarkup(status) {
  if (status === 'cancelled') {
    return `<li class="step now cancelled"><span class="dot"></span><span class="step-label">تم إلغاء الطلب — للاستفسار تواصلي معنا واتساب</span></li>`;
  }
  const now = stepIndex(status);
  return STATUS_STEPS.map((s, i) => {
    const cls = i < now ? 'done' : (i === now ? 'now' : '');
    return `<li class="step ${cls}"><span class="dot"></span><span class="step-label">${esc(s.label)}</span></li>`;
  }).join('');
}

/* كل حاجة جاية من Firestore بتتعرض كنص مش HTML.
   اسم الصنف والكود بييجوا من طلب العميلة — يعني أي حد يقدر
   يكتب فيهم أي حاجة، فلازم نهربهم قبل ما نحطهم في الصفحة. */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function renderOrder(order) {
  const date = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  const steps = stepsMarkup(order.status);

  const items = (order.items || []).map(it =>
    `<div class="co-row"><span>${esc(it.name)} ×${arNum(it.qty)}</span><b>${formatPrice(it.price * it.qty)}</b></div>`
  ).join('');

  document.getElementById('t-result').innerHTML = `
    <section class="co-card">
      <div class="track-head">
        <h2 class="co-card-title">طلب رقم <b class="track-code" dir="ltr">${esc(order.code)}</b></h2>
        <span class="track-date">${date}</span>
      </div>
      <ol class="stepper">${steps}</ol>
      <div class="co-rows">
        ${items}
        <div class="co-row"><span>التوصيل</span><b>${formatPrice(order.delivery ?? 100)}</b></div>
        <div class="co-row total"><span>الإجمالي (دفع عند الاستلام)</span><b>${formatPrice(order.total)}</b></div>
      </div>
      <a class="cta wide" href="${inquiryUrl(order.code)}" target="_blank" rel="noopener">اسألي عن طلبك على واتساب</a>
    </section>`;
  document.getElementById('t-result').hidden = false;
}

function renderNotFound(code) {
  document.getElementById('t-notfound').hidden = false;
  document.getElementById('t-ask').href = inquiryUrl(code);
}

/* ---------- طلبات الجهاز (التتبع التلقائي) ---------- */
function orderCard(order) {
  const date = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const steps = stepsMarkup(order.status);
  const items = (order.items || []).map(it =>
    `<div class="co-row"><span>${esc(it.name)} ×${arNum(it.qty)}</span><b>${formatPrice(it.price * it.qty)}</b></div>`
  ).join('');
  return `
    <section class="co-card">
      <div class="track-head">
        <h2 class="co-card-title">طلب رقم <b class="track-code" dir="ltr">${esc(order.code)}</b></h2>
        <span class="track-date">${date}</span>
      </div>
      <ol class="stepper">${steps}</ol>
      <div class="co-rows">
        ${items}
        <div class="co-row"><span>التوصيل</span><b>${formatPrice(order.delivery ?? 100)}</b></div>
        <div class="co-row total"><span>الإجمالي (دفع عند الاستلام)</span><b>${formatPrice(order.total)}</b></div>
      </div>
      <a class="cta wide" href="${inquiryUrl(order.code)}" target="_blank" rel="noopener">اسألي عن طلبك على واتساب</a>
    </section>`;
}

/* بيجيب أحدث حالة لكل طلب محلي من Firestore (لو متفعّل).
   الطلب اللي حالته "تم التسليم" بينشال من الجهاز تلقائيًا —
   زي ما صاحب المتجر طلب: الكود بيفضل محفوظ لحد ما الطلب يوصل. */
async function renderLocalOrders() {
  try {
    const hint = document.getElementById('t-account');
    if (hint) { hint.hidden = true; hint.classList.remove('below'); }
    const orders = localStore.read('rz_orders', {});
    let list = Object.values(orders).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt)));
    const acc = await accountOrders();
    const localCodes = {};
    list.forEach(o => { localCodes[o.code] = 1; });
    /* طلبات الحساب اللي مش على الجهاز ده بتتضاف — الأحدث الأول */
    const fromAccount = acc.list
      .filter(o => o && o.code && !localCodes[o.code])
      .map(o => ({ code: o.code, createdAt: o.createdAt, status: o.status || 'new',
        items: o.items || [], delivery: o.delivery, total: o.total, fromAccount: true }));
    if (fromAccount.length) list = list.concat(fromAccount);
    list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    if (list.length === 0) {
      if (!acc.signedIn) accountHint(false);
      return false;
    }

    const refreshed = await Promise.all(list.map(async o => {
      const remote = await withTimeout(fetchRemoteOrder(o.code), 6000);
      return remote ? { ...o, status: remote.status || o.status } : o;
    }));

    const stillOpen = {};
    for (const o of refreshed) {
      if (!o.fromAccount && o.status !== 'delivered') stillOpen[o.code] = orders[o.code];
    }
    localStore.write('rz_orders', stillOpen);

    const wrap = document.getElementById('t-list');
    wrap.innerHTML = '<h2 class="t-list-title">طلباتك</h2>' +
      (fromAccount.length ? '<p class="t-list-sub">منها طلبات من حسابك — بتظهر على أي جهاز</p>' : '') +
      refreshed.map(orderCard).join('');
    wrap.hidden = false;
    document.getElementById('t-entry-title').textContent = 'تتبعي طلب من جهاز تاني';
    if (!acc.signedIn) accountHint(true);
    return true;
  } catch (e) {
    return false;
  }
}

/* سطر صغير بيقول للعضوة إن طلباتها تظهر على أي جهاز لو سجلت دخول */
function accountHint(hasList) {
  const host = document.getElementById('t-account');
  if (!host) return;
  host.innerHTML = '<a href="login.html">سجّلي دخول</a> عشان طلباتك تظهر على أي جهاز، مش على الجهاز ده بس.';
  host.hidden = false;
  if (hasList) host.classList.add('below');
}

/* ---------- طلبات الحساب (أي جهاز) ----------
   العضوة المسجلة عندها ملخص طلباتها في users/{uid}.myOrders (بيتكتب وقت الطلب).
   بنقراه هنا، وبنكمّل الحالة اللايف من orders_public لكل كود. */
async function accountOrders() {
  try {
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const authMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    const auth = authMod.getAuth(app);
    if (auth.authStateReady) await auth.authStateReady();
    const u = auth.currentUser;
    if (!u) return { signedIn: false, list: [] };
    const db = fsMod.getFirestore(app);
    const snap = await withTimeout(fsMod.getDoc(fsMod.doc(db, 'users', u.uid)), 6000);
    const d = snap && snap.exists() ? snap.data() : {};
    return { signedIn: true, list: Array.isArray(d.myOrders) ? d.myOrders : [] };
  } catch (e) {
    return { signedIn: false, list: [] };
  }
}

/* ---------- تشغيل ---------- */
async function lookup(raw) {
  const code = normalizeCode(raw);
  document.getElementById('t-result').hidden = true;
  document.getElementById('t-notfound').hidden = true;
  if (!code) return;

  const btn = document.getElementById('t-go');
  btn.disabled = true;
  btn.textContent = 'بندور…';
  const order = await findOrder(code);
  btn.disabled = false;
  btn.textContent = 'تتبعي';

  if (order) renderOrder(order);
  else renderNotFound(code);
}

(function init() {
  const input = document.getElementById('t-code');
  document.getElementById('t-go').addEventListener('click', () => lookup(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') lookup(input.value);
  });
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) {
    document.getElementById('t-entry-title').textContent = 'تتبعي طلب من جهاز تاني';
    const demoOrders = [
      { code: 'RZ-DEMO2', createdAt: new Date().toISOString(), status: 'shipped',
        items: [{ id: 'sample-4', name: 'طقم دانتيل فاخر', price: 1450, qty: 1 }],
        subtotal: 1450, delivery: 100, total: 1550,
        name: 'سارة محمد', phone: '01001234567', gov: 'القاهرة', address: '', notes: '' },
      { code: 'RZ-DEMO1', createdAt: new Date(Date.now() - 86400000).toISOString(), status: 'confirmed',
        items: [
          { id: 'sample-1', name: 'طقم ساتان كلاسيك', price: 850, qty: 1 },
          { id: 'sample-3', name: 'قميص نوم قطن', price: 650, qty: 2 }
        ],
        subtotal: 2150, delivery: 100, total: 2250,
        name: 'سارة محمد', phone: '01001234567', gov: 'القاهرة', address: '', notes: '' }
    ];
    const wrap = document.getElementById('t-list');
    wrap.innerHTML = '<h2 class="t-list-title">طلباتك</h2>' + demoOrders.map(orderCard).join('');
    wrap.hidden = false;
    return;
  }
  const preset = params.get('code');
  if (preset) {
    input.value = preset;
    lookup(preset);
  } else {
    renderLocalOrders();
  }
})();
