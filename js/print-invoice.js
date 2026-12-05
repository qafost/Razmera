/* RAZMERA — شكل الفاتورة المطبوعة (مشترك بين المتجر والـ ERP).
   RZ_PRINT.render(inv, design, opts) -> HTML جاهز للطباعة أو للمعاينة.
   التصميم محفوظ في settings/print، وأي شاشة بتطبع فاتورة بتقراه من هناك. */
(function () {
  const DEFAULT = {
    size: 'a4',                 // a4 | 80
    logoMode: 'wordmark',       // wordmark | custom | none
    logo: '',                   // data:URL لو custom
    logoSize: 110,              // px
    header1: '',
    header2: '',
    footer1: 'رازميرا — لانجري وهوم وير',
    footer2: 'تغليف سري دايمًا',
    accent: '#C9A227',
    fontSize: 13,
    borders: 'light',           // none | light | strong
    seller: '',
    taxNo: '',
    fields: { name: true, phone: true, address: true, orderCode: true, date: true, seller: false, taxNo: false },
    columns: { qty: true, price: true, total: true }
  };
  const FIELDS = [
    ['name', 'اسم العميلة'], ['phone', 'الموبايل'], ['address', 'العنوان'],
    ['orderCode', 'رقم الطلب'], ['date', 'التاريخ'], ['seller', 'البائع'], ['taxNo', 'الرقم الضريبي']
  ];
  const COLS = [['qty', 'الكمية'], ['price', 'السعر'], ['total', 'إجمالي السطر']];

  function merge(d) {
    d = d || {};
    const out = Object.assign({}, DEFAULT, d);
    out.fields = Object.assign({}, DEFAULT.fields, d.fields || {});
    out.columns = Object.assign({}, DEFAULT.columns, d.columns || {});
    return out;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arNum = n => String(n == null ? '' : n).replace(/[0-9]/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);
  const money = n => Number(n || 0).toLocaleString('en-EG') + ' ج.م';
  const dateStr = v => { try { return new Date(v).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };

  function render(inv, design) {
    const d = merge(design);
    inv = inv || {};
    const b = d.borders, fs = Number(d.fontSize) || 13;
    const cls = 'rzp rzp-' + (d.size === '80' ? '80' : 'a4') + ' rzp-b-' + b;
    const logo = d.logoMode === 'custom' && d.logo
      ? '<img class="rzp-logo" src="' + esc(d.logo) + '" alt="" style="width:' + (Number(d.logoSize) || 110) + 'px">'
      : d.logoMode === 'wordmark'
        ? '<div class="rzp-word" style="font-size:' + Math.round((Number(d.logoSize) || 110) / 4.2) + 'px">RAZMERA</div>'
        : '';
    const rows = [];
    const f = d.fields;
    if (f.name && inv.name) rows.push(['العميلة', esc(inv.name)]);
    if (f.phone && inv.phone) rows.push(['الموبايل', '<span dir="ltr">' + esc(inv.phone) + '</span>']);
    if (f.address && inv.address) rows.push(['العنوان', esc((inv.gov ? inv.gov + ' — ' : '') + inv.address)]);
    if (f.orderCode && inv.orderCode) rows.push(['رقم الطلب', '<span dir="ltr">' + esc(inv.orderCode) + '</span>']);
    if (f.date) rows.push(['التاريخ', dateStr(inv.createdAt)]);
    if (f.seller && d.seller) rows.push(['البائع', esc(d.seller)]);
    if (f.taxNo && d.taxNo) rows.push(['الرقم الضريبي', '<span dir="ltr">' + esc(d.taxNo) + '</span>']);
    const cols = d.columns;
    const items = (inv.items || []).map(it => '<tr><td class="rzp-name">' + esc(it.name) + '</td>' +
      (cols.qty ? '<td class="rzp-num">' + arNum(it.qty) + '</td>' : '') +
      (cols.price ? '<td class="rzp-num">' + Number(it.price || 0).toLocaleString('en-EG') + '</td>' : '') +
      (cols.total ? '<td class="rzp-num">' + Number((Number(it.price) || 0) * (Number(it.qty) || 0)).toLocaleString('en-EG') + '</td>' : '') + '</tr>').join('');
    return '<div class="' + cls + '" style="--rzp-accent:' + esc(d.accent || '#C9A227') + ';font-size:' + fs + 'px">' +
      '<div class="rzp-head">' + (logo || '<span></span>') +
        '<div class="rzp-head-r"><b class="rzp-num-inv" dir="ltr">' + esc(inv.num || '') + '</b>' +
        (f.date ? '<span>' + dateStr(inv.createdAt) + '</span>' : '') + '</div></div>' +
      ((d.header1 || d.header2) ? '<div class="rzp-hlines">' + (d.header1 ? '<div>' + esc(d.header1) + '</div>' : '') + (d.header2 ? '<div>' + esc(d.header2) + '</div>' : '') + '</div>' : '') +
      (rows.length ? '<div class="rzp-info">' + rows.map(r => '<div class="rzp-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div>' : '') +
      '<table class="rzp-table"><thead><tr><th class="rzp-name">الصنف</th>' +
        (cols.qty ? '<th class="rzp-num">الكمية</th>' : '') + (cols.price ? '<th class="rzp-num">السعر</th>' : '') + (cols.total ? '<th class="rzp-num">الإجمالي</th>' : '') +
        '</tr></thead><tbody>' + items + '</tbody></table>' +
      '<div class="rzp-totals"><div class="rzp-row"><span>المجموع</span><b>' + money(inv.subtotal) + '</b></div>' +
        '<div class="rzp-row"><span>التوصيل</span><b>' + money(inv.delivery) + '</b></div>' +
        '<div class="rzp-row rzp-grand"><span>الإجمالي</span><b>' + money(inv.total) + '</b></div></div>' +
      '<div class="rzp-pay">طريقة الدفع: ' + esc(inv.payment || 'دفع عند الاستلام') + '</div>' +
      ((d.footer1 || d.footer2) ? '<div class="rzp-foot">' + (d.footer1 ? '<div>' + esc(d.footer1) + '</div>' : '') + (d.footer2 ? '<div>' + esc(d.footer2) + '</div>' : '') + '</div>' : '') +
      '</div>';
  }

  /* ستايل الورقة: نفس الشكل في المعاينة وفي الطباعة وفي صفحة الفاتورة */
  const CSS = `
.rzp{background:#fff;color:#1b1b1b;font-family:'Tajawal',sans-serif;line-height:1.7;direction:rtl;box-sizing:border-box}
.rzp-a4{width:100%;max-width:760px;padding:26px 28px;box-sizing:border-box}
.rzp-80{width:80mm;max-width:100%;padding:8mm 6mm;box-sizing:border-box}
.rzp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:10px;margin-bottom:10px;border-bottom:2px solid var(--rzp-accent)}
.rzp-b-none .rzp-head{border-bottom:0}
.rzp-b-strong .rzp-head{border-bottom:3px solid var(--rzp-accent)}
.rzp-logo{display:block;max-width:100%}
.rzp-word{font-family:'Marcellus',serif;letter-spacing:.12em;color:var(--rzp-accent);font-weight:700}
.rzp-head-r{text-align:left;line-height:1.5}
.rzp-num-inv{display:block;font-size:1.05em;letter-spacing:.04em}
.rzp-head-r span{font-size:.8em;color:#777}
.rzp-hlines{font-size:.92em;color:#444;margin-bottom:8px}
.rzp-info{margin-bottom:10px}
.rzp-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:2px 0;font-size:.94em}
.rzp-row>span{color:#777;flex:0 0 auto;white-space:nowrap}
.rzp-row>b{font-weight:600;text-align:left;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.rzp-table{width:100%;border-collapse:collapse;margin-bottom:10px}
.rzp-table th{font-size:.86em;font-weight:600;color:#555;text-align:right;padding:6px 4px;border-bottom:1px solid var(--rzp-accent)}
.rzp-b-none .rzp-table th,.rzp-b-none .rzp-table td{border-bottom:0}
.rzp-b-strong .rzp-table th{border-bottom:2px solid var(--rzp-accent)}
.rzp-b-strong .rzp-table td{border-bottom:1px solid #bbb}
.rzp-table td{padding:6px 4px;border-bottom:1px dashed #e2e2e2;font-size:.95em}
.rzp-num{text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}
.rzp-totals{border-top:1px solid #e6e6e6;padding-top:6px}
.rzp-b-none .rzp-totals{border-top:0}
.rzp-grand{border-top:1.5px solid var(--rzp-accent);margin-top:4px;padding-top:5px;font-size:1.08em}
.rzp-grand>b{color:var(--rzp-accent);font-weight:700}
.rzp-pay{font-size:.86em;color:#777;margin-top:6px}
.rzp-foot{margin-top:12px;padding-top:8px;border-top:1px dashed #ddd;text-align:center;font-size:.8em;color:#777}
.rzp-80 .rzp-table{table-layout:fixed;width:100%}
.rzp-80 .rzp-table th.rzp-name,.rzp-80 .rzp-table td.rzp-name{width:44%}
.rzp-80 .rzp-table th.rzp-num,.rzp-80 .rzp-table td.rzp-num{width:18.6%}
.rzp-80 .rzp-table td.rzp-num{overflow:hidden;text-overflow:ellipsis}
.rzp-80 .rzp-table th,.rzp-80 .rzp-table td{padding:4px 2px;font-size:.9em}
.rzp-80 .rzp-info .rzp-row{font-size:.88em}
@media print{
  @page{margin:10mm}
  .rzp{box-shadow:none!important;border:0!important;max-width:none!important;box-sizing:border-box!important}
  .rzp-a4{width:100%!important;padding:0!important}
  .rzp-80{width:100%!important;max-width:100%!important;padding:0!important}
  .rzp,.rzp *{overflow-wrap:anywhere}
}`;

  /* الستايل بيتحط في الصفحة مرة واحدة، فأي شاشة بتحط كارت فاتورة بتاخده لوحدها */
  (function inject() {
    try {
      if (document.getElementById('rzp-style')) return;
      const st = document.createElement('style');
      st.id = 'rzp-style';
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { /* مش مشكلة، الصفحة بتكتب الستايل بنفسها */ }
  })();

  window.RZ_PRINT = { DEFAULT: DEFAULT, FIELDS: FIELDS, COLS: COLS, merge: merge, render: render, CSS: CSS };
})();
