/* وحدة: invoices — فواتير المتجر (طلبات الموقع + فواتير يدوية).
   كل فاتورة بتاخد رقم من counters/invoices ونسخة عامة في invoices_public/{token}
   عشان العميلة تفتحها من غير تسجيل دخول (invoice.html?t=token).
   الطباعة بتطبع كارت الفاتورة بس. */
(function () {
  const ts = x => { const d = x && x.toDate ? x.toDate() : new Date(x); const n = d.getTime(); return isNaN(n) ? 0 : n; };
  const localPh = raw => { const d = String(raw || '').replace(/\D/g, ''); return d.length >= 10 ? '0' + d.slice(-10) : d; };
  const waLink = raw => {
    let d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.charAt(0) === '0') d = '20' + d.slice(1);
    else if (d.indexOf('20') !== 0 && d.length <= 10) d = '20' + d;
    return 'https://wa.me/' + d;
  };
  const newToken = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); };
  const invUrl = inv => location.origin + location.pathname.replace(/erp\.html$/, '') + 'invoice.html?t=' + inv.token;

  let api = null;   // بيفتح فاتورة جاهزة من شاشة الطلبات
  ERP.register({
    id: 'invoices', title: 'فواتير المتجر', perm: 'orders.view', rail: { label: 'فواتير المتجر', icon: 'receipt', order: 26 },
    onParams(pane, p) { if (api && p && p.fromOrder) api.fromOrder(p.fromOrder); },
    async render(root, ctx) {
      const U = ERP.ui, e = U.esc;
      root.innerHTML = '<div class="m-invoices erp-page"><div id="iv-body"><p class="erp-muted">بتحمّل…</p></div></div>';
      const body = root.querySelector('#iv-body');
      let list = [], q = '', site = {}, view = 'list', cur = null, items = [], denied = false;

      async function load(force) {
        try { list = await ERP.data.list('invoices', { force: !!force, max: 400 }); denied = false; }
        catch (err) { list = []; denied = true; }
        list.sort((a, b) => ts(b.createdAt) - ts(a.createdAt));
        try { site = (await ERP.data.get('settings', 'site')) || {}; } catch (err) { site = {}; }
      }

      /* ---------- كارت الفاتورة (نفس شكل صفحة الفاتورة اللي العميلة بتشوفها) ---------- */
      function card(inv) {
        const wa = String(site.whatsapp || '201550218946');
        const money = n => U.money(n);
        return '<div class="iv-sheet">' +
          '<div class="iv-head"><div class="iv-brand">رازميرا<span>لانجري وهوم وير</span></div>' +
          '<div class="iv-num"><b dir="ltr">' + e(inv.num) + '</b><span>' + U.date(inv.createdAt) + '</span></div></div>' +
          '<div class="iv-meta"><b>العميلة:</b> ' + e(inv.name || '—') + (inv.phone ? ' · <span dir="ltr">' + e(inv.phone) + '</span>' : '') +
            (inv.address ? '<br><b>العنوان:</b> ' + e((inv.gov ? inv.gov + ' — ' : '') + inv.address) : '') +
            '<br><b>طريقة الدفع:</b> دفع عند الاستلام' + (inv.orderCode ? '<br><b>رقم الطلب:</b> <span dir="ltr">' + e(inv.orderCode) + '</span>' : '') + '</div>' +
          '<table class="iv-table"><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' +
          (inv.items || []).map(it => '<tr><td>' + e(it.name) + '</td><td>' + U.num(it.qty) + '</td><td dir="ltr">' + U.num(it.price) + '</td><td dir="ltr">' + U.num((Number(it.price) || 0) * (Number(it.qty) || 0)) + '</td></tr>').join('') +
          '</tbody></table>' +
          '<div class="iv-totals"><div class="row"><span>المجموع</span><span>' + money(inv.subtotal) + '</span></div>' +
            '<div class="row"><span>التوصيل</span><span>' + money(inv.delivery) + '</span></div>' +
            '<div class="row grand"><span>الإجمالي</span><span>' + money(inv.total) + '</span></div></div>' +
          '<div class="iv-foot">رازميرا · لانجري وهوم وير · واتساب <span dir="ltr">+' + e(wa) + '</span> · تغليف سري دايمًا</div></div>';
      }

      /* ---------- مزامنة النسخ العامة (مرة واحدة للطلبات والفواتير القديمة) ----------
         المتجر بيقرا orders_public/{code} للتتبع و invoices_public/{token} للفاتورة.
         الطلبات والفواتير القديمة اتكتبت أيام الأدمن، فبنتأكد إن كل واحدة ليها نسخة عامة. */
      async function backfill() {
        const ok = await U.confirm('مزامنة كل الطلبات والفواتير للنسخ العامة؟ بتكتب نسخة لكل طلب وفاتورة — مش بتمسح حاجة.', 'ابدأي');
        if (!ok) return;
        const btn = body.querySelector('#iv-backfill'); btn.disabled = true; btn.textContent = 'بتزامن…';
        let n = 0, f = 0;
        let orders = [];
        try { orders = await ERP.data.list('orders', { force: true, max: 1000 }); } catch (err) { orders = []; }
        for (const o of orders) {
          try {
            await ERP.data.save('orders_public', o.id, { code: o.code || o.id, createdAt: o.createdAt, status: o.status,
              items: (o.items || []).map(it => ({ name: it.name, price: it.price, qty: it.qty })),
              subtotal: o.subtotal, delivery: o.delivery != null ? o.delivery : 0, total: o.total });
            n++;
          } catch (err) { f++; }
        }
        for (const inv of list.slice()) {
          try {
            let token = inv.token;
            if (!token) { token = newToken(); await ERP.data.save('invoices', inv.num, { token: token }); inv.token = token; }
            await ERP.data.save('invoices_public', token, inv);
            n++;
          } catch (err) { f++; }
        }
        btn.disabled = false; btn.textContent = 'مزامنة النسخ العامة';
        U.toast(f ? ('اتزامن ' + U.num(n) + ' وفشل ' + U.num(f)) : ('اتزامن ' + U.num(n) + ' ✓'));
      }

      /* ---------- القايمة ---------- */
      function drawList() {
        if (denied) { body.innerHTML = '<div class="erp-card"><p class="erp-muted">مقدرتش أقرا الفواتير.</p></div>'; return; }
        const needle = q.trim().toLowerCase();
        const rows = list.filter(i => !needle || ((i.num || '') + ' ' + (i.name || '') + ' ' + (i.phone || '') + ' ' + localPh(i.phone) + ' ' + (i.orderCode || '')).toLowerCase().includes(needle));
        const total = rows.reduce((t, i) => t + (Number(i.total) || 0), 0);
        body.innerHTML = '<div class="iv-top iv-searchrow"><label>بحث (رقم / اسم / موبايل / طلب)<input id="iv-q" value="' + e(q) + '" placeholder="اكتبي للبحث"></label>' +
          '<button class="erp-btn primary" id="iv-new">فاتورة جديدة</button><button class="erp-btn" id="iv-ref">تحديث</button>' +
          '<button class="erp-btn" id="iv-backfill" title="مرة واحدة: نسخة عامة لكل طلب وفاتورة قديمة">مزامنة النسخ العامة</button></div>' +
          '<p class="erp-muted iv-hint">' + U.num(rows.length) + ' فاتورة · بإجمالي ' + U.money(total) + '. الفاتورة بتتزامن تلقائيًا مع نسخة عامة تبعتها للعميلة على واتساب.</p>' +
          '<div class="erp-card iv-scroll"><table class="erp-table"><thead><tr><th>الرقم</th><th>العميلة</th><th>الموبايل</th><th>التاريخ</th><th>الطلب</th><th>الإجمالي</th><th></th></tr></thead><tbody>' +
          (rows.length ? rows.map(i => '<tr><td><b dir="ltr">' + e(i.num) + '</b></td><td>' + e(i.name || '—') + '</td>' +
            '<td dir="ltr">' + (i.phone ? e(localPh(i.phone)) : '—') + '</td><td>' + U.date(i.createdAt) + '</td>' +
            '<td dir="ltr">' + (i.orderCode ? e(i.orderCode) : '—') + '</td><td>' + U.money(i.total) + '</td>' +
            '<td class="iv-acts"><button class="erp-btn" data-iv-open="' + e(i.num) + '">فتح</button>' +
            (i.phone ? '<a class="erp-btn" href="' + e(waLink(i.phone)) + '" target="_blank" rel="noopener">واتساب</a>' : '') + '</td></tr>').join('')
            : '<tr><td colspan="7" class="erp-muted">' + (list.length ? 'مفيش نتايج للبحث.' : 'لسه مفيش فواتير. اضغطي «فاتورة جديدة» أو حوّلي طلب من شاشة الطلبات.') + '</td></tr>') +
          '</tbody></table></div>';
        body.querySelector('#iv-ref').onclick = async () => { await load(true); drawList(); U.toast('اتحدّث'); };
        body.querySelector('#iv-new').onclick = () => { items = [{ name: '', qty: 1, price: '' }]; cur = null; view = 'form'; drawForm(); };
        body.querySelector('#iv-backfill').onclick = backfill;
        const qi = body.querySelector('#iv-q');
        qi.oninput = () => { q = qi.value; const p = qi.selectionStart; drawList(); const n = body.querySelector('#iv-q'); n.focus(); n.setSelectionRange(p, p); };
        body.querySelectorAll('[data-iv-open]').forEach(b => b.onclick = () => { cur = list.find(x => x.num === b.dataset.ivOpen); view = 'view'; drawView(); });
      }

      /* ---------- فاتورة جديدة / يدوية ---------- */
      function formData() {
        return {
          name: (body.querySelector('#iv-name') || {}).value || '',
          phone: (body.querySelector('#iv-phone') || {}).value || '',
          gov: (body.querySelector('#iv-gov') || {}).value || '',
          address: (body.querySelector('#iv-address') || {}).value || '',
          delivery: parseFloat((body.querySelector('#iv-delivery') || {}).value) || 0,
          orderCode: ((body.querySelector('#iv-ordercode') || {}).value || '').trim()
        };
      }
      function readItems() {
        items.forEach((it, i) => {
          const n = body.querySelector('[data-iname="' + i + '"]'), qq = body.querySelector('[data-iqty="' + i + '"]'), p = body.querySelector('[data-iprice="' + i + '"]');
          if (!n) return;
          it.name = n.value.trim(); it.qty = Math.max(1, parseInt(qq.value, 10) || 1); it.price = parseFloat(p.value) || 0;
        });
      }
      function draft() {
        readItems();
        const d = formData();
        const sub = items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
        return { num: 'مسودة', createdAt: new Date().toISOString(), name: d.name || '—', phone: d.phone, gov: d.gov, address: d.address,
          orderCode: d.orderCode, items: items.filter(it => it.name && it.price > 0), subtotal: sub, delivery: d.delivery, total: sub + d.delivery };
      }
      function refreshPreview() {
        const pv = body.querySelector('#iv-preview');
        if (!pv) return;
        const d = draft();
        pv.innerHTML = card(d);
        const sub = body.querySelector('#iv-sub'), tot = body.querySelector('#iv-total');
        if (sub) sub.textContent = U.money(d.subtotal);
        if (tot) tot.textContent = U.money(d.total);
      }
      function drawItems() {
        const box = body.querySelector('#iv-items');
        if (!box) return;
        box.innerHTML = items.map((it, i) => '<div class="iv-item"><input type="text" placeholder="اسم الصنف" data-iname="' + i + '" value="' + e(it.name) + '">' +
          '<input type="number" min="1" dir="ltr" data-iqty="' + i + '" value="' + it.qty + '">' +
          '<input type="number" min="0" dir="ltr" placeholder="السعر" data-iprice="' + i + '" value="' + (it.price === 0 ? '' : it.price) + '">' +
          '<button type="button" class="erp-btn iv-del" data-idel="' + i + '">×</button></div>').join('');
        box.querySelectorAll('input').forEach(inp => inp.oninput = refreshPreview);
        box.querySelectorAll('[data-idel]').forEach(b => b.onclick = () => { readItems(); items.splice(Number(b.dataset.idel), 1); if (!items.length) items = [{ name: '', qty: 1, price: '' }]; drawItems(); refreshPreview(); });
      }
      function drawForm(pre) {
        pre = pre || {};
        body.innerHTML = '<div class="iv-top"><button class="erp-btn" id="iv-back">← رجوع للفواتير</button></div>' +
          '<div class="iv-form-wrap"><div class="erp-card"><h3>فاتورة جديدة</h3>' +
            '<div class="iv-grid"><label>اسم العميلة<input id="iv-name" placeholder="الاسم" value="' + e(pre.name || '') + '"></label>' +
            '<label>الموبايل<input id="iv-phone" dir="ltr" placeholder="01…" value="' + e(pre.phone || '') + '"></label>' +
            '<label>المحافظة<input id="iv-gov" placeholder="القاهرة" value="' + e(pre.gov || '') + '"></label>' +
            '<label>العنوان<input id="iv-address" placeholder="العنوان بالتفصيل" value="' + e(pre.address || '') + '"></label>' +
            '<label>التوصيل<input id="iv-delivery" type="number" min="0" dir="ltr" value="' + (pre.delivery != null ? Number(pre.delivery) : (Number(site.deliveryFee) || 0)) + '"></label>' +
            '<label>رقم الطلب (لو الفاتورة من طلب)<input id="iv-ordercode" dir="ltr" placeholder="RZ-…" value="' + e(pre.orderCode || '') + '"></label></div>' +
            '<h4>الأصناف</h4><div id="iv-items"></div><button class="erp-btn" id="iv-additem">+ صنف</button>' +
            '<div class="iv-sum"><span>المجموع <b id="iv-sub">—</b></span><span>الإجمالي <b id="iv-total">—</b></span></div>' +
            '<div class="erp-row"><button class="erp-btn primary" id="iv-save">حفظ الفاتورة</button><span class="erp-muted">بعد الحفظ بتقدر تبعتھا للعميلة واتساب أو تطبعها.</span></div></div>' +
          '<div class="erp-card iv-preview-card"><h3>شكل الفاتورة</h3><div id="iv-preview"></div></div></div>';
        drawItems(); refreshPreview();
        body.querySelector('#iv-back').onclick = () => { view = 'list'; drawList(); };
        body.querySelector('#iv-additem').onclick = () => { readItems(); items.push({ name: '', qty: 1, price: '' }); drawItems(); refreshPreview(); };
        body.querySelectorAll('#iv-delivery,#iv-name,#iv-phone,#iv-gov,#iv-address,#iv-ordercode').forEach(inp => inp.oninput = refreshPreview);
        body.querySelector('#iv-save').onclick = saveInvoice;
      }
      async function saveInvoice() {
        const d = draft();
        if (!d.name || d.name === '—' || !d.items.length) { U.toast('اكتبي اسم العميلة وصنف واحد على الأقل'); return; }
        if (!d.items.some(it => it.price > 0)) { U.toast('حطي سعر لصنف واحد على الأقل'); return; }
        const btn = body.querySelector('#iv-save'); btn.disabled = true;
        try {
          let num;
          if (ERP.demo) { num = 'INV-' + (1042 + list.length + 1); }
          else { num = 'INV-' + (await ERP.data.nextNo('invoices')); }
          const inv = Object.assign({}, d, { num, token: newToken(), createdAt: new Date().toISOString(), source: 'erp' });
          delete inv.id;
          await ERP.data.save('invoices', num, inv);
          try { await ERP.data.save('invoices_public', inv.token, inv); } catch (err) { U.toast('الفاتورة اتحفظت بس النسخة العامة فشلت — جرّبي تحديث'); }
          list.unshift(Object.assign({ id: num }, inv));
          cur = list[0]; view = 'view'; drawView();
          U.toast('الفاتورة اتسجلت ✓');
        } catch (err) {
          btn.disabled = false;
          U.toast('مقدرتش أحفظ: ' + ((err && err.message) || 'خطأ'));
        }
      }

      /* ---------- عرض فاتورة ---------- */
      function drawView() {
        if (!cur) { view = 'list'; drawList(); return; }
        const inv = cur;
        body.innerHTML = '<div class="iv-top"><button class="erp-btn" id="iv-back">← رجوع للفواتير</button>' +
          '<button class="erp-btn" id="iv-print">طباعة / PDF</button>' +
          (inv.phone ? '<a class="erp-btn primary" id="iv-wa" target="_blank" rel="noopener" href="' + e(waLink(inv.phone) + '?text=' + encodeURIComponent('فاتورتك من رازميرا رقم ' + inv.num + ' بإجمالي ' + U.money(inv.total) + ' (دفع عند الاستلام) — التفاصيل: ' + invUrl(inv))) + '">إرسال للعميلة واتساب</a>' : '') +
          '<button class="erp-btn iv-danger" id="iv-del">حذف</button></div>' +
          '<div class="iv-view">' + card(inv) + '</div>' +
          '<p class="erp-muted iv-hint">لينك العميلة: <span dir="ltr">' + e(invUrl(inv)) + '</span></p>';
        body.querySelector('#iv-back').onclick = () => { view = 'list'; drawList(); };
        body.querySelector('#iv-print').onclick = () => window.print();
        body.querySelector('#iv-del').onclick = async () => {
          const ok = await U.confirm('حذف الفاتورة ' + inv.num + '؟ النسخة العامة بتتمسح معاها.', 'احذفيها');
          if (!ok) return;
          try {
            await ERP.data.remove('invoices', inv.num);
            if (inv.token) { try { await ERP.data.remove('invoices_public', inv.token); } catch (err) { /* مفيش */ } }
            list = list.filter(x => x.num !== inv.num);
            view = 'list'; drawList(); U.toast('اتحذفت');
          } catch (err) { U.toast('مقدرتش أحذف: ' + ((err && err.message) || 'خطأ')); }
        };
      }

      /* فاتورة من طلب: بنجيب الطلب وبنملا الفورم منه (رقم الطلب والأصناف والتوصيل) */
      async function fromOrder(orderId) {
        let o = null;
        try { o = await ERP.data.get('orders', orderId); } catch (err) { o = null; }
        if (!o) { U.toast('مش لاقي الطلب'); return; }
        items = (o.items || []).map(it => ({ name: it.name, qty: Number(it.qty) || 1, price: Number(it.price) || 0 }));
        if (!items.length) items = [{ name: '', qty: 1, price: '' }];
        cur = null; view = 'form';
        drawForm({ name: o.name || '', phone: o.phone || '', gov: o.gov || '', address: o.address || '',
          delivery: o.delivery != null ? o.delivery : (Number(site.deliveryFee) || 0), orderCode: o.code || '' });
      }

      await load(false);
      api = { fromOrder };
      drawList();
      if (ctx && ctx.params && ctx.params.fromOrder) fromOrder(ctx.params.fromOrder);
    }
  });
})();
