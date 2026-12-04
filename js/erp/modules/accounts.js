/* ============================================================
   وحدة: accounts  (الحسابات)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: cashboxes, cashTx, salaries, monthCloses
   العقد: خزن (كاش/فودافون كاش/إنستاباي/بنك) وتحويل بينها، مرتبات وسلف، ربح وخسارة شهري، إقفال شهري. يعرض ERP.api.accounts.cashTx(boxId, amount, ref) يرجّع batch op.
   ============================================================ */
ERP.register({
  id: 'accounts', title: "الحسابات", perm: 'accounts', rail: { label: "حسابات", icon: 'card', order: 50 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>الحسابات</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
