/* ============================================================
   واجهة مشتركة — تنسيق السعر، الهيدر، الشريط السفلي، التنبيه،
   وكارت المنتج. أي صفحة بتستخدم الدوال دي.
   ============================================================ */
window.RZ = window.RZ || {};

RZ.ui = (function () {
  'use strict';

  const AR = 'ar-EG';

  function num(n) { return Number(n || 0).toLocaleString(AR); }
  function money(n) { return num(n) + ' ج.م'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function img(src) {
    if (!src) return '../assets/products/p1.png';
    if (/^(https?:|data:|\.\.\/|assets\/)/.test(src)) return src;
    return '../assets/products/p1.png';
  }

  /* الهيدر — بيتحط في كل صفحة */
  function header(active) {
    const n = RZ.store.count();
    return '' +
      '<header class="top">' +
        '<a href="index.html" aria-label="رازميرا"><img class="mark" src="../assets/logo-mark.svg" alt="رازميرا"></a>' +
        '<span class="proto-tag"><i></i>نموذج تجريبي</span>' +
        '<a class="bag" href="cart.html">الحقيبة (<b id="bag-count">' + num(n) + '</b>)</a>' +
      '</header>';
  }

  /* الشريط السفلي */
  function dock(active) {
    const items = [
      { id: 'home', href: 'index.html', label: 'الرئيسية', icon: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>' },
      { id: 'shop', href: 'shop.html', label: 'المتجر', icon: '<path d="M4 7h16M6 7l1 13h10l1-13M9 7V5a3 3 0 0 1 6 0v2"/>' },
      { id: 'cart', href: 'cart.html', label: 'الحقيبة', icon: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' }
    ];
    return '<nav class="dock">' + items.map(i =>
      '<a href="' + i.href + '" class="' + (active === i.id ? 'on' : '') + '">' +
      '<svg viewBox="0 0 24 24">' + i.icon + '</svg><span>' + i.label + '</span></a>').join('') + '</nav>';
  }

  /* كارت منتج — index رقمه بيتحدد من الترتيب */
  function tile(p, i) {
    const no = String(i + 1).padStart(2, '0').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    const sold = typeof p.stock === 'number' && p.stock <= 0;
    return '<article class="it">' +
      '<div class="ph-wrap">' +
        '<a class="ph" href="product.html?id=' + encodeURIComponent(p.id) + '">' +
          '<img src="' + img(p.image) + '" alt="' + esc(p.name) + '" loading="lazy">' +
          '<span class="no">' + no + '</span>' +
          (sold ? '<span class="sold">نفد</span>' : '') +
        '</a>' +
        (sold ? '' : '<button class="add" data-add="' + esc(p.id) + '" aria-label="أضيفي ' + esc(p.name) + '">+</button>') +
      '</div>' +
      '<h3><a href="product.html?id=' + encodeURIComponent(p.id) + '">' + esc(p.name) + '</a></h3>' +
      '<div class="p"><b>' + money(p.price) + '</b>' + (p.oldPrice ? '<s>' + num(p.oldPrice) + '</s>' : '') + '</div>' +
    '</article>';
  }

  let tTimer = null;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(tTimer);
    tTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  /* تركيب الهيدر/الدوك + تحديث عدّاد الحقيبة */
  function mount(active) {
    const h = document.getElementById('app-header');
    if (h) h.outerHTML = header(active);
    const d = document.getElementById('app-dock');
    if (d) d.outerHTML = dock(active);
    document.addEventListener('cart:change', () => {
      const b = document.getElementById('bag-count');
      if (b) b.textContent = num(RZ.store.count());
    });
  }

  /* إضافة سريعة من أي كارت */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    e.preventDefault();
    const p = await RZ.catalog.get(btn.dataset.add);
    if (!p) return;
    const variant = Array.isArray(p.variants) && p.variants.length ? (p.variants[0].label || p.variants[0].key) : '';
    RZ.store.add(p.id, variant, 1);
    toast('اتضافت للحقيبة');
  });

  return { num, money, esc, img, header, dock, tile, toast, mount };
})();
