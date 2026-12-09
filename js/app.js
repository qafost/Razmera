/* ============================================
   RAZMERA — v3.1
   العرض والتفاعل فقط — البيانات جاية من js/data.js
   السلة والمفضلة محفوظتين محليًا (localStorage)
   لحد ما يتربط حساب المستخدم مع Firebase.
   ============================================ */
'use strict';

const DATA = window.RAZMERA_DATA;

/* ---------- الصور ----------
   الصورة بتظهر بس لو من مصدر مسموح: ملفات الموقع نفسه (assets/)،
   صور مضغوطة متخزنة (data:image)، أو تخزين Firebase بتاع المشروع.
   أي رابط تاني (موقع غريب، صورة من نتيجة بحث...) بيتستبدل بصورة رزميرا. */
const FALLBACK_IMG = 'assets/products/p1.png';
const IMG_OK = /^(assets\/|data:image\/|blob:|https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/razmera-eg[.\/]|https:\/\/[a-z0-9-]+\.firebasestorage\.app\/)/i;
function safeImg(u) {
  return (typeof u === 'string' && IMG_OK.test(u.trim())) ? u.trim() : FALLBACK_IMG;
}
document.addEventListener('error', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && !t.dataset.fb && !t.closest('.site-header, footer')) {
    t.dataset.fb = '1'; t.src = FALLBACK_IMG;
  }
}, true);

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
  (function heroCap() {
    const el = document.getElementById('hero-cap-text');
    const cap = (SITE.heroCaption || '').trim();
    if (!el || !cap) return;
    const v3 = getComputedStyle(document.documentElement).getPropertyValue('--v3').trim() === '1';
    if (!v3) { el.textContent = cap; return; }
    const w = cap.split(/\s+/);
    el.innerHTML = w.length > 2
      ? esc(w.slice(0, -1).join(' ')) + ' <em>' + esc(w[w.length - 1]) + '</em>'
      : esc(cap);
  })();
  set('hero-cap-go', String(SITE.heroCta || '').replace(/[\u2190\u2192]\s*$/, '').trim());
  set('sec-title-new', SITE.secNew);
  set('sec-title-cats', SITE.secCats);
  set('sec-title-best', SITE.secBest);
  DATA.getProducts('all').then(list => {
    const el = document.getElementById('hero-count');
    const n = (list || []).filter(p => p && p.price != null).length;
    if (el && n) el.textContent = String(n);
  }).catch(() => {});
  set('banner-title', SITE.bannerTitle);
  set('banner-text', SITE.bannerText);
  set('banner-cta', SITE.bannerCta);
  set('footer-tagline', SITE.footerTagline);
  (SITE.promises || []).forEach((t, i) => set('promise-' + (i + 1), t));

  /* صور الهيرو (متخزنة مضغوطة في Firestore media) */
  const setImg = async (key, id, show) => {
    const el = document.getElementById(id);
    if (!el) return;
    const drop = () => {
      const slide = el.closest('.hero-slide');
      if (!slide) return;
      slide.hidden = true;
      const i = Array.prototype.indexOf.call(document.querySelectorAll('.hero-slide'), slide);
      const dot = document.querySelectorAll('.hero-dots .hero-dot')[i];
      if (dot) dot.hidden = true;
    };
    const data = key ? await DATA.getMedia(key) : null;
    if (data && /^data:image\//i.test(data)) {
      el.src = data;
      if (show) el.hidden = false;
      /* بانر عريض (لوك-أب أو بروشور) مش صورة هيرو → يتشال، الهيرو صور منتجات بس */
      await new Promise(res => {
        if (el.complete && el.naturalWidth) return res();
        el.addEventListener('load', res, { once: true });
        el.addEventListener('error', res, { once: true });
      });
      if (el.naturalWidth && el.naturalHeight && el.naturalWidth / el.naturalHeight > 1.6) {
        drop();
        return;
      }
      return;
    }
    /* مفيش صورة في اللوحة → الشريحة دي تتشال بدل ما تفضل صورة احتياطية */
    drop();
  };
  await Promise.all([
    setImg(SITE.heroMain, 'hero-slide-1', true),
    setImg(SITE.heroTile1, 'hero-slide-2', false),
    setImg(SITE.heroTile2, 'hero-slide-3', false)
  ]);
  /* بلّغ السلايدر إن الشرائح النهائية اتحددت */
  window.dispatchEvent(new Event('rz:hero-ready'));
}

/* فلاتر الأقسام: بتتبني من الأقسام المتسجلة في لوحة التحكم */
async function renderChips() {
  const el = document.getElementById('chips');
  if (!el || !window.RZ_CHIPS) return;
  await window.RZ_CHIPS.render(el, {
    active: 'all',
    onPick: key => { location.href = 'shop.html' + (key && key !== 'all' ? '?cat=' + encodeURIComponent(key) : ''); }
  });
}

/* بلاطات الأقسام في الرئيسية */
async function renderCatTiles() {
  const wrap = document.getElementById('cat-duo');
  if (!wrap) return;
  const cats = await DATA.getCategories();
  /* لو القسم مش ليه صورة مرفوعة، بناخد صورة أول منتج ظاهر فيه من الكتالوج
     نفسه — صور المتجر الحقيقية، مفيش صور من بره. */
  let firstImg = {};
  try {
    const list = await DATA.getProducts('all');
    (list || []).forEach(p => {
      const c = p && p.category;
      if (!c || firstImg[c]) return;
      const im = (p.images && p.images[0]) || p.image;
      if (im) firstImg[c] = im;
    });
  } catch (e) { firstImg = {}; }
  /* قسم من غير ولا منتج ملهوش بلاطة في الرئيسية */
  const perCat = {};
  try {
    const all = await DATA.getProducts('all');
    (all || []).forEach(p => { const c = p && p.category; if (c) perCat[c] = (perCat[c] || 0) + 1; });
  } catch (e) { /* لو الكتالوج ما قراش، منخبيش حاجة */ }
  const shown = cats.filter(c => perCat[c.id] > 0);
  wrap.innerHTML = shown.map((c, i) => {
    const pic = c.image || firstImg[c.id];
    return `
    <button class="cat c${(i % 4) + 1} reveal${pic ? '' : ' cat--nophoto'}" data-open-store="${esc(c.id)}">
      ${pic ? `<img class="cimg" src="${esc(safeImg(pic))}" alt="" loading="lazy">` : ''}
      <span class="label"><b>${esc(c.name)}</b><span>${esc(c.subtitle || '')}</span></span>
    </button>`;
  }).join('');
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
function pSoldOut(p) {
  if (!p) return true;
  if (Array.isArray(p.variants) && p.variants.length) return p.variants.every(v => (Number(v.stock) || 0) <= 0);
  return Number(p.stock) === 0;
}

function productCard(p) {
  const sold = pSoldOut(p);
  const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
  const img = p.image
    ? `<img class="real" src="${esc(safeImg(p.image))}" alt="${esc(p.name)}" loading="lazy">`
    : '';
  /* الصورة التانية بتظهر على الهوفر وعلى اللمس — أول صورة بس هي اللي في الكارت */
  const second = (p.images && p.images[1]) ? p.images[1] : '';
  const altImg = second
    ? `<img class="alt" src="${esc(safeImg(second))}" alt="" aria-hidden="true" loading="lazy">`
    : '';
  const cat = p.category ? `<span class="tag">${esc(p.category)}</span>` : '';
  const on = wishlist.has(p.id) ? ' on' : '';
  return `
    <div class="pcard reveal${sold ? ' sold' : ''}" data-open-product="${p.id}">
      <div class="ph" style="background:${p.tone}">${img}${altImg}</div>
      ${cat}
      <button class="heart${on}" type="button" data-wish="${p.id}" aria-label="أضيفي ${esc(p.name)} للمفضلة">
        <svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-heart"/></svg></button>
      <div class="pscrim"></div>
      <div class="info">
        <b>${esc(p.name)}</b>
        ${sold ? '<span class="price out">نفد المخزون</span>'
               : `<span class="price">${formatPrice(p.price)}${oldPrice}</span>
        <button class="addbtn" type="button" data-add="${p.id}" aria-label="أضيفي ${esc(p.name)} للسلة">إضافة للسلة</button>`}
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
  let products = await DATA.getBestsellers();
  const head = wrap.closest('.section');
  const title = document.getElementById('sec-title-best');
  /* مفيش منتجات معلّمة "الأكثر مبيعًا" → السكشن يعرض الكتالوج كله بدل ما يفضل فاضي */
  if (!products.length) {
    products = await DATA.getProducts('all');
    if (title) title.textContent = 'كل المنتجات';
  }
  if (!products.length) { if (head) head.hidden = true; return; }
  wrap.innerHTML = products.map(productCard).join('');
  observeReveals(wrap);
}

/* ---------- المتجر ---------- */
/* ---------- المفضلة ---------- */
function toggleWish(id, btn) {
  if (wishlist.has(id)) {
    wishlist.delete(id);
    toast('اتشالت من المفضلة');
  } else {
    wishlist.add(id); /* القلب بيزهر، فمفيش توست مكرر */
  }
  saveWishlist();
  document.querySelectorAll(`[data-wish="${id}"]`).forEach(b =>
    b.classList.toggle('on', wishlist.has(id)));
  updateWishCount();
}

function updateWishCount() {
  const el = document.querySelector('[data-wish-count]');
  if (el) el.textContent = wishlist.size ? wishlist.size.toLocaleString('en-US') + ' قطعة' : '';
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
    el.textContent = n.toLocaleString('en-US');
    el.hidden = n === 0;
  });
}

function addToCart(id, variant, btn, qty) {
  const k = ck(id, variant);
  cart.set(k, (cart.get(k) || 0) + (qty || 1));
  saveCart();
  updateCartBadge();
  if (btn) {
    btn.classList.add('added');
    setTimeout(() => btn.classList.remove('added'), 900);
  }
  if (!btn) toast('اتضافت للسلة ✓'); /* الزرار نفسه بيقولها، فمفيش توست مكرر */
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
  for (const [key, qty] of cart) {
    const parsed = ckParse(key);
    const p = await DATA.getProductById(parsed.id);
    if (!p) continue;
    total += p.price * qty;
    const vLab = parsed.v ? vLabelOf(p, parsed.v) : '';
    html += `
      <div class="cart-item">
        <img src="${esc(safeImg(p.image))}" alt="${esc(p.name)}">
        <div class="ci-info">
          <b>${esc(p.name)}</b>
          ${vLab ? `<span class="ci-var">${esc(vLab)}</span>` : ''}
          <span class="price">${formatPrice(p.price)}</span>
        </div>
        <div class="ci-controls">
          <div class="ci-qty">
            <button data-qty-plus="${esc(key)}" aria-label="زيادة">+</button>
            <b>${qty.toLocaleString('en-US')}</b>
            <button data-qty-minus="${esc(key)}" aria-label="تقليل">−</button>
          </div>
          <button class="ci-remove" data-remove="${esc(key)}">إزالة</button>
        </div>
      </div>`;
  }
  body.innerHTML = html;
  document.getElementById('cart-total').textContent = formatPrice(total);
  foot.hidden = false;
}

/* ---------- تفاصيل منتج ---------- */
/* المقاس/اللون اختياري: المنتج من غير variants بيمشي عادي من غير أي اختيار */
function ck(id, v) { return v ? id + '::' + v : id; }
function ckParse(k) { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; }
/* نفد المخزون: بنحكم على رقم المخزون بس لو موجود فعلًا. منتج من غير رقم مخزون بيفضل معروض للبيع */
/* ---------- مشاركة على واتساب ----------
   لو الـ Worker متحدّث (/health بيرجع share) بنبعت لينك بمعاينة غنية
   (صورة + اسم + سعر). لو لأ بنبعت لينك المتجر العادي — يشتغل في الحالتين. */
/* لينكات واردة: ?p=ID يفتح المنتج، ?cart=id:qty,.. يملا السلة */
/* ---------- صفحات المعلومات ---------- */

/* ---------- فتح وقفل الشاشات ---------- */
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
/* ---------- البحث ---------- */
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
    if (add) {
      e.stopPropagation();
      const pid = add.dataset.add;
      DATA.getProductById(pid).then(p => {
        if (!p) return;
        if (Array.isArray(p.variants) && p.variants.length) { location.href = 'product.html?id=' + encodeURIComponent(pid); return; }
        if (p.stock === 0) return toast('المنتج ده خلص من المخزون');
        addToCart(pid, '', add);
      });
      return;
    }

    const wish = t.closest('[data-wish]');
    if (wish) { e.stopPropagation(); toggleWish(wish.dataset.wish, wish); return; }

    const card = t.closest('[data-open-product]');
    if (card) { location.href = 'product.html?id=' + encodeURIComponent(card.dataset.openProduct); return; }

    const openStore = t.closest('[data-open-store]');
    if (openStore) {
      const key = openStore.dataset.openStore;
      const cats = ['lingerie', 'homeware'];
      location.href = 'shop.html' + (key && key !== 'all' && cats.indexOf(key) > -1 ? '?cat=' + encodeURIComponent(key) : '');
      return;
    }

    const info = t.closest('[data-open-info]');
    if (info) {
      const to = { story: 'story.html', contact: 'contact.html', privacy: 'privacy.html', orders: 'track.html', terms: 'terms.html' };
      location.href = to[info.dataset.openInfo] || 'index.html';
      return;
    }

    if (t.closest('[data-open-cart]')) { openDrawer(); return; }
    if (t.closest('[data-close-drawer]') || t.id === 'scrim') { closeDrawer(); return; }

    if (t.closest('[data-open-search]')) { location.href = 'search.html'; return; }

    if (t.closest('[data-home]')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }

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

    if (t.id === 'checkout-btn') {
      if (cart.size === 0) { toast('السلة فاضية'); return; }
      location.href = 'checkout.html';
      return;
    }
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
  if (el) el.textContent = String(new Date().getFullYear());
}

/* وضع المعاينة: ?static-nav يخلي شريط التنقل في مكانه
   ويظهر كل العناصر فورًا من غير أنيميشن (للسكرين شوت والاختبار)
   و?shot=store|wishlist|cart|product|search|account|story يفتح الشاشة */
async function init() {
  bindGlobal();
  setYear();
  updateCartBadge();
  updateWishCount();
  await applySite();
  await renderChips();
  renderCatTiles();
  await Promise.all([renderRail('new'), renderGrid()]);
  initReveal();
}

init();


/* الشريط السفلي: يختفي مع النزول، يرجع مع الطلوع، ويفضل مخفي وهو فوق الفوتر */
(function () {
  var bar = document.querySelector('.bottomnav');
  if (!bar) return;
  var footer = document.querySelector('.site-footer');
  var lastY = window.scrollY || window.pageYOffset || 0;
  var hidden = false;
  var ticking = false;

  function footerOnScreen() {
    if (!footer) return false;
    var r = footer.getBoundingClientRect();
    return r.top < (window.innerHeight || 0) - 40;
  }
  function setHidden(h) {
    if (h === hidden) return;
    hidden = h;
    bar.classList.toggle('is-hidden', h);
  }
  function run() {
    var y = window.scrollY || window.pageYOffset || 0;
    var dy = y - lastY;
    lastY = y;
    if (footerOnScreen()) { setHidden(true); return; }
    if (Math.abs(dy) < 6) return;
    if (dy > 0) { if (y > 90) setHidden(true); }
    else setHidden(false);
  }
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { run(); ticking = false; });
  }, { passive: true });
})();
