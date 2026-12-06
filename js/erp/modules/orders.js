/* ============================================================
   وحدة: orders (طلبات الموقع والشحن)
   بتملك: orders (تحديث الحالة بس)، orders_public (مزامنة الحالة)، shippers.
   مراحل: new → confirmed (متجهّز، بيخصم المخزون) → shipped → delivered / cancelled.
   الخصم/الرجوع بيتم عبر ERP.api.inventory.moveOps. عند التسليم: ERP.stats ordersCount/ordersTotal.
   ============================================================ */
(function () {
  const ST = { new: 'جديد', confirmed: 'متجهّز', shipped: 'في الطريق', delivered: 'اتسلّم', cancelled: 'ملغي' };
  const NEXT = { new: 'confirmed', confirmed: 'shipped', shipped: 'delivered' };
  const NEXT_LABEL = { new: 'تجهيز الطلب', confirmed: 'خرج للشحن', shipped: 'تم التسليم' };
  ERP.api.orders = ERP.api.orders || {};
  ERP.api.orders.openCount = async () => (await ERP.data.list('orders', { orderBy: ['createdAt', 'desc'], max: 200 })).filter(o => o.status === 'new').length;

  ERP.register({
    id: 'orders', title: 'طلبات الموقع والشحن', perm: 'orders.view', rail: { label: 'طلبات', icon: 'receipt', order: 25 },
    render(root) {
      const U = ERP.ui, E = U.esc, canAct = ERP.can('orders');
      let tab = 'orders', filter = 'all', q = '', pageLimit = 50;
      root.innerHTML = '<div class="m-orders erp-page">' +
        '<div class="mo-top"><div class="mo-title"><h2>طلبات الموقع</h2>' +
          '<p class="erp-muted">من التجهيز للتسليم — كل طلب في سطر، والحالة بتتقدم من هنا.</p></div>' +
          '<div class="mo-tabs"><button data-t="orders" class="on">الطلبات</button>' + (canAct ? '<button data-t="shippers">المناديب</button>' : '') + '</div></div>' +
        '<div class="mo-body"></div></div>';
      const body = root.querySelector('.mo-body');
      root.querySelectorAll('.mo-tabs button').forEach(b => b.onclick = () => {
        tab = b.dataset.t; root.querySelectorAll('.mo-tabs button').forEach(x => x.classList.toggle('on', x === b)); draw(true);
      });

      /* مستند طلب شكله غلط (مثلاً items نص) ميكسرش الشاشة كلها:
         بنصلّحه للعرض وبنعلّمه «بيانات غير صالحة». */
      const safeOrder = o => {
        const src = (o && typeof o === 'object') ? o : {};
        const itemsBad = !Array.isArray(src.items);
        const out = Object.assign({}, src);
        out.items = itemsBad ? [] : src.items.filter(i => i && typeof i === 'object' && !Array.isArray(i));
        out.code = typeof src.code === 'string' ? src.code : String(src.code == null ? '' : src.code).slice(0, 40);
        out.name = typeof src.name === 'string' ? src.name : String(src.name == null ? '' : src.name).slice(0, 80);
        out.phone = typeof src.phone === 'string' ? src.phone : String(src.phone == null ? '' : src.phone).slice(0, 30);
        out.gov = typeof src.gov === 'string' ? src.gov : '';
        out.address = typeof src.address === 'string' ? src.address : '';
        out.notes = typeof src.notes === 'string' ? src.notes : '';
        out.status = typeof src.status === 'string' && src.status ? src.status : 'unknown';
        out.invalid = itemsBad || typeof src.code !== 'string' || (src.total != null && typeof src.total !== 'number');
        return out;
      };
      const badTag = o => o.invalid ? ' <span class="mo-bad" title="المستند شكله غلط">⚠ بيانات غير صالحة</span>' : '';
      const itemsText = o => (o.invalid && !o.items.length ? '⚠ بيانات غير صالحة' : o.items.map(i => E(i.name) + ' × ' + U.num(i.qty)).join('، '));
      /* تدقيق الكوبون: الفرعي − الخصم + التوصيل لازم يساوي الإجمالي، والخصم لازم يطابق الكود الحالي */
      /* كود الكوبون جاي من مستند الطلب (يعني من بره) وبيستخدم
         كـ document id — لازم يتنضف الأول، وإلا رموز غريبة بتكسر
         الطلب كله. */
      const cleanCode = v => {
        const raw = String(v == null ? '' : v).trim().toUpperCase();
        return /^[A-Z0-9_-]{2,30}$/.test(raw) ? raw : '';
      };
      const cCode = o => cleanCode(o.coupon && o.coupon.code);
      const cGot = o => Number((o.coupon && o.coupon.discount) || 0) || 0;
      const badArith = o => o.subtotal != null && Math.round(Number(o.total) || 0) !== Math.round((Number(o.subtotal) || 0) - cGot(o) + (Number(o.delivery) || 0));
      async function auditCoupon(o) {
        const code = cCode(o); if (!code) return null;
        const out = { code, got: cGot(o), expected: null, issues: [] };
        let c = null;
        try { c = await ERP.data.get('coupons', code); } catch (e) { c = null; }
        if (!c) out.issues.push('الكود مش موجود في التسويق');
        else {
          const sub = Number(o.subtotal) || 0;
          const d = c.kind === 'pct' ? Math.round(sub * c.value) / 100 : Math.min(Number(c.value) || 0, sub);
          out.expected = Math.min(d, sub);
          if (Math.round(out.expected) !== Math.round(out.got)) out.issues.push('الخصم المسجّل ' + U.money(out.got) + ' والمفروض ' + U.money(out.expected));
        }
        if (badArith(o)) out.issues.push('الإجمالي مش مطابق: المفروض ' + U.money((Number(o.subtotal) || 0) - cGot(o) + (Number(o.delivery) || 0)));
        return out;
      }
      async function setStatus(o, next) {
        const ops = [], upd = { status: next };
        if (next === 'delivered') upd.deliveredAt = new Date().toISOString();
        if (next === 'confirmed' && !o.stockDeducted) {
          const mv = ERP.api.inventory && ERP.api.inventory.moveOps;
          const real = (o.items || []).filter(i => i.id && !String(i.id).startsWith('sample-'));
          if (real.length && !mv) { if (!ERP.demo) { U.toast('وحدة المخزون لسه مش جاهزة، مقدرش أخصم'); return false; } }
          else if (mv) {
            /* منتج ليه مقاسات والطلب مش محدد مقاس: نوقف ونقول للمالك، بدل ما التأكيد يقع */
            const need = [];
            real.forEach(i => {
              try { ops.push(...mv({ productId: i.id, variant: i.variant, qty: -i.qty, type: 'sale', ref: o.code })); }
              catch (err) { need.push(i.name); }
            });
            if (need.length) { U.toast('الطلب فيه مقاسات ناقصة: ' + need.join('، ') + ' — حدد المقاس من تفاصيل الطلب الأول'); return false; }
            upd.stockDeducted = true;
          }
        }
        if (next === 'cancelled' && o.stockDeducted) {
          const mv = ERP.api.inventory && ERP.api.inventory.moveOps;
          if (!mv && !ERP.demo) { U.toast('وحدة المخزون لسه مش جاهزة، مقدرش أرجّع المخزون'); return false; }
          if (mv) { (o.items || []).filter(i => i.id && !String(i.id).startsWith('sample-')).forEach(i => ops.push(...mv({ productId: i.id, variant: i.variant, qty: i.qty, type: 'return', ref: o.code }))); upd.stockDeducted = false; }
        }
        /* الكوبون بيتحسب مرة واحدة وقت التجهيز، ولو الطلب اتلغى العدد بيرجع */
        const mk = ERP.api.marketing;
        const cOps = [];   /* عدّاد الكوبون في دفعة لوحده: لو الكود غلط أو مش موجود، الطلب نفسه يتحدّث عادي */
        if (next === 'confirmed' && !o.couponCounted && cCode(o) && mk && mk.useOps) {
          let ex = null;
          try { ex = await ERP.data.getFresh('coupons', cCode(o)); } catch (e) { ex = null; }
          if (ex) { cOps.push(...mk.useOps(cCode(o))); upd.couponCounted = true; }
          else U.toast('كود ' + cCode(o) + ' مش موجود في التسويق، مش هيتحسب');
        }
        if (next === 'cancelled' && o.couponCounted && cCode(o) && mk && mk.unuseOps) { cOps.push(...mk.unuseOps(cCode(o))); upd.couponCounted = false; }
        ops.push({ op: 'update', col: 'orders', id: o.id, data: upd });
        await ERP.data.batch(ops);
        if (cOps.length) {
          try { await ERP.data.batch(cOps); }
          catch (e) { U.toast('اتحفظ الطلب، بس عدّاد الكوبون مش اتحدّث — راجعه من التسويق'); }
        }
        try { await ERP.data.save('orders_public', o.id, { status: next, deliveredAt: upd.deliveredAt }); } catch (e) { /* التتبع العام اختياري */ }
        if (next === 'delivered') ERP.stats.add(U.dayKey(), { ordersCount: 1, ordersTotal: Number(o.total) || 0 });
        if (ops.length > 1) ERP.events.emit('stock:changed', {});
        return true;
      }
      function packing(o) {
        const w = window.open('', '_blank'); if (!w) return U.toast('اسمح بالنوافذ المنبثقة');
        w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>ورقة تجهيز ' + E(o.code) + '</title><style>body{font-family:Tajawal,sans-serif;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999;padding:8px;text-align:right}h2{margin:0 0 8px}</style></head><body>' +
          '<h2>ورقة تجهيز ' + E(o.code) + '</h2><p>' + E(o.name) + ' · ' + E(o.phone) + '<br>' + E(o.gov) + ' · ' + E(o.address) + '</p>' +
          '<table><tr><th>المنتج</th><th>الكمية</th><th>تم</th></tr>' + (o.items || []).map(i => '<tr><td>' + E(i.name) + (i.variant ? ' (' + E(i.variant) + ')' : '') + '</td><td>' + U.num(i.qty) + '</td><td></td></tr>').join('') + '</table>' +
          '<p>المطلوب تحصيله: <b>' + U.money(o.total) + '</b></p>' + (o.notes ? '<p>ملاحظات: ' + E(o.notes) + '</p>' : '') + '<script>window.print()<\/script></body></html>');
        w.document.close();
      }
      async function details(o) {
        const shippers = canAct ? await ERP.data.list('shippers') : [];
        const au = await auditCoupon(o);
        const m = U.modal({
          title: 'طلب ' + o.code,
          body: '<div class="mo-det"><p><b>' + E(o.name) + '</b> · <span dir="ltr">' + E(o.phone) + '</span></p><p>' + E(o.gov) + ' · ' + E(o.address) + '</p>' +
            (o.notes ? '<p class="erp-muted">ملاحظات: ' + E(o.notes) + '</p>' : '') +
            '<table class="erp-table"><tbody>' + (o.items || []).map(i => '<tr><td>' + E(i.name) + '</td><td>' + U.num(i.qty) + '</td><td>' + U.money(i.price * i.qty) + '</td></tr>').join('') + '</tbody></table>' +
            (au ? '<p class="mo-cpn">كود الخصم <b dir="ltr">' + E(au.code) + '</b> · الخصم −' + U.money(au.got) + (au.issues.length ? '<div class="mo-bad">⚠ ' + E(au.issues.join(' · ')) + '</div>' : ' <span class="mo-ok">✓ مطابق</span>') + '</p>' : '') +
            '<p>' + (o.subtotal != null ? 'الفرعي ' + U.money(o.subtotal) + ' · ' : '') + 'التوصيل ' + U.money(o.delivery || 0) + ' · الإجمالي <b>' + U.money(o.total) + '</b></p><p>الحالة: <b>' + (ST[o.status] || E(o.status)) + '</b></p>' +
            (canAct && o.status !== 'delivered' && o.status !== 'cancelled' ? '<label>المندوب<select id="mo-ship"><option value="">—</option>' + shippers.map(s => '<option value="' + E(s.id) + '"' + (o.shipperId === s.id ? ' selected' : '') + '>' + E(s.name) + '</option>').join('') + '</select></label>' : o.shipperName ? '<p>المندوب: ' + E(o.shipperName) + '</p>' : '') + '</div>',
          actions: [{ label: 'إنشاء فاتورة', onClick: () => { ERP.open('invoices', { fromOrder: o.id }); } }, { label: 'ورقة تجهيز', onClick: () => { packing(o); return false; } }, { label: 'إغلاق' }].concat(canAct && o.status !== 'delivered' && o.status !== 'cancelled' ? [{
            label: 'حفظ المندوب', primary: true, onClick: async b => {
              const id = b.querySelector('#mo-ship').value, s = shippers.find(x => x.id === id);
              await ERP.data.batch([{ op: 'update', col: 'orders', id: o.id, data: { shipperId: id || null, shipperName: s ? s.name : null } }]); U.toast('اتحفظ'); draw(true);
            } }] : [])
        });
      }
      function copyText(t) {
        try {
          navigator.clipboard.writeText(String(t || ''));
          U.toast('اتنسخ');
        } catch (e) { U.toast('مش قادر أنسخ'); }
      }
      async function drawOrders(force) {
        if (ERP.demo && !(await ERP.data.list('orders')).length) {
          const mk = (c, st, ago, items, gov, nm) => ERP.data.save('orders', c, { code: c, status: st, createdAt: new Date(Date.now() - ago * 864e5).toISOString(), items, subtotal: items.reduce((t, i) => t + i.price * i.qty, 0), delivery: 100, total: items.reduce((t, i) => t + i.price * i.qty, 0) + 100, name: nm, phone: '01001234567', gov, address: 'شارع الهرم، برج النور، الدور ٥', notes: '' });
          await mk('RZ-3FGA9', 'new', 0, [{ id: '1001', name: 'طقم ساتان كلاسيك', price: 850, qty: 1 }], 'الجيزة', 'سارة محمد');
          await mk('RZ-KP2WD', 'confirmed', 1, [{ id: '1002', name: 'روب حرير بحزام', price: 960, qty: 1 }, { id: '1003', name: 'قميص نوم قطن', price: 650, qty: 2 }], 'القاهرة', 'منى علي');
          await mk('RZ-Q8MTB', 'shipped', 2, [{ id: '1005', name: 'طقم سرير قطن مصري', price: 1450, qty: 1 }], 'الإسكندرية', 'هبة السيد');
        }
        let rows = (await ERP.data.list('orders', { orderBy: ['createdAt', 'desc'], max: pageLimit, force })).map(safeOrder);
        const counts = {}; rows.forEach(o => counts[o.status] = (counts[o.status] || 0) + 1);
        const vis = rows.filter(o => (filter === 'all' || o.status === filter) && (!q || (o.code + ' ' + o.name + ' ' + o.phone).toLowerCase().includes(q)));
        const chip = o => '<span class="mo-chip s-' + E(o.status) + '">' + (ST[o.status] || E(o.status)) + '</span>';
        const flag = o => badArith(o) ? ' <span class="mo-bad" title="الإجمالي مش مطابق للخصم">⚠</span>' : '';
        const acts = o => '<div class="mo-act">' +
          '<button class="erp-btn" data-d="' + E(o.id) + '">تفاصيل</button>' +
          '<button class="erp-btn" data-inv="' + E(o.id) + '">فاتورة</button>' +
          (canAct && NEXT[o.status] ? '<button class="erp-btn primary" data-n="' + E(o.id) + '">' + NEXT_LABEL[o.status] + '</button>' : '') +
          (canAct && (o.status === 'new' || o.status === 'confirmed') ? '<button class="erp-btn mo-del" data-c="' + E(o.id) + '">إلغاء</button>' : '') + '</div>';
        const newCount = counts['new'] || 0;
        body.innerHTML =
          '<div class="mo-bar"><div class="mo-filters">' +
            [['all', 'الكل']].concat(Object.entries(ST)).map(([k, v]) => '<button data-f="' + k + '" class="' + (filter === k ? 'on' : '') + '">' + v + (k !== 'all' && counts[k] ? ' <i>' + U.num(counts[k]) + '</i>' : '') + '</button>').join('') +
          '</div>' +
          '<div class="mo-search"><input class="mo-q" placeholder="بحث بالكود أو الاسم أو التليفون" value="' + E(q) + '"></div></div>' +
          (newCount && filter !== 'new' ? '<p class="mo-note">فيه <b>' + U.num(newCount) + '</b> طلب جديد محتاج تجهيز.</p>' : '') +
          '<div class="mo-list">' +
          (vis.length
            ? '<div class="mo-table-wrap"><table class="erp-table mo-table"><thead><tr><th>الكود</th><th>العميلة</th><th>المحافظة</th><th>المنتجات</th><th>الإجمالي</th><th>الحالة</th><th>المندوب</th><th></th></tr></thead><tbody>' +
              vis.map(o => '<tr data-code="' + E(o.id) + '"><td class="mo-code"><b dir="ltr">' + E(o.code || '—') + '</b><small>' + U.date(o.createdAt, true) + '</small>' + badTag(o) + '</td>' +
                '<td class="mo-cust"><b>' + E(o.name) + '</b><small dir="ltr">' + E(o.phone) + '</small></td>' +
                '<td>' + E(o.gov || '—') + '</td>' +
                '<td class="mo-items">' + itemsText(o) + '</td>' +
                '<td class="mo-total">' + U.money(o.total) + flag(o) + '</td>' +
                '<td>' + chip(o) + '</td>' +
                '<td>' + E(o.shipperName || '—') + '</td>' +
                '<td>' + acts(o) + '</td></tr>').join('') + '</tbody></table></div>' +
              '<div class="mo-cards">' + vis.map(o => '<article class="mo-card">' +
                '<header class="mo-ch"><b dir="ltr">' + E(o.code || '—') + '</b>' + chip(o) + '</header>' + badTag(o) +
                '<div class="mo-cc"><b>' + E(o.name) + '</b><span dir="ltr">' + E(o.phone) + '</span></div>' +
                '<div class="mo-cm"><span>' + E(o.gov || '—') + '</span><span>' + U.date(o.createdAt, true) + '</span>' + (o.shipperName ? '<span>المندوب: ' + E(o.shipperName) + '</span>' : '') + '</div>' +
                '<p class="mo-ci">' + itemsText(o) + '</p>' +
                '<div class="mo-ct"><span>الإجمالي</span><b>' + U.money(o.total) + flag(o) + '</b></div>' +
                acts(o) + '</article>').join('') + '</div>'
            : '<div class="erp-empty"><p>مفيش طلبات بالشكل ده.</p></div>') +
          (rows.length >= pageLimit ? '<div class="mo-more"><button class="erp-btn" id="mo-more">عرض المزيد</button></div>' : '') +
          '</div>';
        const barEl = body.querySelector('.mo-bar');
        if (barEl) {
          body.style.setProperty('--mo-barh', barEl.offsetHeight + 'px');
          if (window.ResizeObserver) { try { new ResizeObserver(() => body.style.setProperty('--mo-barh', barEl.offsetHeight + 'px')).observe(barEl); } catch (e) { } }
        }
        /* كليك يمين على صف: قايمة سريعة (Shift+F10 من الكيبورد) */
        body.querySelectorAll('tr[data-code]').forEach(rowEl => {
          const code = rowEl.dataset.code;
          if (!code) return;
          rowEl.addEventListener('contextmenu', ev => {
            ev.preventDefault();
            const o = rows.find(x => x.id === code) || { id: code };
            ERP.ui.contextMenu(ev.clientX, ev.clientY, [
              { label: 'تفاصيل الطلب', onClick: () => details(o) },
              { label: 'فاتورة', onClick: () => ERP.open('invoices', { fromOrder: o.id }) },
              { sep: true },
              { label: 'نسخ كود الطلب', kbd: 'Ctrl+C', onClick: () => copyText(o.code || '') },
              { label: 'نسخ بيانات العميلة', onClick: () => copyText([o.name, o.phone, o.gov, o.address].filter(Boolean).join(' · ')) }
            ]);
          });
        });
        const moreBtn = body.querySelector('#mo-more');
        if (moreBtn) moreBtn.onclick = () => { pageLimit += 50; drawOrders(); };
        body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; drawOrders(); });
        const qi = body.querySelector('.mo-q');
        qi.oninput = () => { q = qi.value.trim().toLowerCase(); clearTimeout(qi._t); qi._t = setTimeout(() => { drawOrders().then(() => { const n = body.querySelector('.mo-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); };
        const listEl = body.querySelector('.mo-list');
        listEl.onclick = async ev => {
          const b = ev.target.closest('button'); if (!b) return;
          const find = id => rows.find(x => x.id === id);
          if (b.dataset.d) return details(find(b.dataset.d));
          if (b.dataset.inv) return ERP.open('invoices', { fromOrder: b.dataset.inv });
          if (b.dataset.n) {
            const o = find(b.dataset.n); b.disabled = true;
            if (await setStatus(o, NEXT[o.status])) { U.toast('اتحدّثت الحالة'); drawOrders(true); } else b.disabled = false;
            return;
          }
          if (b.dataset.c) {
            const o = find(b.dataset.c);
            if (await U.confirm('إلغاء الطلب ' + o.code + '؟' + (o.stockDeducted ? ' المخزون هيرجع.' : ''), 'إلغاء الطلب') && await setStatus(o, 'cancelled')) { U.toast('اتلغى'); drawOrders(true); }
          }
        };
      }

      async function drawShippers(force) {
        const rows = await ERP.data.list('shippers', { force });
        body.innerHTML = '<div class="erp-card"><h3>إضافة مندوب</h3><div class="erp-row"><label>الاسم<input id="sh-n"></label><label>التليفون<input id="sh-p" dir="ltr"></label><button class="erp-btn primary" id="sh-add">إضافة</button></div></div>' +
          '<div class="erp-card"><h3>المناديب</h3>' + (rows.length ? '<table class="erp-table"><tbody>' + rows.map(s => '<tr><td>' + E(s.name) + '</td><td dir="ltr">' + E(s.phone) + '</td><td>' + (s.active === false ? 'موقوف' : 'شغال') + '</td><td><button class="erp-btn" data-s="' + E(s.id) + '" data-a="' + (s.active === false ? 1 : 0) + '">' + (s.active === false ? 'تفعيل' : 'إيقاف') + '</button></td></tr>').join('') + '</tbody></table>' : '<p class="erp-muted">لسه مفيش مناديب.</p>') + '</div>';
        body.querySelector('#sh-add').onclick = async () => { const n = body.querySelector('#sh-n').value.trim(); if (!n) return U.toast('اكتب الاسم'); await ERP.data.save('shippers', null, { name: n, phone: body.querySelector('#sh-p').value.trim(), active: true }); drawShippers(true); };
        body.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => { await ERP.data.save('shippers', b.dataset.s, { active: b.dataset.a === '1' }); drawShippers(true); });
      }
      function draw(force) {
        const run = tab === 'orders' ? drawOrders(force) : drawShippers(force);
        return Promise.resolve(run).catch(err => {
          console.error('orders draw failed', err);
          body.innerHTML = '<div class="erp-empty"><p>تعذّر عرض الطلبات — في مستند شكله غلط أو النت فصل.</p>' +
            '<button class="erp-btn" id="mo-retry">جرّب تاني</button></div>';
          const b = body.querySelector('#mo-retry');
          if (b) b.onclick = () => draw(true);
        });
      }
      draw();
    }
  });
})();
