/* RAZMERA — شكل الفاتورة المطبوعة (مشترك بين المتجر والـ ERP).
   RZ_PRINT.render(inv, design) -> HTML جاهز للطباعة أو للمعاينة.
   كل عنصر في الفاتورة (الشعار، سطر، حقل، الجدول، الإجماليات...) ليه مكان في
   شبكة ١٢ عمود وترتيب صف، فالمحرر بيسحب ويحط في أي مكان، والطباعة بتطلع بنفس
   الترتيب على A4 و٨٠ مم. التصميم محفوظ في settings/print. */
(function () {
  const DEF_LAYOUT = {
    logo:    { r: 1,  c: 1,  w: 5 },
    invno:   { r: 1,  c: 8,  w: 5 },
    rule:    { r: 2,  c: 1,  w: 12 },
    header1: { r: 3,  c: 1,  w: 12 },
    header2: { r: 4,  c: 1,  w: 12 },
    f_name:  { r: 5,  c: 1,  w: 12 },
    f_phone: { r: 6,  c: 1,  w: 12 },
    f_addr:  { r: 7,  c: 1,  w: 12 },
    f_order: { r: 8,  c: 1,  w: 12 },
    f_date:  { r: 9,  c: 1,  w: 12 },
    f_seller:{ r: 10, c: 1,  w: 12 },
    f_tax:   { r: 11, c: 1,  w: 12 },
    table:   { r: 12, c: 1,  w: 12 },
    totals:  { r: 13, c: 1,  w: 12 },
    pay:     { r: 14, c: 1,  w: 12 },
    footer1: { r: 15, c: 1,  w: 12 },
    footer2: { r: 16, c: 1,  w: 12 }
  };
  /* أسماء العناصر اللي بتظهر في المحرر، بنفس ترتيبها الافتراضي */
  const ELEMENTS = [
    ['logo', 'الشعار'], ['invno', 'رقم الفاتورة'], ['rule', 'خط فاصل'],
    ['header1', 'سطر الهيدر ١'], ['header2', 'سطر الهيدر ٢'],
    ['f_name', 'اسم العميلة'], ['f_phone', 'الموبايل'], ['f_addr', 'العنوان'],
    ['f_order', 'رقم الطلب'], ['f_date', 'التاريخ'], ['f_seller', 'البائع'], ['f_tax', 'الرقم الضريبي'],
    ['table', 'جدول الأصناف'], ['totals', 'الإجماليات'], ['pay', 'طريقة الدفع'],
    ['footer1', 'سطر الفوتر ١'], ['footer2', 'سطر الفوتر ٢']
  ];
  const FIELD_KEY = { f_name: 'name', f_phone: 'phone', f_addr: 'address', f_order: 'orderCode', f_date: 'date', f_seller: 'seller', f_tax: 'taxNo' };

  const DEFAULT = {
    size: 'a4',                 // a4 | 80
    logoMode: 'wordmark',       // wordmark | custom | none
    logo: '',
    logoSize: 110,
    header1: '',
    header2: '',
    footer1: 'رازميرا — لانجري وهوم وير',
    footer2: 'تغليف سري دايمًا',
    accent: '#C9A227',
    fontSize: 13,
    borders: 'light',
    seller: '',
    taxNo: '',
    columns: { qty: true, price: true, total: true },
    fields: { name: true, phone: true, address: true, orderCode: true, date: true, seller: false, taxNo: false },
    layout: DEF_LAYOUT
  };
  const FIELDS = [['name', 'اسم العميلة'], ['phone', 'الموبايل'], ['address', 'العنوان'], ['orderCode', 'رقم الطلب'], ['date', 'التاريخ'], ['seller', 'البائع'], ['taxNo', 'الرقم الضريبي']];
  const COLS = [['qty', 'الكمية'], ['price', 'السعر'], ['total', 'إجمالي السطر']];

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  function normalize(layout) {
    const out = {}, rows = {};
    Object.keys(layout || {}).sort((a, b) => (layout[a].r - layout[b].r) || (layout[a].c - layout[b].c)).forEach(id => {
      const src = layout[id] || {};
      const w = clamp(Number(src.w) || 12, 1, 12);
      const c = clamp(Number(src.c) || 1, 1, 13 - w);
      let r = Math.max(1, Number(src.r) || 1);
      for (;;) {
        const occ = rows[r] || [];
        if (!occ.some(o => c < o.c + o.w && o.c < c + w)) { rows[r] = occ.concat([{ c: c, w: w }]); break; }
        r++;
      }
      out[id] = { r: r, c: c, w: w, on: src.on !== false };
    });
    ELEMENTS.forEach(x => { if (!out[x[0]]) out[x[0]] = Object.assign({}, DEF_LAYOUT[x[0]], { on: true }); });
    return out;
  }
  function merge(d) {
    d = d || {};
    const out = Object.assign({}, DEFAULT, d);
    out.columns = Object.assign({}, DEFAULT.columns, d.columns || {});
    out.fields = Object.assign({}, DEFAULT.fields, d.fields || {});
    const lay = Object.assign({}, d.layout || {});
    /* تصميم قديم كان بيلغي الحقول بخانات fields — بنحوّلها لخانات العناصر */
    Object.keys(FIELD_KEY).forEach(id => {
      const k = FIELD_KEY[id];
      if (out.fields[k] === false) lay[id] = Object.assign({}, lay[id] || DEF_LAYOUT[id], { on: false });
    });
    out.layout = normalize(lay);
    return out;
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arNum = n => String(n == null ? '' : n).replace(/[0-9]/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);
  const money = n => Number(n || 0).toLocaleString('en-EG') + ' ج.م';
  const numF = n => Number(n || 0).toLocaleString('en-EG');
  const dateStr = v => { try { return new Date(v).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };

  /* كل عنصر بيتبني لوحده؛ لو رجع فاضي يبقى مش ظاهر */
  function parts(inv, d) {
    const P = {}, cols = d.columns, f = d.fields;
    P.logo = d.logoMode === 'custom' && d.logo
      ? '<img class="rzp-logo" src="' + esc(d.logo) + '" alt="" style="width:' + (Number(d.logoSize) || 110) + 'px">'
      : d.logoMode === 'wordmark'
        ? '<div class="rzp-word" style="font-size:' + Math.round((Number(d.logoSize) || 110) / (d.size === '80' ? 9 : 4.2)) + 'px">RAZMERA</div>' : '';
    P.invno = '<div class="rzp-inv"><b dir="ltr">' + esc(inv.num || '') + '</b></div>';
    P.rule = '<div class="rzp-rule"></div>';
    P.header1 = d.header1 ? '<div class="rzp-hline">' + esc(d.header1) + '</div>' : '';
    P.header2 = d.header2 ? '<div class="rzp-hline">' + esc(d.header2) + '</div>' : '';
    const row = (label, val) => val ? '<div class="rzp-row"><span>' + label + '</span><b>' + val + '</b></div>' : '';
    P.f_name = row('العميلة', inv.name ? esc(inv.name) : '');
    P.f_phone = row('الموبايل', inv.phone ? '<span dir="ltr">' + esc(inv.phone) + '</span>' : '');
    P.f_addr = row('العنوان', inv.address ? esc((inv.gov ? inv.gov + ' — ' : '') + inv.address) : '');
    P.f_order = row('رقم الطلب', inv.orderCode ? '<span dir="ltr">' + esc(inv.orderCode) + '</span>' : '');
    P.f_date = row('التاريخ', inv.createdAt ? dateStr(inv.createdAt) : '');
    P.f_seller = row('البائع', d.seller ? esc(d.seller) : '');
    P.f_tax = row('الرقم الضريبي', d.taxNo ? '<span dir="ltr">' + esc(d.taxNo) + '</span>' : '');
    P.table = '<table class="rzp-table"><thead><tr><th class="rzp-name">الصنف</th>' +
      (cols.qty ? '<th class="rzp-num">الكمية</th>' : '') + (cols.price ? '<th class="rzp-num">السعر</th>' : '') + (cols.total ? '<th class="rzp-num">الإجمالي</th>' : '') +
      '</tr></thead><tbody>' + (inv.items || []).map(it => '<tr><td class="rzp-name">' + esc(it.name) + '</td>' +
        (cols.qty ? '<td class="rzp-num">' + arNum(it.qty) + '</td>' : '') +
        (cols.price ? '<td class="rzp-num">' + numF(it.price) + '</td>' : '') +
        (cols.total ? '<td class="rzp-num">' + numF((Number(it.price) || 0) * (Number(it.qty) || 0)) + '</td>' : '') + '</tr>').join('') +
      '</tbody></table>';
    P.totals = '<div class="rzp-totals"><div class="rzp-row"><span>المجموع</span><b>' + money(inv.subtotal) + '</b></div>' +
      '<div class="rzp-row"><span>التوصيل</span><b>' + money(inv.delivery) + '</b></div>' +
      '<div class="rzp-row rzp-grand"><span>الإجمالي</span><b>' + money(inv.total) + '</b></div></div>';
    P.pay = '<div class="rzp-pay">طريقة الدفع: ' + esc(inv.payment || 'دفع عند الاستلام') + '</div>';
    P.footer1 = d.footer1 ? '<div class="rzp-foot">' + esc(d.footer1) + '</div>' : '';
    P.footer2 = d.footer2 ? '<div class="rzp-foot rzp-foot2">' + esc(d.footer2) + '</div>' : '';
    /* الحقول بتتشال لو صاحبها قفلها */
    if (!f.name) P.f_name = ''; if (!f.phone) P.f_phone = ''; if (!f.address) P.f_addr = '';
    if (!f.orderCode) P.f_order = ''; if (!f.date) P.f_date = ''; if (!f.seller) P.f_seller = ''; if (!f.taxNo) P.f_tax = '';
    return P;
  }

  function render(inv, design) {
    const d = merge(design);
    inv = inv || {};
    const P = parts(inv, d);
    const cls = 'rzp rzp-' + (d.size === '80' ? '80' : 'a4') + ' rzp-b-' + (d.borders || 'light');
    let out = '';
    ELEMENTS.forEach(x => {
      const id = x[0], pos = d.layout[id];
      if (!pos || pos.on === false || !P[id]) return;
      out += '<div class="rzp-el rzp-el-' + id + '" data-el="' + id + '" style="grid-column:' + pos.c + '/span ' + pos.w + ';grid-row:' + pos.r + '">' + P[id] + '</div>';
    });
    return '<div class="' + cls + '" data-size="' + (d.size === '80' ? '80' : 'a4') + '" style="--rzp-accent:' + esc(d.accent || '#C9A227') + ';font-size:' + (Number(d.fontSize) || 13) + 'px">' +
      '<div class="rzp-canvas">' + out + '</div></div>';
  }

  /* ستايل الورقة: نفس الشكل في المعاينة وفي الطباعة وفي صفحة الفاتورة */
  const CSS = `
.rzp{background:#fff;color:#1b1b1b;font-family:'Tajawal',sans-serif;line-height:1.7;direction:rtl;box-sizing:border-box}
.rzp-a4{width:100%;max-width:760px;padding:26px 28px;box-sizing:border-box}
.rzp-80{width:80mm;max-width:100%;padding:8mm 6mm;box-sizing:border-box}
.rzp-canvas{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:8px;row-gap:4px;align-items:start}
.rzp-el{min-width:0}
.rzp-el-rule{align-self:stretch}
.rzp-el-invno{text-align:left}
.rzp-logo{display:block;max-width:100%}
.rzp-word{font-family:'Marcellus',serif;letter-spacing:.1em;color:var(--rzp-accent);font-weight:700;line-height:1.2;white-space:nowrap}
.rzp-inv b{font-size:1.05em;letter-spacing:.04em;white-space:nowrap}
.rzp-rule{border-top:2px solid var(--rzp-accent);margin:2px 0}
.rzp-b-none .rzp-rule{border-top:1px solid #e2e2e2}
.rzp-b-strong .rzp-rule{border-top:3px solid var(--rzp-accent)}
.rzp-hline{font-size:.92em;color:#444}
.rzp-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:2px 0;font-size:.94em}
.rzp-row>span{color:#777;flex:0 0 auto;white-space:nowrap}
.rzp-row>b{font-weight:600;text-align:left;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.rzp-table{width:100%;border-collapse:collapse}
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
.rzp-foot{text-align:center;font-size:.8em;color:#777}
.rzp-foot2{font-size:.8em}
.rzp-80 .rzp-canvas{column-gap:4px;row-gap:2px}
.rzp-80 .rzp-table{table-layout:fixed;width:100%}
.rzp-80 .rzp-table th.rzp-name,.rzp-80 .rzp-table td.rzp-name{width:44%}
.rzp-80 .rzp-table th.rzp-num,.rzp-80 .rzp-table td.rzp-num{width:18.6%}
.rzp-80 .rzp-table td.rzp-num{overflow:hidden;text-overflow:ellipsis}
.rzp-80 .rzp-table th,.rzp-80 .rzp-table td{padding:4px 2px;font-size:.9em}
.rzp-80 .rzp-row{font-size:.88em}
.rzp-80 .rzp-inv b{font-size:.95em}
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
    } catch (e) { /* مش مشكلة */ }
  })();

  window.RZ_PRINT = { DEFAULT: DEFAULT, DEF_LAYOUT: DEF_LAYOUT, ELEMENTS: ELEMENTS, FIELDS: FIELDS, COLS: COLS, merge: merge, normalize: normalize, render: render, CSS: CSS };
})();
