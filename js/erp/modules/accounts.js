/* ============================================================
   وحدة: accounts  (الحسابات)
   الملف ده بتاع الوحدة لوحدها. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: cashboxes, cashTx, salaries, monthCloses
   العقد: خزن وتحويل بينها، مرتبات وسلف، ربح وخسارة شهري، إقفال شهري.
   يعرض ERP.api.accounts.cashOp({box, amount, type, ref}) -> مصفوفة ops لـ ERP.data.batch
   (الوحدات التانية زي المبيعات والمشتريات بتضمّها في الـ batch بتاعها).
   ============================================================ */
(function () {
  const U = ERP.ui;
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  /* الخزن الافتراضية: بتتعمل أول مرة شاشة الحسابات تتفتح */
  const DEFAULT_BOXES = [
    { id: 'cash', name: 'الخزنة (كاش)', kind: 'cash' },
    { id: 'vodafone', name: 'فودافون كاش', kind: 'wallet' },
    { id: 'instapay', name: 'إنستاباي', kind: 'wallet' },
    { id: 'bank', name: 'البنك', kind: 'bank' }
  ];
  const TX_TYPES = {
    sale: 'مبيعات', return: 'مرتجع', purchase: 'مشتريات', expense: 'مصروفات',
    receipt: 'مقبوضات', transfer: 'تحويل', salary: 'مرتبات/سلف', adjust: 'تسوية', op: 'حركة'
  };

  /* ===== العقد المعروض =====
     cashOp({box, amount, type, ref}) -> [op, op]:
       op1: تحديث رصيد cashboxes/{box} بزيادة ذرّية (ERP.inc)
       op2: مستند cashTx جديد يسجّل الحركة (createdAt/by بيتضافوا في batch) */
  function cashOp(o) {
    const box = o.box || 'cash', amount = Number(o.amount) || 0;
    return [
      { op: 'update', col: 'cashboxes', id: box, data: { balance: ERP.inc(amount) } },
      { op: 'set', col: 'cashTx', id: newId(), data: { box: box, amount: amount, type: o.type || 'op', ref: o.ref || '' } }
    ];
  }
  /* قائمة الخزن (بتستعملها الوحدات التانية في اختيار الخزنة) */
  async function boxes(force) {
    const rows = await ERP.data.list('cashboxes', force ? { force: true } : undefined);
    return rows.length ? rows : DEFAULT_BOXES.map(d => Object.assign({ balance: 0 }, d));
  }
  const boxName = (rows, id) => { const b = rows.find(r => r.id === id) || DEFAULT_BOXES.find(d => d.id === id); return b ? b.name : id; };
  ERP.api.accounts = { cashOp, boxes, DEFAULT_BOXES };

  ERP.register({
    id: 'accounts', title: 'الحسابات', perm: 'accounts', rail: { label: 'حسابات', icon: 'card', order: 50 },
    async render(root) {
      try { await draw(root); } catch (e) { console.error(e); root.innerHTML = '<div class="erp-empty"><h2>الحسابات</h2><p>حصل خطأ في تحميل الشاشة.</p></div>'; }
    }
  });

  async function draw(root) {
    /* الخزن الافتراضية: أكمّل أي خزنة ناقصة أو اتعملت من cashOp من غير اسم (merge بيحافظ على الرصيد) */
    let rows = await ERP.data.list('cashboxes', { force: true });
    const fix = DEFAULT_BOXES.filter(d => { const r = rows.find(x => x.id === d.id); return !r || !r.name; });
    if (fix.length) {
      await ERP.data.batch(fix.map(d => ({ op: 'set', col: 'cashboxes', id: d.id, data: { name: d.name, kind: d.kind, balance: (rows.find(x => x.id === d.id) || {}).balance || 0 } })));
      rows = await ERP.data.list('cashboxes', { force: true });
    }

    root.innerHTML = '<div class="m-accounts erp-page">' +
      '<h2 class="erp-h">الحسابات</h2>' +
      '<div class="erp-cards" id="a-boxes"></div>' +
      '<div class="erp-row m-accounts-actions">' +
      '  <button class="erp-btn" id="a-add-box">+ خزنة جديدة</button>' +
      '  <button class="erp-btn" id="a-transfer">تحويل بين الخزن</button>' +
      '  <button class="erp-btn" id="a-salary">صرف مرتب / سلفة</button>' +
      '</div>' +
      '<div class="erp-card"><h3>ربح وخسارة الشهر</h3>' +
      '  <div class="erp-row"><label>الشهر<input type="month" id="a-month"></label><button class="erp-btn primary" id="a-pnl-go">عرض</button><button class="erp-btn" id="a-close">إقفال الشهر</button></div>' +
      '  <div id="a-pnl"></div></div>' +
      '<div class="erp-card"><h3>حركات الخزنة</h3><table class="erp-table"><thead><tr><th>التاريخ</th><th>الخزنة</th><th>النوع</th><th>المبلغ</th><th>البيان</th></tr></thead><tbody id="a-tx"></tbody></table></div>' +
      '<div class="erp-card"><h3>الإقفالات الشهرية</h3><table class="erp-table"><thead><tr><th>الشهر</th><th>صافي المبيعات</th><th>المصروفات</th><th>المرتبات</th><th id="a-cl-profit-h">صافي الربح</th><th>اتقفل</th></tr></thead><tbody id="a-closes"></tbody></table></div>' +
      '</div>';

    const $ = s => root.querySelector(s);
    const now = new Date();
    $('#a-month').value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    if (!ERP.canSeeProfit()) $('#a-cl-profit-h').textContent = '—';

    async function refreshBoxes() {
      rows = await boxes(true);
      const total = rows.reduce((s, b) => s + (Number(b.balance) || 0), 0);
      $('#a-boxes').innerHTML = rows.map(b =>
        '<div class="erp-stat"><span>' + U.esc(b.name || b.id) + '</span><b>' + U.money(b.balance) + '</b></div>').join('') +
        '<div class="erp-stat m-accounts-total"><span>إجمالي الخزن</span><b>' + U.money(total) + '</b></div>';
    }

    async function refreshTx() {
      const tx = await ERP.data.list('cashTx', { orderBy: ['createdAt', 'desc'], max: 60, force: true });
      $('#a-tx').innerHTML = tx.length ? tx.map(t =>
        '<tr><td>' + U.date(t.createdAt, true) + '</td><td>' + U.esc(boxName(rows, t.box)) + '</td><td>' + (TX_TYPES[t.type] || U.esc(t.type)) + '</td>' +
        '<td class="' + (t.amount < 0 ? 'm-accounts-neg' : 'm-accounts-pos') + '">' + U.money(t.amount) + '</td><td>' + U.esc(t.ref || '') + '</td></tr>').join('')
        : '<tr><td colspan="5" class="erp-muted">لسه مفيش حركات.</td></tr>';
    }

    async function refreshCloses() {
      const cl = await ERP.data.list('monthCloses', { orderBy: ['month', 'desc'], max: 24, force: true });
      $('#a-closes').innerHTML = cl.length ? cl.map(c =>
        '<tr><td>' + U.esc(c.month) + '</td><td>' + U.money(c.netSales) + '</td><td>' + U.money(c.expenses) + '</td><td>' + U.money(c.salaries) + '</td>' +
        '<td>' + (ERP.canSeeProfit() ? U.money(c.profit) : '—') + '</td><td>' + U.date(c.createdAt) + '</td></tr>').join('')
        : '<tr><td colspan="6" class="erp-muted">لسه مفيش إقفالات.</td></tr>';
    }

    /* ---- ربح وخسارة شهر ---- */
    async function pnl(monthKey) {
      const from = monthKey + '-01';
      const to = monthKey + '-31';
      const days = await ERP.stats.range(from, to);
      const sum = f => days.reduce((s, d) => s + (Number(d[f]) || 0), 0);
      const sales = sum('salesTotal'), returns = sum('returnsTotal'), expenses = sum('expensesTotal'), purchases = sum('purchasesTotal');
      const netSales = sales - returns;
      let salaries = 0;
      try { (await ERP.data.list('salaries', { where: ['month', '==', monthKey] })).forEach(s => salaries += Number(s.amount) || 0); } catch (e) {}

      let html = '<div class="m-accounts-pnl">' +
        '<div class="erp-stat"><span>إجمالي المبيعات</span><b>' + U.money(sales) + '</b></div>' +
        '<div class="erp-stat"><span>المرتجعات</span><b class="m-accounts-neg">' + U.money(returns) + '</b></div>' +
        '<div class="erp-stat"><span>صافي المبيعات</span><b>' + U.money(netSales) + '</b></div>' +
        '<div class="erp-stat"><span>المصروفات</span><b class="m-accounts-neg">' + U.money(expenses) + '</b></div>' +
        '<div class="erp-stat"><span>المرتبات والسلف</span><b class="m-accounts-neg">' + U.money(salaries) + '</b></div>' +
        '<div class="erp-stat"><span>المشتريات (نقدية خارجة)</span><b>' + U.money(purchases) + '</b></div>';

      let cogs = null, profit = null;
      if (ERP.canSeeProfit()) {
        /* الربح = الكميات المباعة × متوسط التكلفة وقت التقرير */
        const costs = await ERP.data.list('costs', { max: 1000 }).catch(() => []);
        const cmap = {}; costs.forEach(c => cmap[c.id] = Number(c.avgCost) || 0);
        cogs = 0; let missing = 0;
        days.forEach(d => Object.keys(d).forEach(k => {
          if (k.startsWith('units_')) { const pid = k.slice(6); if (cmap[pid] === undefined) missing++; cogs += (Number(d[k]) || 0) * (cmap[pid] || 0); }
        }));
        profit = netSales - cogs - expenses - salaries;
        html += '<div class="erp-stat"><span>تكلفة البضاعة المباعة</span><b>' + U.money(cogs) + '</b></div>' +
          '<div class="erp-stat m-accounts-total"><span>صافي ربح الشهر</span><b class="' + (profit < 0 ? 'm-accounts-neg' : 'm-accounts-pos') + '">' + U.money(profit) + '</b></div>' +
          (missing ? '<p class="erp-muted">في ' + missing + ' منتج/أيام ملهاش تكلفة مسجّلة، فاتحسبت بصفر.</p>' : '');
      }
      html += '</div>';
      $('#a-pnl').innerHTML = html;
      return { month: monthKey, sales, returns, netSales, expenses, purchases, salaries, cogs, profit };
    }
    let lastPnl = null;
    $('#a-pnl-go').onclick = async () => { if (!$('#a-month').value) return U.toast('اختاري الشهر'); $('#a-pnl').innerHTML = '<p class="erp-muted">بيحسب…</p>'; lastPnl = await pnl($('#a-month').value); };

    $('#a-close').onclick = async () => {
      const mk = $('#a-month').value; if (!mk) return U.toast('اختاري الشهر');
      const p = lastPnl && lastPnl.month === mk ? lastPnl : await pnl(mk);
      if (!(await U.confirm('إقفال شهر ' + mk + '؟ هيتسجّل ملخصه في الإقفالات.', 'اقفلي'))) return;
      const boxesSnap = {}; (await boxes(true)).forEach(b => boxesSnap[b.id] = Number(b.balance) || 0);
      await ERP.data.save('monthCloses', mk, { month: mk, sales: p.sales, returns: p.returns, netSales: p.netSales, expenses: p.expenses, purchases: p.purchases, salaries: p.salaries, cogs: p.cogs, profit: p.profit, boxes: boxesSnap, closedAt: Date.now() });
      U.toast('الشهر اتقفل'); refreshCloses();
    };

    /* ---- خزنة جديدة ---- */
    $('#a-add-box').onclick = () => {
      const body = document.createElement('div');
      body.innerHTML = '<div class="erp-row"><label>اسم الخزنة<input id="nb-name"></label><label>النوع<select id="nb-kind"><option value="cash">كاش</option><option value="wallet">محفظة</option><option value="bank">بنك</option></select></label><label>رصيد افتتاحي<input id="nb-bal" type="number" min="0" value="0"></label></div>';
      U.modal({
        title: 'خزنة جديدة', body, actions: [{ label: 'إلغاء' }, {
          label: 'إضافة', primary: true, onClick: async () => {
            const name = body.querySelector('#nb-name').value.trim();
            if (!name) { U.toast('اكتبي اسم الخزنة'); return false; }
            const bal = Math.abs(Number(body.querySelector('#nb-bal').value) || 0);
            const id = 'box_' + newId();
            const ops = [{ op: 'set', col: 'cashboxes', id, data: { name, kind: body.querySelector('#nb-kind').value, balance: bal } }];
            if (bal) ops.push({ op: 'set', col: 'cashTx', id: newId(), data: { box: id, amount: bal, type: 'adjust', ref: 'رصيد افتتاحي' } });
            await ERP.data.batch(ops); U.toast('الخزنة اتضافت'); refreshBoxes(); refreshTx();
          }
        }]
      });
    };

    /* ---- تحويل بين الخزن ---- */
    $('#a-transfer').onclick = async () => {
      const bs = await boxes();
      const opts = bs.map(b => '<option value="' + U.esc(b.id) + '">' + U.esc(b.name || b.id) + '</option>').join('');
      const body = document.createElement('div');
      body.innerHTML = '<div class="erp-row"><label>من خزنة<select id="tr-from">' + opts + '</select></label><label>إلى خزنة<select id="tr-to">' + opts + '</select></label><label>المبلغ<input id="tr-amt" type="number" min="0"></label></div>';
      U.modal({
        title: 'تحويل بين الخزن', body, actions: [{ label: 'إلغاء' }, {
          label: 'تحويل', primary: true, onClick: async () => {
            const from = body.querySelector('#tr-from').value, to = body.querySelector('#tr-to').value;
            const amt = Math.abs(Number(body.querySelector('#tr-amt').value) || 0);
            if (from === to) { U.toast('اختاري خزنتين مختلفتين'); return false; }
            if (!amt) { U.toast('اكتبي مبلغ صحيح'); return false; }
            await ERP.data.batch([].concat(
              cashOp({ box: from, amount: -amt, type: 'transfer', ref: 'تحويل إلى ' + boxName(bs, to) }),
              cashOp({ box: to, amount: amt, type: 'transfer', ref: 'تحويل من ' + boxName(bs, from) })
            ));
            U.toast('التحويل تم'); refreshBoxes(); refreshTx();
          }
        }]
      });
    };

    /* ---- مرتبات وسلف ---- */
    $('#a-salary').onclick = async () => {
      const bs = await boxes();
      let staffOpts = '';
      try { staffOpts = (await ERP.data.list('staff')).map(s => '<option value="' + U.esc(s.name) + '">').join(''); } catch (e) {}
      const body = document.createElement('div');
      body.innerHTML = '<div class="erp-row">' +
        '<label>اسم الموظف<input id="sl-name" list="sl-staff"><datalist id="sl-staff">' + staffOpts + '</datalist></label>' +
        '<label>النوع<select id="sl-kind"><option value="salary">مرتب</option><option value="advance">سلفة</option></select></label>' +
        '<label>الشهر<input type="month" id="sl-month" value="' + $('#a-month').value + '"></label>' +
        '<label>المبلغ<input id="sl-amt" type="number" min="0"></label>' +
        '<label>من خزنة<select id="sl-box">' + bs.map(b => '<option value="' + U.esc(b.id) + '">' + U.esc(b.name || b.id) + '</option>').join('') + '</select></label>' +
        '</div><label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--soft);margin-top:8px">ملاحظات<input id="sl-notes"></label>';
      U.modal({
        title: 'صرف مرتب / سلفة', body, actions: [{ label: 'إلغاء' }, {
          label: 'صرف', primary: true, onClick: async () => {
            const name = body.querySelector('#sl-name').value.trim();
            const amt = Math.abs(Number(body.querySelector('#sl-amt').value) || 0);
            if (!name || !amt) { U.toast('اكتبي الاسم والمبلغ'); return false; }
            const kind = body.querySelector('#sl-kind').value, month = body.querySelector('#sl-month').value, box = body.querySelector('#sl-box').value;
            const sid = newId();
            await ERP.data.batch([].concat(
              [{ op: 'set', col: 'salaries', id: sid, data: { staffName: name, kind, month, amount: amt, box, notes: body.querySelector('#sl-notes').value.trim() } }],
              cashOp({ box, amount: -amt, type: 'salary', ref: (kind === 'advance' ? 'سلفة ' : 'مرتب ') + name + ' (' + month + ')' })
            ));
            U.toast('اتصرف وسجّل'); refreshBoxes(); refreshTx();
          }
        }]
      });
    };

    await refreshBoxes(); await refreshTx(); await refreshCloses();
    $('#a-pnl-go').click();
  }
})();
