/* صفحة المتجر: بتقرا الفلتر من اللينك (?c=) وبترسم نفس كارت الكتالوج. */
'use strict';
(async function () {
  const DATA = window.RAZMERA_DATA, RZ = window.RZ;
  const grid = document.getElementById('shop-grid');
  const empty = document.getElementById('shop-empty');
  const chips = document.querySelectorAll('#shop-chips .chip');
  const ALLOWED = ['all', 'lingerie', 'homeware', 'new', 'bestseller', 'sale'];
  const raw = String(new URLSearchParams(location.search).get('c') || 'all').toLowerCase();
  const filter = ALLOWED.indexOf(raw) >= 0 ? raw : 'all';

  chips.forEach(ch => ch.classList.toggle('active', (ch.dataset.c || 'all') === filter));
  const activeChip = document.querySelector('#shop-chips .chip.active');
  if (activeChip && filter !== 'all') document.title = activeChip.textContent.trim() + ' — RAZMERA';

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
