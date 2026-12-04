/* ============================================================
   وحدة: marketing  (التسويق والكوبونات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: coupons, offers
   العقد: أكواد خصم (نسبة/مبلغ/انتهاء/حد استخدام)، عروض على قسم/منتج بتاريخ، قوايم عملاء + رسالة واتساب (بيتفتح واتساب وهو يبعت). يعرض ERP.api.marketing.applyCoupon(code, cart).
   ============================================================ */
ERP.register({
  id: 'marketing', title: "التسويق والكوبونات", perm: 'marketing', rail: { label: "تسويق", icon: 'tag', order: 70 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>التسويق والكوبونات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
