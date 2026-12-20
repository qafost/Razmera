/* وحدة: sales (فاتورة مبيعات، شاشة Trade). sales/{id} = {no, lines[], subtotal, lineDiscount, couponCode, couponDiscount, discount, net, points,
   pay, split?, priceList, customerId?, customerName?, customerPhone?, box, notes, by, createdAt}
   الحفظ = batch واحد: sale + خصم مخزون + stockMoves + dailyStats + نقاط العميلة + كوبون + حركة خزنة. */
(function () {
  const U = ERP.ui, e = U.esc;
  const PAY = { cash: 'كاش', vodafone: 'فودافون كاش', instapay: 'إنستاباي', split: 'مقسّم' };
  let seqNo = 0;

  /* عمليات المخزون: لو وحدة المخزون جاهزة نستخدمها، وإلا نكتب الأساسي بنفسنا */
  function stockOps(line, ref) {
    const api = ERP.api.inventory;
    if (api && api.moveOps) return api.moveOps({ productId: line.id, variant: line.variant || null, qty: -line.qty, type: 'sale', ref });
    const sid = 'sm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return [
      { op: 'update', col: 'products', id: line.id, data: { stock: ERP.inc(-line.qty) } },
      { op: 'set', col: 'stockMoves', id: sid, data: { productId: line.id, variant: line.variant || null, qty: -line.qty, type: 'sale', ref } }
    ];
  }

  function receiptHtml(s) {
    const LOGO = new URL('assets/logo-wordmark.svg', location.href).href;
    const MARK = new URL('assets/logo-mark.svg', location.href).href;
    const money = n => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-EG');
    const rows = s.lines.map((l, i) => '<tr><td class="n">' + (i + 1) + '</td><td class="p">' + e(l.name) + (l.variant ? ' <span class="v">(' + e(l.variant) + ')</span>' : '') + '</td>' +
      '<td>' + l.qty + '</td><td>' + money(l.price) + '</td><td>' + (l.disc ? l.disc + '%' : '—') + '</td><td class="b">' + money(l.total) + '</td></tr>').join('');
    return '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>فاتورة ' + s.no + '</title><style>' +
      '*{box-sizing:border-box}' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#1b1830;background:#fff;margin:0;padding:18mm 16mm;font-size:13px;line-height:1.6}' +
      '.bar{position:fixed;top:10px;left:10px}' +
      '.bar button{font:inherit;background:#5b3df5;color:#fff;border:0;border-radius:8px;padding:9px 18px;cursor:pointer}' +
      'header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;border-bottom:2px solid #1b1830;padding-bottom:14px;margin-bottom:18px}' +
      '.logo{font-family:Georgia,"Times New Roman",serif;font-size:30px;letter-spacing:6px;color:#5b3df5;line-height:1}' +
      '.logo small{display:block;font-family:inherit;font-size:11px;letter-spacing:1px;color:#7a7590;margin-top:6px}' +
      '.meta{text-align:left;font-size:12px;color:#4a4560}' +
      '.meta h1{font-size:17px;margin:0 0 6px;color:#1b1830}' +
      '.meta b{color:#1b1830}' +
      '.who{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:16px}' +
      '.who div{flex:1;min-width:150px;background:#f6f5fb;border-radius:10px;padding:10px 12px}' +
      '.who span{display:block;font-size:11px;color:#7a7590;margin-bottom:2px}' +
      '.who b{font-size:13px;font-weight:600}' +
      'table{width:100%;border-collapse:collapse;margin-bottom:16px}' +
      'th{background:#1b1830;color:#fff;font-size:11.5px;font-weight:600;padding:9px 8px;text-align:center}' +
      'th:first-child{border-radius:0 8px 0 0}th:last-child{border-radius:8px 0 0 0}' +
      'td{padding:9px 8px;text-align:center;border-bottom:1px solid #e8e5f2}' +
      'td.p{text-align:right;font-weight:600}td.n{color:#7a7590;width:32px}td.b{font-weight:700}' +
      '.v{color:#7a7590;font-weight:400}' +
      '.sum{width:100%;margin:0;border-top:2px solid #1b1830;padding-top:6px}' +
      '.sum .r{display:flex;justify-content:space-between;align-items:baseline;padding:8px 10px;border-bottom:1px dashed #e8e5f2}' +
      '.sum .r span{color:#4a4560}.sum .r b{font-weight:600}' +
      '.sum .net{border:0;margin-top:8px;background:#f0ecff;border-radius:10px;padding:14px 12px}' +
      '.sum .net span{color:#3a3450;font-weight:600}.sum .net b{font-size:19px;color:#5b3df5}' +
      'footer{margin-top:26px;border-top:1px solid #e8e5f2;padding-top:12px;text-align:center;color:#7a7590;font-size:11.5px}' +
      'footer b{color:#5b3df5;letter-spacing:2px;font-family:Georgia,serif}' +
      '.logo-img{height:16mm;display:block}' +
      '.logo-img.mk{height:11mm;margin:0 auto 3mm;display:none}' +
      '@page a4{size:A4;margin:16mm}@page t{size:80mm 170mm;margin:0}' +
      'body.a4{page:a4}body.t{page:t}' +
      '@media print{.bar{display:none}}' +
      'body.t{padding:0 4mm;font-size:11px;line-height:1.45}' +
      'body.t header{display:block;border-bottom:1px dashed #1b1830;padding-bottom:2mm;margin-bottom:2mm;text-align:center}' +
      'body.t .logo-img{display:none}body.t .logo-img.mk{display:block}' +
      'body.t .meta{text-align:center;font-size:10.5px}body.t .meta h1{font-size:13px;margin:0 0 1mm}' +
      'body.t .who{display:block;margin-bottom:2mm}body.t .who div{background:none;padding:0;min-width:0;display:flex;justify-content:space-between;font-size:10.5px}' +
      'body.t .who span{margin:0;font-size:10.5px}body.t table{margin-bottom:2mm}' +
      'body.t thead{display:none}body.t td{border:0;padding:0.8mm 0;text-align:right;font-size:10.5px}' +
      'body.t td.n{display:none}body.t td.p{font-weight:600}body.t td.b{text-align:left;white-space:nowrap}' +
      'body.t tr{display:flex;justify-content:space-between;gap:2mm;border-bottom:1px dotted #ccc}' +
      'body.t .sum{width:100%}body.t .sum .r{border-bottom:0;padding:0.6mm 0;font-size:10.5px}' +
      'body.t .sum .net{padding:1.5mm 2mm;margin-top:1.5mm}body.t .sum .net b{font-size:14px}' +
      'body.t footer{margin-top:2mm;padding-top:2mm;border-top:1px dashed #1b1830;font-size:10px}' +
      '</style></head><body class="a4">' +
      '<div class="bar"><button onclick="window.__p(\'a4\')">طباعة A4</button> <button onclick="window.__p(\'t\')">طباعة 80mm</button></div>' +
      '<script>window.__p=function(m){document.body.className=m;setTimeout(function(){window.print()},60)}</script>' +
      '<header><img class="logo-img mk" src="' + MARK + '" alt="RAZMERA"><img class="logo-img" src="' + LOGO + '" alt="RAZMERA">' +
      '<div class="meta"><h1>فاتورة مبيعات</h1><div>رقم <b>' + s.no + '</b></div><div>' + U.date(s.createdAt, true) + '</div></div></header>' +
      '<div class="who"><div><span>العميلة</span><b>' + e(s.customerName || 'عميل نقدي') + '</b></div>' +
      '<div><span>طريقة الدفع</span><b>' + (PAY[s.pay] || s.pay || '—') + '</b></div>' +
      '<div><span>عدد الأصناف</span><b>' + s.lines.length + '</b></div></div>' +
      '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الخصم</th><th>الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="sum"><div class="r"><span>الإجمالي</span><b>' + money(s.subtotal) + ' ج.م</b></div>' +
      '<div class="r"><span>الخصم</span><b>' + money((s.lineDiscount || 0) + (s.couponDiscount || 0)) + ' ج.م</b></div>' +
      (s.points ? '<div class="r"><span>النقاط</span><b>' + s.points + '</b></div>' : '') +
      '<div class="r net"><span>الصافي</span><b>' + money(s.net) + ' ج.م</b></div></div>' +
      '<footer>شكرًا لتسوقك من <b>RAZMERA</b><br>فاتورة رقم ' + s.no + (s.notes ? ' · ' + e(s.notes) : '') + '</footer>' +
      '</body></html>';
  }

  ERP.register({
    id: 'sales', title: 'فاتورة مبيعات', perm: 'sales', rail: { label: 'مبيعات', icon: 'cart', order: 10 }, bar: [{ label: 'فاتورة مبيعات', order: 10 }], multi: true,
    async render(root, ctx) {
      const no = ++seqNo; ctx.setTitle('فاتورة ' + U.num(no));
      const st = { lines: [], cust: null, pay: 'cash', split: {}, list: 'retail', box: '', notes: '', coupon: null, saving: false };
      let products = [], settings = { priceLists: [], points: { earnPerEgp: 100 } }, offers = [], boxes = [];
      root.innerHTML = '<div class="m-sales"><div class="ms-entry"></div><aside class="ms-side"></aside>' +
        '<div class="ms-work"><div class="ms-tbl-card"><div class="ms-tbl-h"><h3>الأصناف</h3><span class="ms-tbl-count"></span></div><div class="ms-tbl-wrap"></div></div></div>' +
        '<footer class="ms-totals"></footer></div>';
      const $ = s => root.querySelector(s);
      try {
        products = (await ERP.data.list('products')).filter(p => !p.hidden);
        settings.priceLists = await ERP.api.settings.get('priceLists'); settings.points = await ERP.api.settings.get('points');
        if (ERP.api.marketing) offers = await ERP.api.marketing.activeOffers().catch(() => []);
        boxes = ERP.api.accounts && ERP.api.accounts.boxes ? await ERP.api.accounts.boxes().catch(() => []) : [];
      } catch (er) { console.error(er); }

      const pctOf = id => ((settings.priceLists.find(p => p.id === id) || {}).discountPct) || 0;
      const unitPrice = p => Math.round(p.price * (1 - pctOf(st.list) / 100) * 100) / 100;
      const prodOf = id => products.find(p => p.id === id) || {};
      const offerPct = p => offers.reduce((m, o) => ((o.scope === 'product' && o.targetId === p.id) || (o.scope === 'category' && o.targetId === p.category)) ? Math.max(m, Math.min(90, Number(o.pct) || 0)) : m, 0);   /* الأعمق خصمًا، نفس قاعدة المتجر */
      const lineTotal = l => Math.round(l.price * l.qty * (1 - (l.disc || 0) / 100) * 100) / 100;
      const calc = () => {
        let n = 0, sub = 0, net = 0;
        st.lines.forEach(l => { n += l.qty; sub += l.price * l.qty; net += lineTotal(l); });
        const lineDiscount = Math.round((sub - net) * 100) / 100;
        const couponDiscount = st.coupon ? Math.min(st.coupon.discount, net) : 0;
        const total = Math.round((net - couponDiscount) * 100) / 100;
        const per = Number(settings.points.earnPerEgp) || 100;
        return { n, sub, lineDiscount, couponDiscount, net: total, points: st.cust ? Math.floor(total / per) : 0 };
      };

      function drawSide() {
        $('.ms-side').innerHTML = '<h3>بيانات الفاتورة</h3>' +
          '<label>التاريخ<input readonly value="' + e(U.date(new Date(), true)) + '"></label>' +
          '<label>طريقة الدفع<select data-f="pay">' + Object.entries(PAY).map(([k, v]) => '<option value="' + k + '"' + (st.pay === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
          '<label>قائمة الأسعار<select data-f="list">' + settings.priceLists.map(p => '<option value="' + p.id + '"' + (st.list === p.id ? ' selected' : '') + '>' + e(p.label) + '</option>').join('') + '</select></label>' +
          '<label>الخزنة<select data-f="box"><option value="">تلقائي</option>' + (boxes.length ? boxes.map(b => '<option value="' + b.id + '"' + (st.box === b.id ? ' selected' : '') + '>' + e(b.name) + '</option>').join('') : '<option value="">الخزنة الرئيسية</option>') + '</select></label>' +
          '<label class="wide">كود خصم<div class="ms-inl"><input data-f="couponIn" dir="ltr" value="' + e(st.coupon ? st.coupon.code : '') + '"><button class="ms-ic" data-act="coupon">تطبيق</button></div></label>' +
          '<label class="wide">ملاحظات<textarea rows="2" data-f="notes">' + e(st.notes) + '</textarea></label>' +
          '<label class="chk wide"><input type="checkbox" data-f="wa"> ابعت الفاتورة على واتساب بعد الحفظ</label><p class="erp-muted wide">المخزن: الرئيسي · الموظف: ' + e(ERP.user.name) + '</p>';
      }
      function drawEntry() {
        $('.ms-entry').innerHTML = '<div class="ms-cust"><label>العميلة</label><div class="ms-inl"><input readonly data-act="pickc" value="' + e(st.cust ? st.cust.name + (st.cust.type === 'wholesale' ? ' (جملة)' : '') : '') + '" placeholder="اضغط لاختيار عميلة (اختياري)"><button class="ms-ic" data-act="pickc">+</button></div></div>' +
          '<div class="ms-prod"><label>المنتج <kbd>F9</kbd></label><div class="ms-inl"><input data-f="q" placeholder="اضغط لعرض كل المنتجات، أو اكتب الكود أو الاسم أو الماركة" autocomplete="off"></div><div class="ms-results" hidden></div></div>';
      }
      /* قائمة الإجراءات لما تدوس على سطر. غيّر المصفوفة دي بس لو الشكل اتغيّر */
      const ROW_ACTIONS = [
        { id: 'edit', label: 'تعديل', run: i => { const el = $('[data-q="' + i + '"]'); if (el) { el.focus(); el.select(); } } },
        { id: 'note', label: 'ملاحظة', run: i => { const el = $('[data-n="' + i + '"]'); if (el) el.focus(); } },
        { id: 'delete', label: 'حذف', danger: true, run: i => { st.lines.splice(i, 1); st.coupon = null; redraw(); } }
      ];
      function closeMenu() { const m = $('.ms-menu'); if (m) m.remove(); }
      function openMenu(i, tr) {
        closeMenu();
        const m = document.createElement('div'); m.className = 'ms-menu';
        m.innerHTML = ROW_ACTIONS.map(a => '<button class="' + (a.danger ? 'dg' : '') + '" data-ra="' + a.id + '" data-i="' + i + '">' + a.label + '</button>').join('');
        root.appendChild(m);
        const r = tr.getBoundingClientRect(), mw = m.offsetWidth;
        let left = r.left + r.width / 2 - mw / 2; left = Math.max(6, Math.min(left, window.innerWidth - mw - 6));
        m.style.left = left + 'px'; m.style.top = Math.min(r.bottom - 4, window.innerHeight - m.offsetHeight - 6) + 'px';
      }
      function drawRows() {
        closeMenu();
        const w = $('.ms-tbl-wrap');
        w.innerHTML = '<table class="ms-tbl"><thead><tr><th>الكمية</th><th>المنتج</th><th>صورة</th><th>السعر</th><th>خصم %</th><th>الإجمالي</th><th>ملاحظات</th><th>المخزون</th><th>تنبيه</th></tr></thead><tbody>' +
          st.lines.map((l, i) => { const p = prodOf(l.id), tracked = typeof p.stock === 'number', over = tracked && l.qty > p.stock;
            return '<tr data-row="' + i + '"><td><input class="qt" type="number" inputmode="numeric" min="1" step="1" value="' + l.qty + '" data-q="' + i + '"></td>' +
              '<td>' + e(l.name) + (l.variant ? ' <small>(' + e(l.variant) + ')</small>' : '') + '<small class="ms-unit">' + e(l.unit || 'قطعة') + '</small></td>' +
              '<td>' + RZ.img.html(p.image, { w: 34, h: 34, size: 'thumb' }) + '</td>' +
              '<td>' + U.num(l.price) + '</td><td><input type="number" min="0" max="100" value="' + (l.disc || 0) + '" data-d="' + i + '"></td>' +
              '<td class="tot"><b>' + U.num(lineTotal(l)) + '</b></td><td><input class="nt" value="' + e(l.note || '') + '" data-n="' + i + '" placeholder="ملاحظة"></td>' +
              '<td>' + (tracked ? U.num(p.stock) : '-') + '</td><td>' + (over ? '<span class="ms-warn">أكتر من المخزون</span>' : tracked && p.stock <= (p.minStock || 3) ? '<span class="ms-warn">مخزون قليل</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
          (st.lines.length ? '' : '<div class="ms-empty"><span class="ms-empty-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h9l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path d="M14 2v5h5"/><path d="M8.5 13h7M8.5 17h4"/></svg></span><b>الفاتورة فاضية</b><span>دوّري على منتج فوق، أو اضغطي <kbd>F9</kbd> — وهيتضاف هنا.</span></div>');
        const cnt = $('.ms-tbl-count');
        if (cnt) cnt.textContent = st.lines.length ? (U.num(st.lines.reduce((n, l) => n + l.qty, 0)) + ' قطعة · ' + U.num(st.lines.length) + ' صنف · اسحب الصف ترتّب') : 'لسه مفيش أصناف';
        /* سحب الصف بترتيب تاني (ترتيب محلي بس — بيتحفظ مع الفاتورة زي ما هو) */
        U.dragSort(w.querySelector('.ms-tbl tbody'), {
          onMove(f, t) {
            const x = st.lines.splice(f, 1)[0];
            st.lines.splice(t, 0, x);
            st.coupon = null;
            drawRows(); drawTotals();
          }
        });
      }
      function drawTotals() {
        const c = calc();
        $('.ms-totals').innerHTML = '<div class="t"><span>العدد</span><b>' + U.num(c.n) + '</b></div><div class="t"><span>الإجمالي</span><b>' + U.num(c.sub) + '</b></div><div class="t"><span>الخصم</span><b>' + U.num(c.lineDiscount + c.couponDiscount) + '</b></div><div class="t"><span>النقاط</span><b>' + U.num(c.points) + '</b></div>' +
          '<div class="net"><span>الصافي</span><b>' + U.money(c.net) + '</b></div><button class="save" data-act="save">حفظ <kbd>F2</kbd></button>';
      }
      /* الرسم بيعيد بناء الجدول فبيمسح التركيز. بناخد علامة العنصر المركز قبل الرسم ونرجّعها بعده */
      function focusKey(el) {
        if (!el || !el.dataset) return '';
        if (el.dataset.f === 'q') return 'q';
        if (el.dataset.q !== undefined) return 'qty:' + el.dataset.q;
        if (el.dataset.d !== undefined) return 'disc:' + el.dataset.d;
        if (el.dataset.n !== undefined) return 'note:' + el.dataset.n;
        return '';
      }
      function restoreFocus(k) {
        if (!k) return;
        const [t, i] = k.split(':');
        let el = null;
        if (t === 'q') el = $('[data-f="q"]');
        else if (t === 'qty') el = $('[data-q="' + i + '"]');
        else if (t === 'disc') el = $('[data-d="' + i + '"]');
        else if (t === 'note') el = $('[data-n="' + i + '"]');
        if (!el) return;
        skipOpen = true;
        el.focus();
        try { if (t === 'qty') el.select(); else el.setSelectionRange(el.value.length, el.value.length); } catch (_) {}
        skipOpen = false;
      }
      const redraw = () => { const k = focusKey(document.activeElement); drawRows(); drawTotals(); restoreFocus(k); };

      /* سير الكيبورد: بعد الإضافة المؤشر يروح لكمية السطر ويحدد الرقم، Enter يرجّع للبحث والقائمة مقفولة */
      let skipOpen = false;
      function focusQty(i) { const el = $('[data-q="' + i + '"]'); if (el) { el.focus(); el.select(); const tr = el.closest('tr'); if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); } }
      function focusSearch() { const q = $('[data-f="q"]'); if (!q) return; skipOpen = true; q.focus(); skipOpen = false; const r = $('.ms-results'); if (r) r.hidden = true; }
      async function addProduct(id, variant) {
        const p = prodOf(id); if (!p.id) return;
        if (!variant && Array.isArray(p.variants) && p.variants.length) {
          const box = document.createElement('div'); box.innerHTML = p.variants.map(v => '<button class="erp-btn" data-v="' + e(v.label || v.key) + '" style="margin:4px">' + e(v.label || v.key) + (typeof v.stock === 'number' ? ' (' + U.num(v.stock) + ')' : '') + '</button>').join('');
          const m = U.modal({ title: 'اختار المقاس/اللون', body: box, actions: [{ label: 'إلغاء' }] });
          box.onclick = ev => { const b = ev.target.closest('[data-v]'); if (b) { m.close(); addProduct(id, b.dataset.v); } };
          return;
        }
        const ex = st.lines.find(l => l.id === id && (l.variant || '') === (variant || ''));
        const vr = variant && Array.isArray(p.variants) ? p.variants.find(v => (v.label || v.key) === variant) : null;
        const stock = vr && typeof vr.stock === 'number' ? vr.stock : (typeof p.stock === 'number' ? p.stock : null);
        const inInv = ex ? ex.qty : 0;
        if (stock !== null && inInv + 1 > stock) {
          const ok = await new Promise(res => {
            U.modal({ title: stock <= 0 ? 'المنتج خلصان من المخزون' : 'الكمية هتعدّي المخزون',
              body: '<p><b>' + e(p.name) + (variant ? ' (' + e(variant) + ')' : '') + '</b><br>المخزون دلوقتي: <b>' + U.num(stock) + '</b>' + (inInv ? ' · في الفاتورة: <b>' + U.num(inInv) + '</b>' : '') + '<br>لو أضفته المخزون هيبقى بالسالب.</p>',
              actions: [{ label: 'ألغِ', onClick: () => res(false) }, { label: 'أضيفه', primary: true, onClick: () => res(true) }] });
          });
          if (!ok) { focusSearch(); return; }
        }
        if (ex) ex.qty++; else st.lines.push({ id, name: p.name, variant: variant || null, qty: 1, unit: p.unit || 'قطعة', price: unitPrice(p), basePrice: p.price, disc: offerPct(p), note: '' });
        redraw();
        const qEl = $('[data-f="q"]'); if (qEl) qEl.value = '';
        focusQty(st.lines.indexOf(ex || st.lines[st.lines.length - 1]));
      }
      /* البحث: الكود/الباركود تطابق تام أو بادئة، وباقي الحقول (الاسم، الماركة، القسم، أي نص) بالاحتواء */
      const CODE_KEYS = ['code', 'sku', 'barcode', 'id'];
      const textOf = p => Object.keys(p).filter(k => k !== 'image' && k !== 'images' && typeof p[k] !== 'object' || k === 'tags').map(k => Array.isArray(p[k]) ? p[k].join(' ') : String(p[k])).join(' ').toLowerCase();
      function match(q) {
        q = q.trim().toLowerCase();
        if (!q) return products.slice(0, 300);
        const exact = [], prefix = [], other = [];
        products.forEach(p => {
          const codes = CODE_KEYS.map(k => String(p[k] == null ? '' : p[k]).toLowerCase()).filter(Boolean);
          if (codes.includes(q)) exact.push(p);
          else if (codes.some(c => c.startsWith(q))) prefix.push(p);
          else if (textOf(p).includes(q)) other.push(p);
        });
        return exact.concat(prefix, other);
      }
      function search(q, open) {
        const box = $('.ms-results'), list = match(q);
        box.hidden = false;
        box.innerHTML = list.slice(0, 300).map(p => '<button class="ms-res" data-add="' + p.id + '">' + RZ.img.html(p.image, { w: 28, h: 28, size: 'thumb' }) + '<code>' + e(p.code || p.sku || p.barcode || p.id) + '</code><b>' + e(p.name) + '</b>' + '<span>' + (typeof p.stock === 'number' ? 'مخزون ' + U.num(p.stock) : '') + '</span><span>' + U.money(unitPrice(p)) + '</span></button>').join('') || '<div class="ms-res"><span>مفيش منتج مطابق</span></div>';
        return list;
      }
      const reprice = () => { st.lines.forEach(l => { const p = prodOf(l.id); if (p.id) l.price = unitPrice(p); }); if (st.coupon) st.coupon = null; };

      /* مودال الحفظ: حفظ / حفظ وطباعة / إلغاء — إلغاء يقفل المودال بس والفاتورة زي ما هي */
      function askSave() {
        if (st.saving) return;
        if (!st.lines.length) return U.toast('الفاتورة فاضية');
        const c = calc();
        const box = document.createElement('div');
        box.className = 'ms-save-sum';
        box.innerHTML = '<div class="r"><span>الأصناف</span><b>' + U.num(st.lines.length) + '</b></div>' +
          '<div class="r"><span>العميلة</span><b>' + e(st.cust ? st.cust.name : 'عميل نقدي') + '</b></div>' +
          '<div class="r"><span>الدفع</span><b>' + e(PAY[st.pay] || st.pay) + '</b></div>' +
          '<div class="r net"><span>الصافي</span><b>' + U.money(c.net) + '</b></div>';
        U.modal({ title: 'حفظ الفاتورة', body: box, actions: [
          { label: 'إلغاء' },
          { label: 'حفظ وطباعة', onClick: () => { setTimeout(() => save(true), 0); return false; } },
          { label: 'حفظ', primary: true, onClick: () => { setTimeout(() => save(false), 0); return false; } }
        ] });
      }
      async function save(printAfter) {
        if (st.saving) return;
        if (!st.lines.length) return U.toast('الفاتورة فاضية');
        const c = calc();
        let split = null;
        if (st.pay === 'split') {
          split = { cash: +st.split.cash || 0, vodafone: +st.split.vodafone || 0, instapay: +st.split.instapay || 0 };
          if (Math.abs(split.cash + split.vodafone + split.instapay - c.net) > 0.01) return splitDialog(c.net);
        }
        const over = st.lines.filter(l => { const p = prodOf(l.id); return typeof p.stock === 'number' && l.qty > p.stock; });
        if (over.length && !(await U.confirm('في أصناف أكتر من المخزون (' + over.map(l => l.name).join('، ') + '). تكمّل؟'))) return;
        st.saving = true;
        try {
          const now = Date.now(), day = U.dayKey();
          const lines = st.lines.map(l => ({ id: l.id, name: l.name, variant: l.variant, qty: l.qty, unit: l.unit, price: l.price, disc: l.disc || 0, total: lineTotal(l), note: l.note || '' }));
          let sale = null, id = null;
          /* لو اليومية اتقفلت قبل كده والكاشير لسه بيبيع: البيعة بتعدي عادي،
             واليوم بيتعلّم إنه اتفتح تاني مع صاحب الحركة — من غير ما نوقف البيع. */
          let dayDoc = null;
          try { dayDoc = await ERP.data.get('dailyStats', day); } catch (e) { /* */ }
          const wasClosed = !!(dayDoc && dayDoc.closed);
          await ERP.data.batchWithNo('sales', n => {
            id = 'S' + n;
            sale = { no: n, lines, subtotal: Math.round(c.sub * 100) / 100, lineDiscount: c.lineDiscount, couponCode: st.coupon ? st.coupon.code : null, couponDiscount: c.couponDiscount, discount: c.lineDiscount + c.couponDiscount, net: c.net, points: c.points, pay: st.pay, split, priceList: st.list, customerId: st.cust ? st.cust.id : null, customerName: st.cust ? st.cust.name : null, customerPhone: st.cust ? st.cust.phone || null : null, box: st.box, notes: st.notes, status: 'done', createdAt: now };
            const ops = [{ op: 'set', col: 'sales', id, data: sale }];
            lines.forEach(l => ops.push(...stockOps(l, id)));
            const stats = { salesCount: ERP.inc(1), salesTotal: ERP.inc(c.net), salesDiscount: ERP.inc(sale.discount) };
            if (st.pay === 'split') { stats.pay_cash = ERP.inc(split.cash); stats.pay_vodafone = ERP.inc(split.vodafone); stats.pay_instapay = ERP.inc(split.instapay); } else stats['pay_' + st.pay] = ERP.inc(c.net);
            lines.forEach(l => { stats['units_' + l.id] = ERP.inc((stats['units_' + l.id] ? stats['units_' + l.id].__inc : 0) + l.qty); stats['rev_' + l.id] = ERP.inc((stats['rev_' + l.id] ? stats['rev_' + l.id].__inc : 0) + l.total); });
            if (wasClosed) { stats.closed = false; stats.reopenedAt = now; stats.reopenedBy = (ERP.user && ERP.user.email) || ''; stats.reopenCount = ERP.inc(1); }
            ops.push({ op: 'update', col: 'dailyStats', id: day, data: stats });
            if (st.cust) ops.push(...(ERP.api.customers ? ERP.api.customers.purchaseOps({ id: st.cust.id, net: c.net, points: c.points }) : []));
            if (st.coupon && ERP.api.marketing) ops.push(...ERP.api.marketing.useOps(st.coupon.code));
            if (ERP.api.accounts && ERP.api.accounts.cashOp) {
              if (st.pay === 'split') { if (split.cash) ops.push(...ERP.api.accounts.cashOp({ box: st.box || 'cash', amount: split.cash, type: 'sale', ref: id })); }
              else ops.push(...ERP.api.accounts.cashOp({ box: st.box || st.pay, amount: c.net, type: 'sale', ref: id }));
            }
            return ops;
          });
          sale.id = id;
          lines.forEach(l => { const p = prodOf(l.id); if (typeof p.stock === 'number') p.stock -= l.qty; });
          ERP.events.emit('sale:saved', { sale });
          afterSave(sale, printAfter);
          if (wasClosed) U.toast('اليومية كانت مقفولة — اتفتحت تاني عشان البيعة دي');
        } catch (er) { console.error(er); U.toast('الحفظ فشل: ' + (er.code === 'permission-denied' ? 'مفيش صلاحية (القواعد لسه ما اتنشرتش؟)' : 'راجع النت وجرّب تاني')); }
        st.saving = false;
      }
      function afterSave(sale, printAfter) {
        const wa = $('[data-f="wa"]').checked;
        const box = document.createElement('div');
        box.innerHTML = '<p>اتحفظت فاتورة رقم <b>' + U.num(sale.no) + '</b> بإجمالي <b>' + U.money(sale.net) + '</b>.</p>';
        U.modal({ title: 'تم الحفظ', body: box, actions: [
          { label: 'طباعة الإيصال', onClick: () => { const w = window.open('', '_blank'); if (w) { w.document.write(receiptHtml(sale)); w.document.close(); } return false; } },
          ...(sale.customerPhone ? [{ label: 'واتساب للعميلة', onClick: () => { const t = 'فاتورتك من رازميرا رقم ' + sale.no + '\nالإجمالي: ' + sale.net + ' ج.م\nشكرًا لتسوقك معانا'; window.open(ERP.api.customers.waLink(sale.customerPhone, t), '_blank', 'noopener'); return false; } }] : []),
          { label: 'فاتورة جديدة', primary: true, onClick: () => { ERP.open('sales', null, true); ctx.close(); } }] });
        if (printAfter) { const pw = window.open('', '_blank'); if (pw) { pw.document.write(receiptHtml(sale)); pw.document.close(); } }
        if (wa && sale.customerPhone) window.open(ERP.api.customers.waLink(sale.customerPhone, 'فاتورتك من رازميرا رقم ' + sale.no + '\nالإجمالي: ' + sale.net + ' ج.م'), '_blank', 'noopener');
        st.lines = []; st.coupon = null; redraw(); drawSide();
      }
      function splitDialog(net) {
        const f = document.createElement('div');
        f.innerHTML = '<p>الصافي ' + U.money(net) + '. وزّعي المبلغ:</p><div class="erp-row"><label>كاش<input type="number" min="0" id="sp-cash" value="' + (st.split.cash || '') + '"></label><label>فودافون كاش<input type="number" min="0" id="sp-voda" value="' + (st.split.vodafone || '') + '"></label><label>إنستاباي<input type="number" min="0" id="sp-insta" value="' + (st.split.instapay || '') + '"></label></div>';
        U.modal({ title: 'دفع مقسّم', body: f, actions: [{ label: 'إلغاء' }, { label: 'تأكيد', primary: true, onClick: () => {
          const s = { cash: +f.querySelector('#sp-cash').value || 0, vodafone: +f.querySelector('#sp-voda').value || 0, instapay: +f.querySelector('#sp-insta').value || 0 };
          if (Math.abs(s.cash + s.vodafone + s.instapay - net) > 0.01) { U.toast('المجموع لازم يساوي ' + net); return false; }
          st.split = s; setTimeout(save, 0);
        } }] });
      }

      root.addEventListener('click', async ev => {
        const t = ev.target;
        const add = t.closest('[data-add]'); if (add) { addProduct(add.dataset.add); $('.ms-results').hidden = true; const q = $('[data-f="q"]'); q.value = ''; return; }
        const a = t.closest('[data-act]');
        if (a) {
          const act = a.dataset.act;
          if (act === 'save') askSave();
          if (act === 'pickc') ERP.api.customers && ERP.api.customers.pick(c => { st.cust = c; if (c && c.type === 'wholesale' && settings.priceLists.find(p => p.id === 'wholesale')) st.list = 'wholesale'; reprice(); drawEntry(); drawSide(); redraw(); });
          if (act === 'coupon') {
            const code = $('[data-f="couponIn"]').value;
            if (!ERP.api.marketing) return U.toast('الكوبونات لسه ما اتفعّلتش');
            const subtotal = calc().sub - calc().lineDiscount;
            const r = await ERP.api.marketing.applyCoupon(code, { subtotal }); st.coupon = r.ok ? { code: r.code, discount: r.discount } : null; U.toast(r.msg); drawTotals();
          }
          return;
        }
        const ra = t.closest('[data-ra]');
        if (ra) { const act = ROW_ACTIONS.find(a => a.id === ra.dataset.ra), i = +ra.dataset.i; closeMenu(); if (act) act.run(i); return; }
        if (!t.closest('.ms-menu')) closeMenu();
      });
      root.addEventListener('input', ev => {
        const t = ev.target;
        if (t.dataset.f === 'q') search(t.value);
        if (t.dataset.d !== undefined) { st.lines[+t.dataset.d].disc = Math.max(0, Math.min(100, +t.value || 0)); drawTotals(); const tot = t.closest('tr').querySelector('.tot'); if (tot) tot.innerHTML = '<b>' + U.num(lineTotal(st.lines[+t.dataset.d])) + '</b>'; }
        if (t.dataset.q !== undefined) { const n = Math.floor(+t.value); if (n >= 1) { st.lines[+t.dataset.q].qty = n; st.coupon = null; drawTotals(); const tot = t.closest('tr').querySelector('.tot'); if (tot) tot.innerHTML = '<b>' + U.num(lineTotal(st.lines[+t.dataset.q])) + '</b>'; } }
        if (t.dataset.n !== undefined) st.lines[+t.dataset.n].note = t.value;
        if (t.dataset.f === 'notes') st.notes = t.value;
      });
      root.addEventListener('change', ev => {
        const f = ev.target.dataset.f;
        if (ev.target.dataset.q !== undefined) {
          if (ev.target === qtyDone) { qtyDone = null; return; }   /* اتظبطت في commitQty - متتنفذش تاني */
          const i = +ev.target.dataset.q, n = Math.floor(+ev.target.value); if (n >= 1) st.lines[i].qty = n; else st.lines.splice(i, 1); st.coupon = null; redraw(); return;
        }
        if (f === 'pay') { st.pay = ev.target.value; if (st.pay === 'split') splitDialog(calc().net); }
        if (f === 'list') { st.list = ev.target.value; reprice(); drawSide(); redraw(); }
        if (f === 'box') st.box = ev.target.value;
      });
      /* كليك يمين على سطر = قائمة الإجراءات (الكليك الشمال تحديد عادي) */
      root.addEventListener('contextmenu', ev => {
        const tr = ev.target.closest && ev.target.closest('tr[data-row]'); if (!tr) return;
        ev.preventDefault(); openMenu(+tr.dataset.row, tr);
      });
      root.addEventListener('focusin', ev => { if (ev.target.dataset.f === 'q' && !skipOpen) search(ev.target.value); });
      root.addEventListener('click', ev => { if (ev.target.dataset.f === 'q') search(ev.target.value); });
      document.addEventListener('click', ev => { if (!root.isConnected) return; const r = $('.ms-results'); if (r && !r.hidden && !ev.target.closest('.ms-prod')) r.hidden = true; });
      const isEnter = ev => ev.key === 'Enter' || ev.code === 'Enter' || ev.code === 'NumpadEnter' || ev.keyCode === 13;
      /* تثبيت الكمية ورجوع المؤشر للبحث (القايمة مقفولة). بتتنادى من keydown وkeyup احتياطي */
      let qtyDone = null;
      function commitQty(el) {
        const i = +el.dataset.q, n = Math.floor(+el.value);
        if (st.lines[i]) { if (n >= 1) st.lines[i].qty = n; else st.lines.splice(i, 1); }
        st.coupon = null; qtyDone = el; redraw(); focusSearch();
        setTimeout(focusSearch, 0);   // لو حاجة سحبت التركيز بعد الرسم
        setTimeout(focusSearch, 60);
      }
      let enterDownOn = null;
      root.addEventListener('keydown', ev => { enterDownOn = isEnter(ev) ? ev.target : null; }, true);
      root.addEventListener('keyup', ev => {
        /* احتياطي: لو الكيدوان اتبلع، وEnter اتضغط على نفس خانة الكمية وهي لسه موجودة */
        if (isEnter(ev) && enterDownOn && enterDownOn === ev.target && ev.target.isConnected && ev.target.dataset.q !== undefined) commitQty(ev.target);
        enterDownOn = null;
      });
      root.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') { const r = $('.ms-results'); if (r) r.hidden = true; closeMenu(); }
        if (isEnter(ev) && ev.target.dataset && ev.target.dataset.q !== undefined) { ev.preventDefault(); commitQty(ev.target); return; }
        if (ev.key === 'Enter' && ev.target.dataset.f === 'q') { const l = match(ev.target.value); if (l.length && ev.target.value.trim()) { addProduct(l[0].id); ev.target.value = ''; $('.ms-results').hidden = true; } }
      });
      document.addEventListener('keydown', ev => {
        if (root.hidden || !root.isConnected) return;
        if (ev.key === 'F9') { ev.preventDefault(); const q = $('[data-f="q"]'); q && q.focus(); }
        if (ev.key === 'F2') { ev.preventDefault(); askSave(); }
      });
      drawSide(); drawEntry(); redraw();
      setTimeout(() => { const q = $('[data-f="q"]'); q && q.focus(); }, 50);
    }
  });
})();
