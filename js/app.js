/* ============================================
   RAZMERA — v3.1
   العرض والتفاعل فقط — البيانات جاية من js/data.js
   السلة والمفضلة محفوظتين محليًا (localStorage)
   لحد ما يتربط حساب المستخدم مع Firebase.
   ============================================ */
'use strict';

const DATA = window.RAZMERA_DATA;

/* ---------- أدوات ---------- */
function formatPrice(n) {
  return n.toLocaleString('en-EG') + ' ج.م';
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
  }, 1800);
}

/* ---------- محتوى الموقع الديناميكي ---------- */
let SITE = null;
async function applySite() {
  SITE = await DATA.getSiteSettings();
  if (window.RAZMERA_THEMES) window.RAZMERA_THEMES.apply(new URLSearchParams(location.search).get('theme') || SITE.theme);
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el && val) el.textContent = val;
  };
  const an = SITE.announce || [];
  set('an-1', an[0]); set('an-2', an[1]); set('an-3', an[2]);
  set('hero-cap-text', SITE.heroCaption);
  set('hero-cap-go', SITE.heroCta);
  set('sec-title-new', SITE.secNew);
  set('sec-title-cats', SITE.secCats);
  set('sec-title-best', SITE.secBest);
  set('banner-title', SITE.bannerTitle);
  set('banner-text', SITE.bannerText);
  set('banner-cta', SITE.bannerCta);
  set('footer-tagline', SITE.footerTagline);
  (SITE.promises || []).forEach((t, i) => set('promise-' + (i + 1), t));

  /* صور الهيرو (متخزنة مضغوطة في Firestore media) */
  const setImg = async (key, id, show) => {
    if (!key) return;
    const data = await DATA.getMedia(key);
    const el = document.getElementById(id);
    if (data && el) {
      el.src = data;
      if (show) el.hidden = false;
    }
  };
  await Promise.all([
    setImg('hero-slide-1', 'hero-slide-1', true),
    setImg('hero-slide-2', 'hero-slide-2', false),
    setImg('hero-slide-3', 'hero-slide-3', false)
  ]);
}

/* فلاتر الأقسام: بتتبني من الأقسام المتسجلة في لوحة التحكم */
async function renderChips() {
  const cats = await DATA.getCategories();
  const all = [
    ['all', 'الكل'],
    ...cats.map(c => [c.id, c.name]),
    ['new', 'وصل حديثًا'],
    ['bestseller', 'الأكثر مبيعًا'],
    ['sale', 'العروض']
  ];
  const html = all.map(([f, l], i) =>
    `<button class="chip${i === 0 ? ' active' : ''}" data-filter="${esc(f)}">${esc(l)}</button>`).join('');
  const home = document.getElementById('chips');
  const store = document.getElementById('store-chips');
  if (home) home.innerHTML = html;
  if (store) store.innerHTML = html;
}

/* بلاطات الأقسام في الرئيسية */
async function renderCatTiles() {
  const wrap = document.getElementById('cat-duo');
  if (!wrap) return;
  const cats = await DATA.getCategories();
  wrap.innerHTML = cats.map((c, i) => `
    <button class="cat c${(i % 4) + 1} reveal" data-open-store="${esc(c.id)}">
      ${c.image ? `<img class="cimg" src="${esc(c.image)}" alt="" loading="lazy">` : ''}
      <span class="label"><b>${esc(c.name)}</b><span>${esc(c.subtitle || '')}</span></span>
    </button>`).join('');
}

/* ---------- الحالة المحلية ---------- */
const store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
};

const wishlist = new Set(store.read('rz_wishlist', []));
const cart = new Map(store.read('rz_cart', [])); // id -> qty

function saveWishlist() { store.write('rz_wishlist', [...wishlist]); if (window.RZ_activityChanged) window.RZ_activityChanged(); }
function saveCart() { store.write('rz_cart', [...cart]); if (window.RZ_activityChanged) window.RZ_activityChanged(); }

/* ---------- بطاقة منتج ---------- */
function productCard(p) {
  const badge = p.discount
    ? `<span class="badge sale">${p.discount}</span>`
    : (p.isNew ? '<span class="badge">جديد</span>' : '');
  const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
  const img = p.image
    ? `<img class="real" src="${p.image}" alt="${p.name}" loading="lazy">`
    : '';
  const wished = wishlist.has(p.id) ? ' on' : '';
  return `
    <div class="pcard reveal" data-open-product="${p.id}">
      ${badge}
      <button class="heart${wished}" data-wish="${p.id}" aria-label="أضيفي ${p.name} للمفضلة">
        <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/></svg>
      </button>
      <div class="ph" style="background:${p.tone}">${img}</div>
      <div class="info">
        <b>${p.name}</b>
        <div class="row">
          <span class="price">${formatPrice(p.price)}${oldPrice}</span>
          <button class="qadd" data-add="${p.id}" aria-label="أضيفي ${p.name} للسلة">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>
      </div>
    </div>`;
}

/* ---------- أقسام الرئيسية ---------- */
async function renderRail(filter = 'new') {
  const wrap = document.getElementById('rail');
  if (!wrap) return;
  const products = filter === 'new'
    ? await DATA.getNewArrivals()
    : await DATA.getProducts(filter);
  wrap.innerHTML = products.map(productCard).join('');
  observeReveals(wrap);
}

async function renderGrid() {
  const wrap = document.getElementById('grid');
  if (!wrap) return;
  const products = await DATA.getBestsellers();
  wrap.innerHTML = products.map(productCard).join('');
  observeReveals(wrap);
}

/* ---------- المتجر ---------- */
async function renderStore(filter) {
  const grid = document.getElementById('store-grid');
  const empty = document.getElementById('store-empty');
  const chips = document.getElementById('store-chips');
  chips.querySelectorAll('.chip').forEach(c =>
    c.classList.toggle('active', c.dataset.filter === filter));
  const products = await DATA.getProducts(filter);
  grid.innerHTML = products.map(productCard).join('');
  empty.hidden = products.length > 0;
  observeReveals(grid);
}

/* ---------- المفضلة ---------- */
async function renderWishlist() {
  const grid = document.getElementById('wishlist-grid');
  const empty = document.getElementById('wishlist-empty');
  const items = [];
  for (const id of wishlist) {
    const p = await DATA.getProductById(id);
    if (p) items.push(p);
  }
  grid.innerHTML = items.map(productCard).join('');
  empty.hidden = items.length > 0;
  observeReveals(grid);
}

function toggleWish(id, btn) {
  if (wishlist.has(id)) {
    wishlist.delete(id);
    toast('اتشالت من المفضلة');
  } else {
    wishlist.add(id);
    toast('اتضافت للمفضلة ♥');
  }
  saveWishlist();
  document.querySelectorAll(`[data-wish="${id}"]`).forEach(b =>
    b.classList.toggle('on', wishlist.has(id)));
  updateWishCount();
  if (document.getElementById('view-wishlist').classList.contains('open')) renderWishlist();
}

function updateWishCount() {
  const el = document.querySelector('[data-wish-count]');
  if (el) el.textContent = wishlist.size ? wishlist.size.toLocaleString('ar-EG') + ' قطعة' : '';
}

/* ---------- السلة ---------- */
function cartCount() {
  let n = 0;
  for (const q of cart.values()) n += q;
  return n;
}

function updateCartBadge() {
  const n = cartCount();
  document.querySelectorAll('[data-cart-count]').forEach(el => {
    el.textContent = n.toLocaleString('ar-EG');
    el.hidden = n === 0;
  });
}

function addToCart(id, btn) {
  cart.set(id, (cart.get(id) || 0) + 1);
  saveCart();
  updateCartBadge();
  if (btn) {
    btn.classList.add('added');
    setTimeout(() => btn.classList.remove('added'), 900);
  }
  toast('اتضافت للسلة ✓');
  renderCart();
}

async function renderCart() {
  const body = document.getElementById('cart-body');
  const foot = document.getElementById('cart-foot');
  const empty = document.getElementById('cart-empty');
  if (cart.size === 0) {
    body.innerHTML = '';
    foot.hidden = true;
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';
  let total = 0;
  let html = '';
  for (const [id, qty] of cart) {
    const p = await DATA.getProductById(id);
    if (!p) continue;
    total += p.price * qty;
    html += `
      <div class="cart-item">
        <img src="${p.image}" alt="${p.name}">
        <div class="ci-info">
          <b>${p.name}</b>
          <span class="price">${formatPrice(p.price)}</span>
        </div>
        <div class="ci-controls">
          <div class="ci-qty">
            <button data-qty-plus="${id}" aria-label="زيادة">+</button>
            <b>${qty.toLocaleString('ar-EG')}</b>
            <button data-qty-minus="${id}" aria-label="تقليل">−</button>
          </div>
          <button class="ci-remove" data-remove="${id}">إزالة</button>
        </div>
      </div>`;
  }
  body.innerHTML = html;
  document.getElementById('cart-total').textContent = formatPrice(total);
  foot.hidden = false;
}

/* ---------- تفاصيل منتج ---------- */
let pdQty = 1;
async function renderProduct(id) {
  const p = await DATA.getProductById(id);
  if (!p) return;
  const catName = await DATA.categoryName(p.category);
  pdQty = 1;
  document.getElementById('pd-title').textContent = p.name;
  const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
  const wished = wishlist.has(p.id) ? ' on' : '';
  document.getElementById('pd-body').innerHTML = `
    <div class="pd-image">
      <img src="${p.image}" alt="${p.name}">
      <button class="heart${wished}" data-wish="${p.id}" aria-label="أضيفي للمفضلة">
        <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/></svg>
      </button>
    </div>
    <h3 class="pd-name">${p.name}</h3>
    <p class="pd-cat">${esc(catName)}</p>
    <p class="pd-price">${formatPrice(p.price)}${oldPrice}</p>
    <div class="pd-actions">
      <div class="qty">
        <button data-pd-minus aria-label="تقليل">−</button>
        <b id="pd-qty">١</b>
        <button data-pd-plus aria-label="زيادة">+</button>
      </div>
      <button class="cta" data-pd-add="${p.id}">أضيفي للسلة</button>
    </div>`;
}

/* ---------- صفحات المعلومات ---------- */
const INFO_PAGES = {
  story: {
    title: 'قصتنا',
    html: `
      <div class="info-page">
        <img class="sp" src="assets/sprig.png" alt="">
        <h3>رازميرا</h3>
        <p>بدأنا بفكرة بسيطة: القطع اللي بتلاصق يومك — في البيت وتحت الهدوم — تستاهل نفس العناية اللي بتاخدها القطع اللي برا.</p>
        <h3>الخامات</h3>
        <p>بنختار الساتان والقطن والكتان بإيدنا، ونراجع كل دفعة قبل ما تدخل التصنيع.</p>
        <h3>التفاصيل</h3>
        <p>من أول غرزة لآخر تغليف، كل قطعة بتعدي على عيون بتحب الشغل المتقن. والتغليف عندنا سري دايمًا، عشان خصوصيتك جزء من المنتج.</p>
      </div>`
  },
  privacy: {
    title: 'سياسة الخصوصية',
    html: `
      <div class="info-page">
        <h3>بياناتك</h3>
        <p>بنجمع رقم موبايلك لتسجيل الدخول، وبيانات طلبك لتوصيله — وبس. المفضلة والسلة محفوظين على جهازك.</p>
        <h3>التغليف السري</h3>
        <p>أي طلب بيتغلف من غير أي ذكر للمحتوى على الطرد من برا.</p>
        <p><a href="privacy.html" style="color:var(--gold-deep);text-decoration:underline;">اقري سياسة الخصوصية الكاملة ←</a></p>
      </div>`
  },
  contact: {
    title: 'تواصلي معنا',
    html: `
      <div class="info-page">
        <h3>خدمة العملاء</h3>
        <p>لأي استفسار كلمينا واتساب على <a id="contact-wa" href="https://wa.me/201550218946" target="_blank" rel="noopener" dir="ltr" style="color:var(--gold-deep);text-decoration:underline;">+20 15 50218946</a></p>
        <h3>مواعيد العمل</h3>
        <p>من السبت للخميس، من ١٠ صباحًا لـ ١٠ مساءً.</p>
      </div>`
  },
  orders: {
    title: 'طلباتي',
    html: `
      <div class="info-page">
        <h3>طلباتي</h3>
        <p>طلباتك بتتحفظ على جهازك تلقائيًا وبتظهر حالتها خطوة بخطوة، من التأكيد للتسليم — وبيتمسح كودها لما توصلك. لو طلبتي من جهاز تاني، تقدري تتبعيه برقم الطلب.</p>
        <p><a href="track.html" style="color:var(--gold-deep);text-decoration:underline;">افتحي طلباتي ←</a></p>
      </div>`
  }
};

function openInfo(key) {
  const page = INFO_PAGES[key];
  if (!page) return;
  document.getElementById('info-title').textContent = page.title;
  document.getElementById('info-body').innerHTML = page.html;
  const waLinkEl = document.getElementById('contact-wa');
  if (waLinkEl && SITE && SITE.whatsapp) {
    waLinkEl.href = 'https://wa.me/' + SITE.whatsapp;
    waLinkEl.textContent = '+' + SITE.whatsapp;
  }
  openView('view-info');
}

/* ---------- فتح وقفل الشاشات ---------- */
function openView(id) {
  const v = document.getElementById(id);
  v.classList.add('open');
  v.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  syncNav(id);
}
function closeViews() {
  document.querySelectorAll('.view.open').forEach(v => {
    v.classList.remove('open');
    v.setAttribute('aria-hidden', 'true');
  });
  closeDrawer();
  document.body.style.overflow = '';
  syncNav('home');
}
function openDrawer() {
  renderCart();
  const d = document.getElementById('drawer-cart');
  const s = document.getElementById('scrim');
  s.hidden = false;
  requestAnimationFrame(() => s.classList.add('show'));
  d.classList.add('open');
  d.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}
function closeDrawer() {
  const d = document.getElementById('drawer-cart');
  const s = document.getElementById('scrim');
  d.classList.remove('open');
  d.setAttribute('aria-hidden', 'true');
  s.classList.remove('show');
  setTimeout(() => { s.hidden = true; }, 300);
  if (!document.querySelector('.view.open')) document.body.style.overflow = '';
}

/* ---------- شريط التنقل ---------- */
function syncNav(state) {
  const map = {
    'home': 'home',
    'view-store': 'store',
    'view-wishlist': 'wishlist',
    'view-account': 'account'
  };
  const active = map[state] || 'home';
  document.querySelectorAll('.bottomnav .item').forEach(i => {
    i.classList.toggle('active', i.dataset.nav === active);
  });
}

function handleNav(key) {
  switch (key) {
    case 'home':
      closeViews();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'store':
      renderStore('all');
      openView('view-store');
      break;
    case 'wishlist':
      renderWishlist();
      openView('view-wishlist');
      break;
    case 'cart':
      openDrawer();
      break;
    case 'account':
      openView('view-account');
      break;
  }
}

/* ---------- البحث ---------- */
async function runSearch(q) {
  const grid = document.getElementById('search-grid');
  const empty = document.getElementById('search-empty');
  const none = document.getElementById('search-none');
  if (!q.trim()) {
    grid.innerHTML = '';
    empty.style.display = 'flex';
    none.hidden = true;
    return;
  }
  const results = await DATA.searchProducts(q);
  grid.innerHTML = results.map(productCard).join('');
  empty.style.display = 'none';
  none.hidden = results.length > 0;
  observeReveals(grid);
}

/* ---------- الفلاتر ---------- */
function bindChips(containerId, onPick) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    el.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    onPick(chip.dataset.filter);
  });
}

/* ---------- الأحداث العامة ---------- */
function bindGlobal() {
  document.addEventListener('click', e => {
    const t = e.target;

    const add = t.closest('[data-add]');
    if (add) { e.stopPropagation(); addToCart(add.dataset.add, add); return; }

    const wish = t.closest('[data-wish]');
    if (wish) { e.stopPropagation(); toggleWish(wish.dataset.wish, wish); return; }

    const card = t.closest('[data-open-product]');
    if (card) { renderProduct(card.dataset.openProduct).then(() => openView('view-product')); return; }

    const nav = t.closest('[data-nav]');
    if (nav) { handleNav(nav.dataset.nav); return; }

    const navInner = t.closest('[data-nav-inner]');
    if (navInner) { closeViews(); handleNav(navInner.dataset.navInner); return; }

    const openStore = t.closest('[data-open-store]');
    if (openStore) {
      closeViews();
      renderStore(openStore.dataset.openStore).then(() => openView('view-store'));
      return;
    }

    const info = t.closest('[data-open-info]');
    if (info) { openInfo(info.dataset.openInfo); return; }

    if (t.closest('[data-open-cart]')) { openDrawer(); return; }
    if (t.closest('[data-close-drawer]') || t.id === 'scrim') { closeDrawer(); return; }

    if (t.closest('[data-open-search]')) {
      openView('view-search');
      setTimeout(() => document.getElementById('search-input').focus(), 350);
      return;
    }

    if (t.closest('[data-close-view]')) { closeViews(); return; }

    if (t.closest('[data-home]')) { e.preventDefault(); closeViews(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }

    const qp = t.closest('[data-qty-plus]');
    if (qp) { const id = qp.dataset.qtyPlus; cart.set(id, cart.get(id) + 1); saveCart(); updateCartBadge(); renderCart(); return; }
    const qm = t.closest('[data-qty-minus]');
    if (qm) {
      const id = qm.dataset.qtyMinus;
      const q = cart.get(id) - 1;
      if (q <= 0) cart.delete(id); else cart.set(id, q);
      saveCart(); updateCartBadge(); renderCart(); return;
    }
    const rm = t.closest('[data-remove]');
    if (rm) { cart.delete(rm.dataset.remove); saveCart(); updateCartBadge(); renderCart(); toast('اتشالت من السلة'); return; }

    if (t.closest('[data-pd-plus]')) {
      pdQty++;
      document.getElementById('pd-qty').textContent = pdQty.toLocaleString('ar-EG');
      return;
    }
    if (t.closest('[data-pd-minus]')) {
      pdQty = Math.max(1, pdQty - 1);
      document.getElementById('pd-qty').textContent = pdQty.toLocaleString('ar-EG');
      return;
    }
    const pdAdd = t.closest('[data-pd-add]');
    if (pdAdd) {
      const id = pdAdd.dataset.pdAdd;
      cart.set(id, (cart.get(id) || 0) + pdQty);
      saveCart(); updateCartBadge();
      toast('اتضافت للسلة ✓');
      renderCart();
      return;
    }

    if (t.id === 'checkout-btn') {
      if (cart.size === 0) { toast('السلة فاضية'); return; }
      location.href = 'checkout.html';
      return;
    }
  });

  /* البحث */
  const input = document.getElementById('search-input');
  let debounce = null;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => runSearch(input.value), 180);
  });

  /* زرار رجوع المتصفح يقفل الشاشات */
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeViews();
  });
}

/* ---------- الظهور التدريجي ---------- */
let revealIO = null;
function observeReveals(scope) {
  const els = (scope || document).querySelectorAll('.reveal:not(.in)');
  if (!revealIO) { els.forEach(el => el.classList.add('in')); return; }
  els.forEach(el => revealIO.observe(el));
}
function initReveal() {
  if ('IntersectionObserver' in window) {
    revealIO = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          revealIO.unobserve(en.target);
        }
      }
    }, { threshold: 0.12 });
  }
  observeReveals(document);
}

/* ---------- متفرقات ---------- */
function setYear() {
  const el = document.getElementById('year');
  if (el) el.textContent = new Date().getFullYear().toLocaleString('ar-EG', { useGrouping: false });
}

/* وضع المعاينة: ?static-nav يخلي شريط التنقل في مكانه
   ويظهر كل العناصر فورًا من غير أنيميشن (للسكرين شوت والاختبار)
   و?shot=store|wishlist|cart|product|search|account|story يفتح الشاشة */
function previewMode() {
  const params = new URLSearchParams(location.search);
  if (params.has('static-nav')) {
    document.body.classList.add('static-nav');
    const st = document.createElement('style');
    st.textContent = '.reveal{transition:none!important;opacity:1!important;transform:none!important} .view,.drawer{transition:none!important}';
    document.head.appendChild(st);
  }
  const shot = params.get('shot');
  if (!shot) return;
  if (shot === 'store') { renderStore('all').then(() => openView('view-store')); }
  if (shot === 'store-lingerie') { renderStore('lingerie').then(() => openView('view-store')); }
  if (shot === 'wishlist') { renderWishlist().then(() => openView('view-wishlist')); }
  if (shot === 'cart') { openDrawer(); }
  if (shot === 'cart-full') { cart.set('sample-1', 1); cart.set('sample-2', 2); updateCartBadge(); openDrawer(); }
  if (shot === 'wishlist-full') { wishlist.add('sample-1'); wishlist.add('sample-4'); renderWishlist().then(() => openView('view-wishlist')); }
  if (shot === 'product') { renderProduct('sample-2').then(() => openView('view-product')); }
  if (shot === 'search') { openView('view-search'); runSearch('ساتان'); }
  if (shot === 'account') { openView('view-account'); }
  if (shot === 'story') { openInfo('story'); }
  if (shot === 'auth') { openView('view-auth'); }
  if (shot === 'wa-wait') {
    document.getElementById('wa-code').textContent = 'K7M2P9XQ';
    openView('view-wa-wait');
  }
  if (shot === 'phone') { openView('view-phone'); }
  if (shot === 'welcome') { document.getElementById('welcome-id').textContent = '+20 11 234 5678'; openView('view-welcome'); }
  if (shot === 'profile') {
    setTimeout(() => {
      document.getElementById('account-guest').hidden = true;
      document.getElementById('account-signed').hidden = false;
      document.getElementById('profile-name').textContent = 'عميلة رازميرا';
      document.getElementById('account-id').textContent = '+20 11 234 5678';
      document.getElementById('profile-method').textContent = 'مسجلة بالإيميل';
      openView('view-account');
    }, 1500);
  }
}

async function init() {
  bindGlobal();
  setYear();
  updateCartBadge();
  updateWishCount();
  await applySite();
  await renderChips();
  bindChips('chips', renderRail);
  bindChips('store-chips', renderStore);
  renderCatTiles();
  await Promise.all([renderRail('new'), renderGrid()]);
  initReveal();
  previewMode();
}

init();
