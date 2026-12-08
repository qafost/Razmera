/* صفحة البحث: بتقرا q من اللينك، وبتبحث في نفس الكتالوج، وبترسم نفس الكارت. */
'use strict';
(async function () {
  const DATA = window.RAZMERA_DATA, RZ = window.RZ;
  const form = document.getElementById('search-form');
  const input = document.getElementById('search-input');
  const grid = document.getElementById('shop-grid');
  const empty = document.getElementById('shop-empty');
  if (!form || !grid) return;

  function paint(products) {
    grid.innerHTML = products.map(RZ.productCard).join('');
    empty.hidden = products.length > 0;
    RZ.reveal(grid);
  }

  async function run(q) {
    if (!q) { grid.innerHTML = ''; empty.hidden = true; return; }
    try { paint(await DATA.searchProducts(q)); } catch (e) { paint([]); }
  }

  const q0 = String(new URLSearchParams(location.search).get('q') || '').trim();
  if (q0) { input.value = q0; await run(q0); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const q = input.value.trim();
    const url = q ? 'search.html?q=' + encodeURIComponent(q) : 'search.html';
    history.replaceState(null, '', url);
    run(q);
  });

  document.addEventListener('click', function (e) {
    const add = e.target.closest('[data-add]');
    if (add) { e.preventDefault(); e.stopPropagation(); RZ.addToCart(add.dataset.add, '', 1); RZ.toast('اتضافت للسلة'); return; }
    const card = e.target.closest('[data-open-product]');
    if (card) location.href = 'product.html?id=' + encodeURIComponent(card.dataset.openProduct);
  });

  RZ.badge();
})();
