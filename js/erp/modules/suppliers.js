/* ============================================================
   وحدة: suppliers (الموردين)
   collections: suppliers {name, phone, address, notes, balance (اللي علينا للمورد، بـ inc), active}
   ومعاها بتكتب في purchases مستندات kind:'payment' (دفعة للمورد) عشان كشف الحساب.
   ERP.api.suppliers: pick(cb) يفتح اختيار مورد ويرجّع {id,name,phone,balance}، get(id)، list().
   ============================================================ */
(function () {
  const U = () => ERP.ui, esc = s => ERP.ui.esc(s);
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const KIND = { invoice: 'فاتورة شراء', return: 'مرتجع للمورد', payment: 'دفعة' };

  async function boxes() {
    try { const r = await ERP.data.list('cashboxes'); if (r.length) return r; } catch (e) { /* مفيش صلاحية */ }
    return [{ id: 'main', name: 'الخزنة الرئيسية' }];
  }
  ERP.api.suppliers = {
    list: () => ERP.data.list('suppliers'),
    get: id => ERP.data.get('suppliers', id),
    pick(cb) {
      const wrap = document.createElement('div');
      wrap.innerHTML = '<input id="sp-q" placeholder="ابحثي بالاسم أو التليفون"><div id="sp-l" class="sup-pick"></div>';
      let m; const draw = async () => {
        const q = wrap.querySelector('#sp-q').value.trim().toLowerCase();
        const rows = (await ERP.data.list('suppliers')).filter(s => s.active !== false && (!q || ((s.name || '') + ' ' + (s.phone || '')).toLowerCase().includes(q)));
        wrap.querySelector('#sp-l').innerHTML = rows.length ? rows.map(s => '<button class="erp-btn" data-id="' + esc(s.id) + '">' + esc(s.name) + (s.phone ? ' · ' + esc(s.phone) : '') + '</button>').join('') : '<p class="erp-muted">مفيش موردين. أضيفي مورد من شاشة الموردين.</p>';
      };
      wrap.addEventListener('input', draw);
      wrap.addEventListener('click', async e => { const b = e.target.closest('[data-id]'); if (!b) return; const s = await ERP.data.get('suppliers', b.dataset.id); m.close(); cb(s); });
      m = U().modal({ title: 'اختيار مورد', body: wrap, actions: [{ label: 'إغلاق' }] }); draw();
    }
  };

  function seedDemo() {
    if (!ERP.demo || ERP._supSeeded) return; ERP._supSeeded = true;
    const m = ERP.data._mem; (m.suppliers = m.suppliers || new Map());
    m.suppliers.set('s1', { id: 's1', name: 'مصنع النيل للملابس الداخلية', phone: '01001112223', address: 'العتبة، القاهرة', balance: 4500, active: true, createdAt: Date.now() - 864e5 * 9 });
    m.suppliers.set('s2', { id: 's2', name: 'الأمل للأقمشة', phone: '01112223334', address: 'المحلة', balance: 0, active: true, createdAt: Date.now() - 864e5 * 5 });
  }

  if (ERP.seedDemo) { const prev = ERP.seedDemo; ERP.seedDemo = function () { prev(); seedDemo(); }; }

  ERP.register({
    id: 'suppliers', title: 'الموردين', perm: 'suppliers', rail: { label: 'موردين', icon: 'truck', order: 40 },
    render(root) {
      seedDemo();
      root.innerHTML = '<div class="m-suppliers erp-page">' +
        '<div class="sp-top"><div class="sp-title"><h2>الموردين</h2>' +
          '<p class="erp-muted">كل مورد ورصيده اللي علينا، وكشف حسابه والدفعات.</p></div>' +
          '<button class="erp-btn primary" id="sp-new">+ مورد جديد</button></div>' +
        '<div id="sp-body"><div id="sp-main"></div><div id="sp-stm"></div></div></div>';
      const $ = s => root.querySelector(s); let rows = [], q = '', flt = 'all';
      const chip = (k, l, n) => '<button class="sp-chip' + (flt === k ? ' on' : '') + '" data-f="' + k + '">' + l + '<i>' + U().num(n) + '</i></button>';
      const load = async force => { rows = await ERP.data.list('suppliers', { force: !!force }); draw(); };
      function draw() {
        const nDue = rows.filter(s => (Number(s.balance) || 0) > 0.009).length;
        const owe = rows.reduce((a, s) => a + (Number(s.balance) || 0), 0);
        const list = rows.filter(s => (!q || ((s.name || '') + ' ' + (s.phone || '')).toLowerCase().includes(q)) &&
          (flt === 'all' || (flt === 'due' ? (Number(s.balance) || 0) > 0.009 : (Number(s.balance) || 0) <= 0.009)));
        const table = '<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>المورد</th><th>التليفون</th><th>العنوان</th><th>الرصيد (علينا)</th><th></th></tr></thead><tbody>' +
          list.map(s => '<tr' + (s.active === false ? ' class="sp-off"' : '') + '><td><b>' + esc(s.name) + '</b>' + (s.active === false ? ' <small class="sp-badge">موقوف</small>' : '') + '</td>' +
            '<td dir="ltr" class="sp-phone">' + esc(s.phone || '—') + '</td><td class="sp-addr">' + esc(s.address || '—') + '</td>' +
            '<td class="' + ((Number(s.balance) || 0) > 0.009 ? 'sp-due' : 'sp-zero') + '">' + U().money(s.balance) + '</td>' +
            '<td class="sp-acts"><button class="erp-btn" data-stm="' + esc(s.id) + '">كشف حساب</button><button class="erp-btn" data-pay="' + esc(s.id) + '">دفعة</button><button class="erp-btn" data-edit="' + esc(s.id) + '">تعديل</button></td></tr>').join('') +
          '</tbody></table></div>';
        const cards = '<div class="sp-cards">' + list.map(s => '<article class="sp-card">' +
            '<div class="sp-card-h"><b>' + esc(s.name) + '</b>' + (s.active === false ? '<span class="sp-badge">موقوف</span>' : '') +
              '<span class="' + ((Number(s.balance) || 0) > 0.009 ? 'sp-due' : 'sp-zero') + '">' + U().money(s.balance) + '</span></div>' +
            '<div class="sp-card-m">' + (s.phone ? '<span dir="ltr">' + esc(s.phone) + '</span>' : '') + (s.address ? '<span>' + esc(s.address) + '</span>' : '') + '</div>' +
            '<div class="sp-card-a"><button class="erp-btn" data-stm="' + esc(s.id) + '">كشف حساب</button><button class="erp-btn" data-pay="' + esc(s.id) + '">دفعة</button><button class="erp-btn" data-edit="' + esc(s.id) + '">تعديل</button></div></article>').join('') + '</div>';
        const main = $('#sp-main');
        main.innerHTML = '<div class="sp-bar">' +
            '<div class="sp-search"><input class="sp-q" id="sp-s" placeholder="اسم المورد أو التليفون" value="' + esc(q) + '"></div>' +
            '<div class="sp-filters">' + chip('all', 'الكل', rows.length) + chip('due', 'عليهم مستحق', nDue) + chip('clear', 'مسددين', rows.length - nDue) + '</div></div>' +
          '<p class="sp-note">إجمالي المستحق للموردين <b>' + U().money(owe) + '</b></p>' +
          '<div class="sp-list">' + (list.length ? table + cards : '<div class="erp-empty">مفيش موردين مطابقين للبحث ده.</div>') + '</div>';
        const bar = main.querySelector('.sp-bar');
        if (bar) $('#sp-body').style.setProperty('--sp-barh', bar.offsetHeight + 'px');
        const si = main.querySelector('#sp-s');
        si.oninput = e => { q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; draw(); const n = main.querySelector('#sp-s'); n.focus(); n.setSelectionRange(pos, pos); };
        main.querySelectorAll('.sp-chip').forEach(b => b.onclick = () => { flt = b.dataset.f; draw(); });
      }
      $('#sp-new').onclick = () => edit(null);
      root.addEventListener('click', e => {
        const a = e.target.closest('[data-edit]'); if (a) return edit(a.dataset.edit);
        const b = e.target.closest('[data-stm]'); if (b) return statement(b.dataset.stm);
        const c = e.target.closest('[data-pay]'); if (c) return pay(c.dataset.pay);
      });
      function edit(id) {
        const s = id ? rows.find(x => x.id === id) : { active: true };
        const w = document.createElement('div');
        w.innerHTML = '<div class="sup-form"><label>اسم المورد<input id="f-n" value="' + esc(s.name || '') + '"></label><label>التليفون<input id="f-p" dir="ltr" value="' + esc(s.phone || '') + '"></label><label>العنوان<input id="f-a" value="' + esc(s.address || '') + '"></label><label>ملاحظات<input id="f-t" value="' + esc(s.notes || '') + '"></label>' + (id ? '<label class="sup-chk"><input type="checkbox" id="f-ok"' + (s.active !== false ? ' checked' : '') + '> شغال</label>' : '') + '</div>';
        U().modal({ title: id ? 'تعديل مورد' : 'مورد جديد', body: w, actions: [{ label: 'إلغاء' }, { label: 'حفظ', primary: true, onClick: async () => {
          const name = w.querySelector('#f-n').value.trim(); if (!name) { U().toast('اكتبي اسم المورد'); return false; }
          const data = { name, phone: w.querySelector('#f-p').value.trim(), address: w.querySelector('#f-a').value.trim(), notes: w.querySelector('#f-t').value.trim() };
          if (id) data.active = w.querySelector('#f-ok').checked; else { data.active = true; data.balance = 0; }
          try { await ERP.data.save('suppliers', id, data); U().toast('اتحفظ'); load(true); } catch (err) { U().toast('فشل الحفظ'); return false; }
        } }] });
      }
      async function pay(id) {
        const s = rows.find(x => x.id === id), bx = await boxes();
        const w = document.createElement('div');
        w.innerHTML = '<div class="sup-form"><div style="grid-column:1/-1">المستحق للمورد: <b>' + U().money(s.balance) + '</b></div><label>المبلغ<input id="p-a" type="number" min="0" step="0.01"></label><label>من خزنة<select id="p-b">' + bx.map(b => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join('') + '</select></label><label style="grid-column:1/-1">ملاحظة<input id="p-n"></label></div>';
        U().modal({ title: 'دفعة للمورد: ' + s.name, body: w, actions: [{ label: 'إلغاء' }, { label: 'تسجيل الدفعة', primary: true, onClick: async () => {
          const amt = Math.round((Number(w.querySelector('#p-a').value) || 0) * 100) / 100; if (!(amt > 0)) { U().toast('اكتبي مبلغ صحيح'); return false; }
          const box = w.querySelector('#p-b').value, pid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
          try {
            const ops = [{ op: 'set', col: 'purchases', id: pid, data: { kind: 'payment', supplierId: id, supplierName: s.name, amount: amt, box, notes: w.querySelector('#p-n').value.trim() } }, { op: 'update', col: 'suppliers', id, data: { balance: ERP.inc(-amt) } }];
            if (ERP.api.accounts && ERP.api.accounts.cashOp) ops.push(...ERP.api.accounts.cashOp({ box, amount: -amt, type: 'supplier', ref: 'دفعة ' + s.name }));
            await ERP.data.batch(ops); U().toast('اتسجّلت الدفعة'); load(true);
          } catch (err) { U().toast('فشل التسجيل: ' + (err.message || err)); return false; }
        } }] });
      }
      async function statement(id) {
        const s = rows.find(x => x.id === id);
        const docs = (await ERP.data.list('purchases', { where: ['supplierId', '==', id], force: true })).filter(d => KIND[d.kind]).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        let bal = 0;
        const effs = docs.map(d => d.kind === 'invoice' ? (Number(d.total) || 0) - (Number(d.paid) || 0) : d.kind === 'return' ? -((Number(d.total) || 0) - (Number(d.paid) || 0)) : -(Number(d.amount) || 0));
        const openB = r2((Number(s.balance) || 0) - effs.reduce((a, x) => a + x, 0)); bal = openB;
        const lines = docs.map(d => {
          const eff = d.kind === 'invoice' ? (Number(d.total) || 0) - (Number(d.paid) || 0) : d.kind === 'return' ? -((Number(d.total) || 0) - (Number(d.paid) || 0)) : -(Number(d.amount) || 0);
          bal += eff;
          return '<tr><td>' + U().date(d.createdAt, true) + '</td><td>' + KIND[d.kind] + (d.no ? ' #' + U().num(d.no) : '') + '</td><td>' + (d.kind === 'payment' ? U().money(d.amount) : U().money(d.total)) + '</td><td>' + (d.kind === 'payment' ? '-' : U().money(d.paid)) + '</td><td class="' + (eff > 0 ? 'sup-due' : '') + '">' + (eff > 0 ? '+' : '') + U().money(eff) + '</td><td>' + U().money(bal) + '</td></tr>';
        });
        const open = openB;
        if (Math.abs(open) > 0.01) lines.unshift('<tr><td></td><td>رصيد سابق</td><td>-</td><td>-</td><td>' + (open > 0 ? '+' : '') + U().money(open) + '</td><td>' + U().money(open) + '</td></tr>');
        $('#sp-stm').innerHTML = '<div class="erp-card sup-scroll"><div class="sup-top"><h3>كشف حساب: ' + esc(s.name) + '</h3><div><button class="erp-btn" id="stm-print">طباعة</button> <button class="erp-btn" id="stm-x">إغلاق</button></div></div><table class="erp-table"><thead><tr><th>التاريخ</th><th>النوع</th><th>الإجمالي</th><th>المدفوع</th><th>الأثر على الرصيد</th><th>الرصيد</th></tr></thead><tbody>' + (lines.join('') || '<tr><td colspan="6" class="erp-muted">مفيش حركة لسه.</td></tr>') + '</tbody></table><p class="erp-muted">الرصيد الحالي المسجّل: ' + U().money(s.balance) + '' + '</p></div>';
        $('#stm-x').onclick = () => { $('#sp-stm').innerHTML = ''; };
        $('#stm-print').onclick = () => { const w = window.open('', '_blank'); if (!w) return; w.document.write('<!doctype html><html dir="rtl"><meta charset="utf-8"><body style="font-family:Tajawal,Arial"><style>table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px}</style>' + $('#sp-stm').innerHTML.replace(/<button[^>]*>.*?<\/button>/g, '') + '<script>print()<\/script></body></html>'); w.document.close(); };
        $('#sp-stm').scrollIntoView({ behavior: 'smooth' });
      }
      load();
    }
  });
})();
