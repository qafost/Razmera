/* ============================================================
   وحدة: inventory  (المخزون)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: products(edit stock/variants/units/min), stockMoves, costs(read), stocktakes
   العقد: قايمة المنتجات + مقاسات/ألوان + وحدات + حد أدنى + هالك + جرد وتسوية + سجل حركة + ملصقات باركود + تقييم المخزون. يعرض ERP.api.inventory.move({productId,variant,qty,type,ref}) الدالة الوحيدة المسموح بيها لتغيير المخزون (بترجع عمليات batch ops عشان الوحدات تضمّها في batch بتاعها).
   ============================================================ */
ERP.register({
  id: 'inventory', title: "المخزون", perm: 'inventory', rail: { label: "مخزون", icon: 'box', order: 20 }, bar: [{ label: "جرد المخزن", order: 80, params: {"kind": "stocktake"} }],
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>المخزون</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
