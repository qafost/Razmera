/* ============================================================
   وحدة: purchases  (المشتريات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: purchases, purchaseOrders, costs(write)
   العقد: فواتير شراء وأوامر شراء ومرتجع للمورد: تزوّد المخزون (inc)، تحدّث costs/{productId}.avgCost (متوسط مرجّح)، تسجّل دفعات وحساب المورد. يطلق "purchase:saved".
   ============================================================ */
ERP.register({
  id: 'purchases', title: "المشتريات", perm: 'purchases', rail: { label: "مشتريات", icon: 'bag', order: 30 }, bar: [{ label: "فاتورة مشتريات", order: 30, params: {"kind": "invoice"} }, { label: "مرتجع مشتريات", order: 35, params: {"kind": "return"} }], multi: true,
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>المشتريات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
