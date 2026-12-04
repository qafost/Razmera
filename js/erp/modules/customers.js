/* ============================================================
   وحدة: customers  (العملاء)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: customers, loyaltyLog
   العقد: عملاء الكاشير والموقع، نوع العميلة (قطاعي/جملة)، سجل مشتريات، نقاط (١ لكل ١٠٠ ج.م)، وسوم وملاحظات، رسالة واتساب جاهزة. يعرض ERP.api.customers.pick(cb).
   ============================================================ */
ERP.register({
  id: 'customers', title: "العملاء", perm: 'customers', rail: { label: "عملاء", icon: 'user', order: 40 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>العملاء</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
