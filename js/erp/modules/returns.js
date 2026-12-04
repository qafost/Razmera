/* ============================================================
   وحدة: returns  (مرتجع مبيعات وتبديلات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: salesReturns
   العقد: مرتجع/استبدال من فاتورة sales/{id}: يرجّع المخزون، يرد فلوس من خزنة، سبب، إشعار دائن. يطلق "return:saved".
   ============================================================ */
ERP.register({
  id: 'returns', title: "مرتجع مبيعات وتبديلات", perm: 'returns', bar: [{ label: "مرتجع مبيعات", order: 20, params: {"kind": "return"} }, { label: "تبديلات", order: 25, params: {"kind": "exchange"} }], multi: true,
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>مرتجع مبيعات وتبديلات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
