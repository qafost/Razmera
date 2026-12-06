/* الدفع — فورم + ملخص. الزرار بيودي على صفحة التأكيد، ومفيش أي حفظ. */
(async function () {
  'use strict';
  const U = RZ.ui;
  U.mount('cart');

  const rows = await RZ.store.detailed();
  const root = document.getElementById('checkout');

  if (!rows.length) {
    root.innerHTML = '<div class="empty">الحقيبة فاضية.<br><br><a class="btn" href="shop.html">تسوّقي دلوقتي</a></div>';
    return;
  }
  const sub = rows.reduce((n, r) => n + r.price * r.qty, 0);

  root.innerHTML =
    '<form class="form" id="f">' +
      '<label><span class="lbl">الاسم</span><input name="name" required placeholder="اسمك"></label>' +
      '<label><span class="lbl">الموبايل</span><input name="phone" required dir="ltr" inputmode="tel" placeholder="01xxxxxxxxx"></label>' +
      '<label><span class="lbl">المحافظة</span><input name="gov" required placeholder="القاهرة"></label>' +
      '<label><span class="lbl">العنوان</span><textarea name="addr" required placeholder="الشارع، رقم العمارة، الدور"></textarea></label>' +
      '<div class="pay">' +
        '<div class="r"><span class="dot"></span><b>الدفع عند الاستلام</b></div>' +
        '<small>ده النموذج التجريبي — طرق الدفع التانية بتظهر في المتجر الحقيقي حسب إعدادات المتجر.</small>' +
      '</div>' +
      '<div class="sum" style="margin:24px 0 0">' +
        '<div class="r"><span>المجموع</span><b>' + U.money(sub) + '</b></div>' +
        '<div class="r"><span>التوصيل</span><b>بيتحسب بعد المحافظة</b></div>' +
        '<div class="r net"><span>الإجمالي</span><b>' + U.money(sub) + '</b></div>' +
      '</div>' +
      '<button class="btn gold" style="width:100%;margin-top:16px" type="submit">تأكيد الطلب</button>' +
      '<p class="note" style="margin-top:12px">مفيش طلب بيتحفظ ومفيش دفع حقيقي — ده نموذج للتجربة بس.</p>' +
    '</form>';

  document.getElementById('f').addEventListener('submit', (e) => {
    e.preventDefault();
    location.href = 'done.html';
  });
})();
