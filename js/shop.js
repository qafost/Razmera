/* ============================================
   RAZMERA — أدوات الصفحات المستقلة
   (المنتج · السلة · المفضلة · حسابي)
   نفس منطق السلة اللي في js/app.js بالظبط:
   localStorage rz_cart = [[key, qty], ...] و key = id أو id::variant
   عشان checkout.html يقرا نفس السلة من غير أي تغيير.
   ============================================ */
window.RZ_SHOP = (function () {
  'use strict';

  const D = () => window.RAZMERA_DATA;

  function readLS(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ج.م'; }
  function ck(id, v) { return v ? id + '::' + v : id; }
  function ckParse(k) { const s = String(k), i = s.indexOf('::'); return i < 0 ? { id: s, v: '' } : { id: s.slice(0, i), v: s.slice(i + 2) }; }

  function cartMap() { return new Map(readLS('rz_cart', [])); }
  function cartCount() { let n = 0; cartMap().forEach(q => { n += Number(q) || 0; }); return n; }
  function saveCart(m) { writeLS('rz_cart', [...m]); if (window.RZ_activityChanged) window.RZ_activityChanged(); badge(); }
  function addToCart(id, variant, qty) {
    const m = cartMap(), k = ck(id, variant);
    m.set(k, Math.min(99, (Number(m.get(k)) || 0) + (qty || 1)));
    saveCart(m);
  }
  function setQty(key, qty) {
    const m = cartMap();
    if (qty <= 0) m.delete(key); else m.set(key, Math.min(99, qty));
    saveCart(m);
  }

  function wishSet() { return new Set(readLS('rz_wishlist', [])); }
  function saveWish(s) { writeLS('rz_wishlist', [...s]); }
  function toggleWish(id) {
    const s = wishSet();
    if (s.has(id)) s.delete(id); else s.add(id);
    saveWish(s);
    return s.has(id);
  }

  function badge() {
    const n = cartCount();
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = String(n);
      el.hidden = n === 0;
    });
  }

  function toast(msg) {
    let t = document.getElementById('rz-toast');
    if (!t) { t = document.createElement('div'); t.id = 'rz-toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2400);
  }

  async function catalog() { try { return await D().getProducts('all'); } catch (e) { return []; } }
  function pic(p) { return (p.images && p.images[0]) ? p.images[0] : p.image; }
  function rzSet(u) { return (window.RZ_IMG && window.RZ_IMG.attr) ? window.RZ_IMG.attr(u) : ''; }

  const HEART = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-heart"/></svg>';
  const PLUS = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-plus"/></svg>';

  function card(p, i) {
    /* أول 4 كروت (أول صف ظاهر) تتحمل فورًا، الباقي lazy */
    const ld = (typeof i === 'number' && i < 4) ? 'eager' : 'lazy';
    const href = 'product.html?id=' + encodeURIComponent(p.id);
    const sale = p.oldPrice && p.oldPrice > p.price;
    const badge = p.isNew ? 'جديد' : (sale ? 'عرض' : (p.bestseller ? 'الأكثر مبيعًا' : ''));
    const cat = badge ? `<span class="tag">${esc(badge)}</span>` : '';
    const on = wishSet().has(p.id) ? ' on' : '';
    return `<article class="pcard">
      <div class="ph"><img class="real" src="${esc(pic(p))}"${rzSet(pic(p))} alt="${esc(p.name)}" loading="${ld}"${ld === 'eager' ? ' fetchpriority="high"' : ' decoding="async"'}>${(p.images && p.images[1]) ? `<img class="alt" src="${esc(p.images[1])}"${rzSet(p.images[1])} alt="" aria-hidden="true" loading="lazy">` : ''}</div>
      <a class="cardlink" href="${href}" aria-label="${esc(p.name)}"></a>
      ${cat}
      <button class="heart${on}" type="button" data-wish="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للمفضلة">${HEART}</button>
      <div class="pscrim"></div>
      <div class="info">
        <b>${esc(p.name)}</b>
        <span class="price">${money(p.price)}${sale ? `<s>${money(p.oldPrice)}</s>` : ''}</span>
        <button class="addbtn" type="button" data-add="${esc(p.id)}" aria-label="أضيفي ${esc(p.name)} للسلة">إضافة للسلة</button>
      </div>
    </article>`;
  }

  function header(active) {
    return `<div class="announce"><span class="announce-txt" data-announce>توصيل لكل المحافظات</span></div>
    <header class="hdr">
      <div class="hdr-in">
        <button class="ibtn menu-btn" type="button" data-drawer-open aria-label="القائمة" aria-expanded="false">
          <svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-menu"/></svg>
        </button>
        <nav class="hdr-nav" aria-label="التصنيفات">
          <a href="shop.html">المتجر</a>
          <a href="shop.html?cat=lingerie">لانجري</a>
          <a href="shop.html?cat=homeware">هوم وير</a>
          <a href="story.html">قصتنا</a>
        </nav>
        <a class="brand" href="index.html" aria-label="RAZMERA — الرئيسية">
          <img class="brandmark" src="assets/logo-mark.svg" alt="RAZMERA" width="343" height="332">
        </a>
        <div class="hdr-tools">
          <button class="ibtn" type="button" data-open-search aria-label="بحث"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-search"/></svg></button>
          <a class="ibtn" href="favorites.html" aria-label="المفضلة"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-heart"/></svg></a>
          <a class="ibtn hd-account" href="account.html" aria-label="حسابي"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-user"/></svg></a>
          <a class="ibtn hd-cart" href="cart.html" aria-label="السلة"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-cart"/></svg><span class="bagdot" data-cart-count hidden>0</span></a>
        </div>
      </div>
    </header>
    <div class="drawer" id="rz-drawer" hidden>
      <div class="drawer-bd" data-drawer-close></div>
      <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="القائمة">
        <div class="drawer-head"><b>القائمة</b><button class="ibtn" type="button" data-drawer-close aria-label="إغلاق"><svg class="ic" aria-hidden="true"><use href="assets/icons.svg#i-close"/></svg></button></div>
        <a href="shop.html">كل المنتجات</a>
        <a href="shop.html?cat=lingerie">لانجري</a>
        <a href="shop.html?cat=homeware">هوم وير</a>
        <a href="favorites.html">المفضلة</a>
        <a href="account.html">حسابي</a>
        <a href="track.html">تتبع الطلب</a>
        <a href="story.html">قصتنا</a>
        <a href="contact.html">تواصلي معنا</a>
      </div>
    </div>`;
  }

  function footer() {
    return `<footer class="site-footer">
      <div class="rz-container">
        <div class="ft-hero">
          <img class="ft-mono" src="assets/logo-mark-white.svg" alt="" aria-hidden="true" width="343" height="332">
          <p class="ft-tag">لانجري وهوم وير، قطع مختارة بعناية.</p>
        </div>
        <nav class="ft-cols" aria-label="روابط الموقع">
          <div class="ft-col"><h3>المتجر</h3>
            <a href="shop.html">كل المنتجات</a>
            <a href="shop.html?cat=lingerie">لانجري</a>
            <a href="shop.html?cat=homeware">هوم وير</a>
            <a href="favorites.html">المفضلة</a>
          </div>
          <div class="ft-col"><h3>قصتنا</h3>
            <a href="story.html">من نحن</a>
            <a href="contact.html">تواصلي معنا</a>
          </div>
          <div class="ft-col"><h3>حسابك</h3>
            <a href="account.html">حسابي</a>
            <a href="cart.html">السلة</a>
            <a href="track.html">تتبعي طلبك</a>
          </div>
          <div class="ft-col"><h3>سياسات</h3>
            <a href="privacy.html">سياسة الخصوصية</a>
            <a href="terms.html">شروط الاستخدام</a>
            <a href="data-deletion.html">حذف البيانات</a>
          </div>
        </nav>
        <div class="ft-facts">
          <div class="ft-fact"><h3>تواصلي معنا</h3>
            <p><a class="ft-wa" data-wa-link href="https://wa.me/201122499841">واتساب المتجر <b dir="ltr" data-wa-num>+201122499841</b></a></p>
          </div>
        </div>
        <div class="ft-ink"><small>RAZMERA © 2026</small><small>صُنع في القاهرة</small></div>
      </div>
    </footer>`;
  }

  function nav(active) {
    var items = [
      ['home', 'index.html', 'الرئيسية', 'i-home', false],
      ['store', 'shop.html', 'المتجر', 'i-grid', false],
      ['fav', 'favorites.html', 'المفضلة', 'i-heart', false],
      ['cart', 'cart.html', 'السلة', 'i-cart', true]
    ];
    return '<nav class="bnav" aria-label="التنقل الرئيسي">' + items.map(function (it) {
      var key = it[0], href = it[1], label = it[2], icon = it[3], badge = it[4];
      var inner = '<svg class="ic" aria-hidden="true"><use href="assets/icons.svg#' + icon + '"/></svg><span>' + label + '</span>' +
        (badge ? '<span class="bagdot" data-cart-count hidden>0</span>' : '');
      var on = key === active ? ' class="active" aria-current="page"' : '';
      return '<a data-nav="' + key + '" href="' + href + '"' + on + '>' + inner + '</a>';
    }).join('') + '</nav>';
  }

  function mount(active) {
    const h = document.getElementById('rz-head');
    if (h) h.outerHTML = header(active);
    const f = document.getElementById('rz-foot');
    if (f) f.outerHTML = footer();
    const n = document.getElementById('rz-nav');
    if (n) n.outerHTML = nav(active);
    badge();

    document.addEventListener('click', e => {
      const back = e.target.closest('[data-back]');
      if (back) {
        if (history.length > 1) history.back();
        else location.href = 'index.html';
        return;
      }
      const w = e.target.closest('[data-wish]');
      if (w) {
        const on = toggleWish(w.getAttribute('data-wish'));
        w.classList.toggle('on', on);
        if (!on) toast('اتشالت من المفضلة');
        return;
      }
      if (e.target.closest('[data-more-open]')) {
        const sh = document.getElementById('more-sheet');
        if (sh) { sh.hidden = false; requestAnimationFrame(() => sh.classList.add('on')); }
        return;
      }
      if (e.target.closest('[data-more-close]')) {
        const sh = document.getElementById('more-sheet');
        if (sh) { sh.classList.remove('on'); setTimeout(() => { sh.hidden = true; }, 200); }
        return;
      }
      const a = e.target.closest('[data-add]');
      if (a) {
        addToCart(a.getAttribute('data-add'), '', 1);
      }
    });
  }

  return { esc, money, ck, ckParse, cartMap, cartCount, saveCart, addToCart, setQty,
           wishSet, saveWish, toggleWish, badge, toast, catalog, pic, card, mount };
})();
