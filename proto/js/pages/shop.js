/* المتجر — فلتر القسم + شبكة غير متساوية */
(async function () {
  'use strict';
  const U = RZ.ui;
  U.mount('shop');

  const cat = new URLSearchParams(location.search).get('cat') || 'all';
  const cats = [
    { id: 'all', label: 'الكل' },
    { id: 'lingerie', label: 'لانجري' },
    { id: 'homeware', label: 'هوم وير' },
    { id: 'new', label: 'وصل حديثًا' },
    { id: 'sale', label: 'العروض' }
  ];

  document.getElementById('filters').innerHTML = cats.map(c =>
    '<a href="shop.html?cat=' + c.id + '" class="' + (c.id === cat ? 'on' : '') + '">' + c.label + '</a>').join('');

  const rows = await RZ.catalog.byCategory(cat);
  document.getElementById('count').textContent = U.num(rows.length) + ' قطعة';
  document.getElementById('grid').innerHTML = rows.map((p, i) => U.tile(p, i)).join('') ||
    '<div class="empty">مفيش قطع في القسم ده دلوقتي.</div>';
})();
