/* ============================================================
   وحدة: shifts  (تقفيل اليوم)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: shifts (الموجودة)
   العقد: فتح/قفل وردية وجرد الخزنة والفرق (نقل من admin.js القديم) + ملخص اليوم من dailyStats.
   ============================================================ */
ERP.register({
  id: 'shifts', title: "تقفيل اليوم", perm: 'shifts', bar: [{ label: "تقفيل اليوم", order: 90, end: true }],
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>تقفيل اليوم</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
