/* الحقيبة — سطور + مجاميع. مفيش أي كتابة على بيانات المتجر. */
(async function () {
  'use strict';
  const U = RZ.ui;
  U.mount('cart');

  const root = document.getElementById('cart');

  async function draw() {
    const rows = await RZ.store.detailed();
    if (!rows.length) {
      root.innerHTML = '<div class="empty">الحقيبة فاضية.<br><br><a class="btn" href="shop.html">تسوّقي دلوقتي</a></div>';
      return;
    }
    const sub = rows.reduce((n, r) => n + r.price * r.qty, 0);

    root.innerHTML =
      '<div class="cart-list">' + rows.map(r =>
        '<div class="line">' +
          '<img src="' + U.img(r.image) + '" alt="' + U.esc(r.name) + '">' +
          '<div>' +
            '<h3>' + U.esc(r.name) + '</h3>' +
            (r.variant ? '<span class="v">المقاس: ' + U.esc(r.variant) + '</span>' : '') +
            '<div class="pr">' + U.money(r.price) + '</div>' +
            '<div class="ctl">' +
              '<button data-dec="' + U.esc(r.key) + '">−</button>' +
              '<b>' + U.num(r.qty) + '</b>' +
              '<button data-inc="' + U.esc(r.key) + '">+</button>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:end">' +
            '<div class="pr">' + U.money(r.price * r.qty) + '</div>' +
            '<button class="rm" data-rm="' + U.esc(r.key) + '">إزالة</button>' +
          '</div>' +
        '</div>').join('') + '</div>' +
      '<div class="sum">' +
        '<div class="r"><span>المجموع</span><b>' + U.money(sub) + '</b></div>' +
        '<div class="r"><span>التوصيل</span><b>بيتحسب بعد المحافظة</b></div>' +
        '<div class="r net"><span>الإجمالي</span><b>' + U.money(sub) + '</b></div>' +
        '<a class="btn gold" style="width:100%;margin-top:16px" href="checkout.html">إتمام الطلب</a>' +
        '<p class="note">ده نموذج تجريبي: مفيش أي طلب بيتحفظ ومفيش دفع حقيقي. سعر التوصيل والكوبونات بيتحسبوا في المتجر الحقيقي.</p>' +
      '</div>';

    root.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => step(b.dataset.inc, 1));
    root.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => step(b.dataset.dec, -1));
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      const parts = b.dataset.rm.split('|');
      RZ.store.remove(parts[0], parts.slice(1).join('|'));
      draw();
    });
  }

  function step(key, dir) {
    const parts = key.split('|');
    const id = parts[0], variant = parts.slice(1).join('|');
    const row = RZ.store.read().find(r => r.id + '|' + (r.variant || '') === key);
    if (!row) return;
    RZ.store.setQty(id, variant, row.qty + dir);
    draw();
  }

  await draw();
})();
