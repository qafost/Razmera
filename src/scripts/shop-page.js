/* صفحة المتجر وصفحات الأقسام: نفس الكود.
   القسم بيتحدد من data-filter على الشبكة، أو من ?c= في لينك المتجر. */
'use strict';
(async function () {
  const DATA = window.RAZMERA_DATA, RZ = window.RZ;
  const grid = document.getElementById('shop-grid');
  const empty = document.getElementById('shop-empty');
  if (!grid) return;

  const ALLOWED = ['all', 'lingerie', 'homeware', 'new', 'bestseller', 'sale'];
  const fromUrl = String(new URLSearchParams(location.search).get('c') || '').toLowerCase();
  const fromDom = String(grid.dataset.filter || '').toLowerCase();
  const raw = fromDom || fromUrl || 'all';
  const filter = ALLOWED.indexOf(raw) >= 0 ? raw : 'all';

  /* الشيب النشط: بالمقارنة مع لينك الصفحة الحالية، أو مع الفلتر لو مفيش قسم */
  const here = location.pathname.split('/').pop() || 'shop.html';
  document.querySelectorAll('#shop-chips .chip').forEach(ch => {
    const href = (ch.getAttribute('href') || '').split('/').pop();
    const on = fromDom ? href === here : (ch.dataset.c || 'all') === filter;
    ch.classList.toggle('active', on);
    if (on) ch.setAttribute('aria-current', 'page');
  });

  try {
    const products = await DATA.getProducts(filter);
    grid.innerHTML = products.map(RZ.productCard).join('');
    empty.hidden = products.length > 0;
    RZ.reveal(grid);
  } catch (err) {
    empty.hidden = false;
  }

  document.addEventListener('click', function (e) {
    const add = e.target.closest('[data-add]');
    if (add) { e.preventDefault(); e.stopPropagation(); RZ.addToCart(add.dataset.add, '', 1); RZ.toast('اتضافت للسلة'); return; }
    const card = e.target.closest('[data-open-product]');
    if (card) location.href = 'product.html?id=' + encodeURIComponent(card.dataset.openProduct);
  });

  RZ.badge();
})();
