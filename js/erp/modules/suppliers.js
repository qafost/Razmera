/* ============================================================
   وحدة: suppliers  (الموردين)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: suppliers
   العقد: ملف المورد + كشف حساب (فواتير ودفعات ومرتجعات). يعرض ERP.api.suppliers.pick(cb).
   ============================================================ */
ERP.register({
  id: 'suppliers', title: "الموردين", perm: 'suppliers', rail: { label: "موردين", icon: 'truck', order: 35 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>الموردين</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
