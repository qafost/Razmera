/* ============================================================
   وحدة: expenses  (سندات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: vouchers
   العقد: سندات مصروفات (بتصنيف) ومقبوضات، كل سند يحرّك خزنة. يزوّد dailyStats.expensesTotal. يطلق "expense:saved".
   ============================================================ */
ERP.register({
  id: 'expenses', title: "سندات", perm: 'expenses', bar: [{ label: "سند مصروفات", order: 60, params: {"kind": "expense"} }, { label: "سند مقبوضات", order: 65, params: {"kind": "receipt"} }], multi: true,
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>سندات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
