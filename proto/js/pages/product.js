/* صفحة المنتج — صورة كبيرة، المقاسات من variants الحقيقية، إضافة للسلة */
(async function () {
  'use strict';
  const U = RZ.ui;
  U.mount('shop');

  const id = new URLSearchParams(location.search).get('id');
  const p = id ? await RZ.catalog.get(id) : null;
  const root = document.getElementById('pd');

  if (!p) {
    root.innerHTML = '<div class="empty">المنتج مش موجود. <a href="shop.html">ارجعي للمتجر</a></div>';
    return;
  }

  const variants = Array.isArray(p.variants) ? p.variants.filter(v => v && (v.key != null || v.label)) : [];
  const sold = typeof p.stock === 'number' && p.stock <= 0;

  root.innerHTML =
    '<div class="pd-img">' +
      '<img src="' + U.img(p.image) + '" alt="' + U.esc(p.name) + '">' +
      '<span class="no">' + U.esc(p.code || '') + '</span>' +
    '</div>' +
    '<div class="pd-body">' +
      '<h1>' + U.esc(p.name) + '</h1>' +
      '<div class="pd-price"><b>' + U.money(p.price) + '</b>' + (p.oldPrice ? '<s>' + U.num(p.oldPrice) + '</s>' : '') + '</div>' +
      '<div class="pd-meta">' +
        (p.code ? '<span>الكود <b dir="ltr">' + U.esc(p.code) + '</b></span>' : '') +
        (typeof p.stock === 'number' ? '<span>المتاح <b>' + (sold ? 'نفد المخزون' : U.num(p.stock) + ' قطعة') + '</b></span>' : '') +
        '<span>التوصيل لكل المحافظات · الدفع عند الاستلام</span>' +
      '</div>' +
      (variants.length ? '<div class="pd-opt"><span class="lbl">المقاس</span><div class="row" id="vars">' +
        variants.map((v, i) => '<button class="chip' + (i === 0 ? ' on' : '') + '" data-v="' + U.esc(v.label || v.key) + '">' + U.esc(v.label || v.key) + '</button>').join('') +
        '</div></div>' : '') +
      '<div class="pd-opt"><span class="lbl">الكمية</span>' +
        '<div class="qty"><button data-q="-1">−</button><b id="q">١</b><button data-q="1">+</button></div>' +
      '</div>' +
      '<div class="pd-actions">' +
        '<button class="btn gold" id="add"' + (sold ? ' disabled' : '') + '>' + (sold ? 'نفد المخزون' : 'أضيفي للحقيبة') + '</button>' +
        '<a class="btn ghost" href="shop.html">رجوع للمتجر</a>' +
      '</div>' +
    '</div>';

  let qty = 1;
  let chosen = variants.length ? (variants[0].label || variants[0].key) : '';
  const qEl = document.getElementById('q');

  root.addEventListener('click', (e) => {
    const v = e.target.closest('[data-v]');
    if (v) {
      chosen = v.dataset.v;
      root.querySelectorAll('#vars .chip').forEach(c => c.classList.toggle('on', c === v));
      return;
    }
    const q = e.target.closest('[data-q]');
    if (q) {
      qty = Math.max(1, qty + Number(q.dataset.q));
      qEl.textContent = U.num(qty);
    }
  });

  document.getElementById('add').addEventListener('click', () => {
    RZ.store.add(p.id, chosen, qty);
    U.toast('اتضافت للحقيبة');
  });
})();
