/* ============================================================
   وحدة: settings  (الإعدادات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: erpSettings/{priceLists,units,payMethods,points,deliveryFees,categoriesExpense}
   العقد: قوائم الأسعار، وحدات القياس، طرق الدفع، قواعد النقاط، رسوم التوصيل، تصنيفات المصروفات. يعرض ERP.api.settings.get(name).
   ============================================================ */
ERP.register({
  id: 'settings', title: "الإعدادات", perm: 'settings', rail: { label: "إعدادات", icon: 'gear', order: 90 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>الإعدادات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
