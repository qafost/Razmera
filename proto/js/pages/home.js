/* الرئيسية — الغلاف + مختارات + اقتباس + أقسام */
(async function () {
  'use strict';
  const U = RZ.ui;
  U.mount('home');

  const all = await RZ.catalog.list();
  const first = all[0];

  const coverImg = document.getElementById('cover-img');
  if (first) {
    coverImg.src = U.img(first.image);
    coverImg.alt = first.name;
  }

  const grid = document.getElementById('grid');
  grid.innerHTML = all.slice(0, 4).map((p, i) => U.tile(p, i)).join('') ||
    '<div class="empty">مفيش منتجات.</div>';
  document.getElementById('grid-count').textContent = U.num(Math.min(4, all.length)) + ' قطع';
})();
