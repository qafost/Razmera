/* ============================================================
   وحدة: orders  (طلبات الموقع والشحن)
   الملف ده بتاعك لوحدك. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: orders(read/update status), shippers, deliveryFees(via erpSettings)
   العقد: طلبات الموقع (collection orders الموجودة) + مراحل (جديد، متجهّز، خرج، اتسلّم، اتلغى) + مناديب + رسوم محافظات + ورقة تجهيز. تخصم المخزون عند "متجهّز".
   ============================================================ */
ERP.register({
  id: 'orders', title: "طلبات الموقع والشحن", perm: 'orders', rail: { label: "طلبات", icon: 'receipt', order: 25 },
  render(root, ctx) {
    /* TODO: ارسم الشاشة جوه root. استخدم ERP.data / ERP.ui / ERP.can. ctx.params فيها اللي اتبعت من الشريط العلوي. */
    root.innerHTML = '<div class="erp-empty"><h2>طلبات الموقع والشحن</h2><p>الشاشة دي لسه ما اتبنتش.</p></div>';
  }
});
