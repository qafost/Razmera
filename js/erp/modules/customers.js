/* وحدة: customers (العملاء). customers/{id} = {name, phone, type:'retail'|'wholesale', points, tags[], notes, totalSpent, lastPurchaseAt}
   ERP.api.customers: pick(cb) يفتح اختيار عميلة | find(q) | purchaseOps({id, net, points}) -> ops للـ batch | waLink(phone, text) */
(function () {
  const U = ERP.ui, e = U.esc;
  const waPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '20' + d.slice(1); return d; };
  const waLink = (phone, text) => 'https://wa.me/' + waPhone(phone) + (text ? '?text=' + encodeURIComponent(text) : '');
  const norm = s => String(s || '').toLowerCase();
  const api = (ERP.api.customers = {
    waLink,
    async find(q) {
      const all = await ERP.data.list('customers'); q = norm(q).trim();
      return q ? all.filter(c => norm(c.name).includes(q) || String(c.phone || '').includes(q)) : all;
    },
    purchaseOps(o) {
      return [{ op: 'update', col: 'customers', id: o.id, data: { points: ERP.inc(o.points || 0), totalSpent: ERP.inc(o.net || 0), lastPurchaseAt: Date.now() } }];
    },
    /* اختيار عميلة: cb(customer) . من غير عميلة = cb(null) */
    pick(cb) {
      const wrap = document.createElement('div');
      wrap.innerHTML = '<input class="m-cu-q" placeholder="ابحثي بالاسم أو الموبايل"><div class="m-cu-list"></div><button class="erp-btn" data-new>+ عميلة جديدة</button>';
      const list = wrap.querySelector('.m-cu-list'); let m;
      const draw = async () => {
        const rows = (await api.find(wrap.querySelector('input').value)).slice(0, 30);
        list.innerHTML = rows.map(c => '<button class="m-cu-item" data-id="' + c.id + '"><b>' + e(c.name) + '</b><span>' + e(c.phone || '') + (c.type === 'wholesale' ? ' · جملة' : '') + '</span></button>').join('') || '<p class="erp-muted">مفيش نتايج.</p>';
      };
      wrap.addEventListener('input', draw);
      wrap.addEventListener('click', async ev => {
        const it = ev.target.closest('[data-id]');
        if (it) { const c = await ERP.data.get('customers', it.dataset.id); m.close(); cb(c); return; }
        if (ev.target.closest('[data-new]')) { m.close(); edit(null, c => c && cb(c)); }
      });
      m = U.modal({ title: 'اختيار عميلة', body: wrap, actions: [{ label: 'من غير عميلة', onClick: () => cb(null) }, { label: 'إغلاق' }] });
      draw();
    }
  });

  /* نافذة إضافة/تعديل. done(customer|null) */
  function edit(c, done) {
    c = c || {};
    const f = document.createElement('div');
    f.innerHTML = '<div class="erp-row"><label>الاسم<input id="c-name" value="' + e(c.name || '') + '"></label><label>الموبايل<input id="c-phone" dir="ltr" value="' + e(c.phone || '') + '"></label>' +
      '<label>النوع<select id="c-type"><option value="retail">قطاعي</option><option value="wholesale">جملة</option></select></label></div>' +
      '<label class="m-cu-block">وسوم (بفاصلة)<input id="c-tags" value="' + e((c.tags || []).join('، ')) + '"></label>' +
      '<label class="m-cu-block">ملاحظات خاصة<textarea id="c-notes" rows="3">' + e(c.notes || '') + '</textarea></label>';
    f.querySelector('#c-type').value = c.type || 'retail';
    U.modal({ title: c.id ? 'تعديل عميلة' : 'عميلة جديدة', body: f, actions: [{ label: 'إلغاء', onClick: () => done && done(null) }, {
      label: 'حفظ', primary: true, onClick: async () => {
        const name = f.querySelector('#c-name').value.trim(), phone = f.querySelector('#c-phone').value.trim();
        if (!name) { U.toast('اكتبي الاسم'); return false; }
        if (phone && !/^[0-9+ ]{8,16}$/.test(phone)) { U.toast('الموبايل مش مظبوط'); return false; }
        if (phone && !c.id) { const dup = (await ERP.data.list('customers')).find(x => x.phone === phone); if (dup) { U.toast('الرقم ده مسجّل باسم ' + dup.name); return false; } }
        const data = { name, phone, type: f.querySelector('#c-type').value, tags: f.querySelector('#c-tags').value.split(/[,،]/).map(s => s.trim()).filter(Boolean), notes: f.querySelector('#c-notes').value.trim() };
        if (!c.id) Object.assign(data, { points: 0, totalSpent: 0 });
        const id = await ERP.data.save('customers', c.id || null, data);
        ERP.events.emit('customer:saved', { id });
        done && done(Object.assign({}, c, data, { id }));
      }
    }] });
  }

  ERP.register({
    id: 'customers', title: 'العملاء', perm: 'customers', rail: { label: 'عملاء', icon: 'user', order: 40 },
    render(root) {
      root.innerHTML = '<div class="m-customers erp-page"><div class="erp-row"><h2 class="erp-h" style="flex:1">العملاء</h2>' +
        '<label>بحث<input id="cu-q" placeholder="اسم أو موبايل"></label><label>ترتيب<select id="cu-sort"><option value="recent">الأحدث</option><option value="spent">الأكتر شراء</option><option value="points">النقاط</option></select></label>' +
        '<button class="erp-btn primary" id="cu-new">+ عميلة جديدة</button></div><div class="erp-card"><table class="erp-table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>النوع</th><th>إجمالي الشراء</th><th>النقاط</th><th>آخر شراء</th><th></th></tr></thead><tbody id="cu-rows"></tbody></table></div></div>';
      const rows = root.querySelector('#cu-rows');
      const draw = async force => {
        let list = await api.find(root.querySelector('#cu-q').value);
        if (force) list = (await ERP.data.list('customers', { force: true }));
        const s = root.querySelector('#cu-sort').value;
        list = list.slice().sort((a, b) => s === 'spent' ? (b.totalSpent || 0) - (a.totalSpent || 0) : s === 'points' ? (b.points || 0) - (a.points || 0) : (b.createdAt || 0) - (a.createdAt || 0));
        rows.innerHTML = list.map(c => '<tr><td><b>' + e(c.name) + '</b>' + (c.tags && c.tags.length ? '<br>' + c.tags.map(t => '<small class="tg">' + e(t) + '</small>').join('') : '') + '</td><td dir="ltr">' + e(c.phone || '') + '</td><td>' + (c.type === 'wholesale' ? 'جملة' : 'قطاعي') + '</td><td>' + U.money(c.totalSpent) + '</td><td>' + U.num(c.points) + '</td><td>' + (c.lastPurchaseAt ? U.date(c.lastPurchaseAt) : '-') + '</td>' +
          '<td><button class="erp-btn" data-view="' + c.id + '">الملف</button> ' + (c.phone ? '<a class="erp-btn" target="_blank" rel="noopener" href="' + waLink(c.phone) + '">واتساب</a>' : '') + '</td></tr>').join('') || '<tr><td colspan="7" class="erp-muted">لسه مفيش عملاء.</td></tr>';
      };
      root.querySelector('#cu-q').oninput = () => draw(); root.querySelector('#cu-sort').onchange = () => draw();
      root.querySelector('#cu-new').onclick = () => edit(null, c => c && draw(true));
      rows.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-view]'); if (!b) return;
        const c = await ERP.data.get('customers', b.dataset.view);
        let sales = [];
        try { sales = (await ERP.data.list('sales', { where: ['customerId', '==', c.id], max: 50 })).sort((a, b) => b.createdAt - a.createdAt); } catch (er) { /* مفيش صلاحية */ }
        const box = document.createElement('div');
        box.innerHTML = '<p><b>' + e(c.name) + '</b> · ' + e(c.phone || '') + '</p><p class="erp-muted">' + (c.notes ? e(c.notes) : 'مفيش ملاحظات') + '</p><p>إجمالي الشراء: ' + U.money(c.totalSpent) + ' · النقاط: ' + U.num(c.points) + '</p><h4>آخر المشتريات</h4>' +
          (sales.length ? '<table class="erp-table"><tbody>' + sales.map(s => '<tr><td>#' + U.num(s.no) + '</td><td>' + U.date(s.createdAt) + '</td><td>' + U.money(s.net) + '</td></tr>').join('') + '</tbody></table>' : '<p class="erp-muted">لسه مفيش مشتريات.</p>');
        U.modal({ title: 'ملف العميلة', body: box, actions: [{ label: 'إغلاق' }, { label: 'تعديل', primary: true, onClick: () => { edit(c, x => x && draw(true)); } }] });
      });
      ERP.events.on('sale:saved', () => draw(true));
      draw();
    }
  });
})();
