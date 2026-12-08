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
  return `
    <div class="pcard reveal${sold ? ' sold' : ''}" data-open-product="${p.id}">
      <div class="ph" style="background:${p.tone}">${img}${altImg}</div>
      <div class="info">
        <b>${esc(p.name)}</b>
        <div class="row">
          ${sold ? '<span class="price out">نفد المخزون</span>'
                 : `<span class="price">${formatPrice(p.price)}${oldPrice}</span>
          <button class="qadd" data-add="${p.id}" aria-label="أضيفي ${esc(p.name)} للسلة">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
          </button>`}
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
let pdQty = 1;
let pdVar = '';
/* المقاس/اللون اختياري: المنتج من غير variants بيمشي عادي من غير أي اختيار */
function ck(id, v) { return v ? id + '::' + v : id; }
function ckParse(k) { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; }
function pVars(p) { return Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : []; }
function vKeyOf(v) { return String(v.key != null ? v.key : v.label); }
function vStock(v) { return Number(v.stock) || 0; }
/* نفد المخزون: بنحكم على رقم المخزون بس لو موجود فعلًا. منتج من غير رقم مخزون بيفضل معروض للبيع */
function pSoldOut(p) {
  if (!p) return false;
  const vs = pVars(p);
  if (vs.length) return vs.every(v => vStock(v) <= 0);
  return typeof p.stock === 'number' && p.stock <= 0;
}
function vLabelOf(p, key) { const v = pVars(p).find(x => vKeyOf(x) === String(key)); return v ? String(v.label || v.key) : ''; }
function pdTotal() {
  const t = document.getElementById('pd-total');
  if (t) t.textContent = formatPrice(Number(t.dataset.unit) * pdQty);
}
async function renderProduct(id) {
  const p = await DATA.getProductById(id);
  if (!p) return;
  const catName = await DATA.categoryName(p.category);
  pdQty = 1;
  const sold = pSoldOut(p);
  const vs = pVars(p);
  pdVar = vs.length === 1 ? vKeyOf(vs[0]) : '';
  const varsHtml = vs.length
    ? `<div class="pd-vars" role="group" aria-label="المقاس / اللون"><b>اختاري ${vs.length > 1 ? 'المقاس / اللون' : 'المقاس'}</b><div class="pd-vchips">` +
      vs.map(v => {
        const k = vKeyOf(v), st = vStock(v);
        return `<button type="button" class="vchip${st <= 0 ? ' off' : ''}${pdVar === k ? ' on' : ''}" data-var="${esc(k)}"${st <= 0 ? ' disabled' : ''}>${esc(v.label || k)}</button>`;
      }).join('') + '</div></div>'
    : '';
  document.getElementById('pd-title').textContent = p.name;
  const oldPrice = p.oldPrice ? `<s>${p.oldPrice.toLocaleString('en-EG')}</s>` : '';
  const facts = [1, 2, 3]
    .map(i => (document.getElementById('promise-' + i) || {}).textContent)
    .filter(Boolean)
    .map(t => `<span>${esc(t)}</span>`).join('');
  const tags = [
    p.isNew ? '<span class="tag">جديد</span>' : '',
    p.bestseller ? '<span class="tag">الأكثر مبيعًا</span>' : '',
    p.offerPct ? `<span class="tag sale">خصم ${p.offerPct}%</span>` : (p.discount ? `<span class="tag sale">${esc(p.discount)}</span>` : '')
  ].join('');
  document.getElementById('pd-body').innerHTML = `
    <div class="pd-wrap">
      <div class="pd-image">
        <img src="${esc(safeImg(p.image))}" alt="${esc(p.name)}">
        <button class="fab fab-back" data-close-view aria-label="رجوع">
          <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        </button>
        <div class="fab-group">
          <button class="fab" data-share-product="${p.id}" aria-label="ابعتي المنتج على واتساب">${WA_ICON}</button>
          <button class="fab heart${wished}" data-wish="${p.id}" aria-label="أضيفي للمفضلة">
            <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.4-9 9-9 9z"/></svg>
          </button>
        </div>
      </div>
      <div class="pd-info">
        <div class="pd-tags"><span class="pd-cat">${esc(catName)}</span>${tags}</div>
        <h3 class="pd-name">${esc(p.name)}</h3>
        <p class="pd-price">${formatPrice(p.price)}${oldPrice}</p>
        ${varsHtml}
        ${sold ? '<p class="pd-out">المنتج ده خلص من المخزون دلوقتي</p>' : ''}
        ${facts ? `<div class="pd-facts">${facts}</div>` : ''}
      </div>
      <div class="pd-bar">
        <div class="pd-total"><b id="pd-total" data-unit="${p.price}">${formatPrice(p.price)}</b></div>
        <div class="qty">
          <button data-pd-plus aria-label="زيادة">+</button>
          <b id="pd-qty" aria-live="polite">١</b>
          <button data-pd-minus aria-label="تقليل" disabled>−</button>
        </div>
        <button class="cta" data-pd-add="${p.id}"${sold || (vs.length && !pdVar) ? ' disabled aria-disabled="true"' : ''}>${sold ? 'نفد المخزون' : 'أضيفي للسلة'}
          ${sold ? '' : '<svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>'}
        </button>
      </div>
    </div>`;
}

/* ---------- مشاركة على واتساب ----------
   لو الـ Worker متحدّث (/health بيرجع share) بنبعت لينك بمعاينة غنية
   (صورة + اسم + سعر). لو لأ بنبعت لينك المتجر العادي — يشتغل في الحالتين. */
const WA_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.1.1.6-.1 1.3z"/></svg>';
let _shareBase = null;
async function shareBase() {
  if (_shareBase !== null) return _shareBase;
  _shareBase = '';
  try {
    const u = (window.RAZMERA_WHATSAPP || {}).functionsUrl;
    if (u) {
      const c = new AbortController(); setTimeout(() => c.abort(), 4000);
      const r = await fetch(u + '/health', { signal: c.signal });
      const j = await r.json();
      if (j && j.share) _shareBase = u;
    }
  } catch (e) { /* الـ Worker مش متحدّث — بنكمل بلينك المتجر */ }
  return _shareBase;
}
const STORE_URL = location.origin + location.pathname.replace(/index\.html$/, '');
async function shareOnWhatsApp(kind, id) {
  const base = await shareBase();
  let text, link;
  if (kind === 'product') {
    const p = await DATA.getProductById(id);
    if (!p) return;
    link = base ? base + '/p/' + encodeURIComponent(id) : STORE_URL + '?p=' + encodeURIComponent(id);
    text = p.name + ' — ' + formatPrice(p.price) + '\n' + link;
  } else {
    const q = [...cart].map(([i, n]) => i + ':' + n).join(',');
    if (!q) return;
    link = base ? base + '/c?i=' + encodeURIComponent(q) : STORE_URL + '?cart=' + encodeURIComponent(q);
    text = 'سلتي من RAZMERA\n' + link;
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
/* لينكات واردة: ?p=ID يفتح المنتج، ?cart=id:qty,.. يملا السلة */
async function openSharedLinks() {
  const q = new URLSearchParams(location.search);
  const pid = q.get('p');
  const c = q.get('cart');
  if (c) {
    let added = 0;
    for (const part of c.split(',').slice(0, 30)) {
      const [id, n] = part.split(':');
      if (!id || cart.has(id)) continue;
      const p = await DATA.getProductById(id);
      if (!p) continue;
      cart.set(id, Math.max(1, Math.min(99, parseInt(n, 10) || 1)));
      added++;
    }
    if (added) { saveCart(); updateCartBadge(); openDrawer(); }
  } else if (pid) {
    const p = await DATA.getProductById(pid);
    if (p) { await renderProduct(pid); openView('view-product'); }
  }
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
    if (add) {
      e.stopPropagation();
      const pid = add.dataset.add;
      DATA.getProductById(pid).then(p => { if (p && pSoldOut(p)) return toast('المنتج ده خلص من المخزون'); if (p && pVars(p).length) openView(pid); else addToCart(pid, '', add); });
      return;
    }

    const wish = t.closest('[data-wish]');
    if (wish) { e.stopPropagation(); toggleWish(wish.dataset.wish, wish); return; }

    const card = t.closest('[data-open-product]');
    if (card) { location.href = 'product.html?id=' + encodeURIComponent(card.dataset.openProduct); return; }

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

    const shp = t.closest('[data-share-product]');
    if (shp) { shareOnWhatsApp('product', shp.dataset.shareProduct); return; }
    if (t.closest('[data-share-cart]')) { shareOnWhatsApp('cart'); return; }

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
      document.getElementById('pd-qty').textContent = pdQty.toLocaleString('en-US');
      pdTotal();
      const mn = document.querySelector('[data-pd-minus]'); if (mn) mn.disabled = pdQty <= 1;
      return;
    }
    if (t.closest('[data-pd-minus]')) {
      pdQty = Math.max(1, pdQty - 1);
      document.getElementById('pd-qty').textContent = pdQty.toLocaleString('en-US');
      pdTotal();
      { const mn = document.querySelector('[data-pd-minus]'); if (mn) mn.disabled = pdQty <= 1; }
      pdTotal();
      const mn = document.querySelector('[data-pd-minus]'); if (mn) mn.disabled = pdQty <= 1;
      return;
    }
    const vbtn = t.closest('[data-var]');
    if (vbtn) {
      pdVar = vbtn.dataset.var;
      document.querySelectorAll('.pd-vchips .vchip').forEach(x => x.classList.toggle('on', x === vbtn));
      const cta = document.querySelector('[data-pd-add]');
      if (cta) { cta.disabled = false; cta.removeAttribute('aria-disabled'); }
      return;
    }
    const pdAdd = t.closest('[data-pd-add]');
    if (pdAdd) {
      const id = pdAdd.dataset.pdAdd;
      DATA.getProductById(id).then(p => {
        const vs = p ? pVars(p) : [];
        if (vs.length && !pdVar) { toast('اختاري المقاس الأول'); return; }
        const k = ck(id, pdVar);
        cart.set(k, (cart.get(k) || 0) + pdQty);
        saveCart(); updateCartBadge();
        toast('اتضافت للسلة ✓');
        renderCart();
      });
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
  if (el) el.textContent = String(new Date().getFullYear());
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
  openSharedLinks();
}

init();
