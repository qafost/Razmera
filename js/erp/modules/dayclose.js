/* ============================================================
   وحدة: dayclose (تقفيل اليومية). بتملك: حقول التقفيل جوه dailyStats/{day}
   (closed, closedAt, closedBy, closeCount, closeTotal, closeCash, closeReturnsCash).
   زرار في آخر الشريط الجانبي. الشاشة فيها:
     - فواتير النهارده (تتفتح، وصاحب المتجر يقدر يعدّل بياناتها أو يلغيها)
     - إجمالي مبيعات النهارده
     - المفروض في الدرج = كاش المبيعات − مرتجع الكاش (زي حساب shifts)
   التقفيل بيتحفظ على dailyStats/{day} (القواعد بتسمح بكده لأي موظف)، فمفيش
   تغيير في firestore.rules. بعد التقفيل الفواتير بتتقفل من الشاشة دي،
   وإعادة الفتح للمالك بس. تعديل/إلغاء الفواتير للمالك بس (قواعد sales: update/delete للأدمن).
   بيطلق أحداث: 'day:closed'، 'day:reopened'، و'stock:changed' بعد إلغاء فاتورة.
   ============================================================ */
(function () {
  ERP.register({
    id: 'dayclose', title: 'تقفيل اليومية', perm: 'dayclose',
    rail: { label: 'تقفيل اليومية', icon: 'card', order: 999 },
    render(root) {
      const U = ERP.ui, E = U.esc;
      const PAY = { cash: 'كاش', vodafone: 'فودافون كاش', instapay: 'إنستاباي', split: 'مقسّم' };
      const isOwner = ERP.user && ERP.user.role === 'owner';
      let sales = [], rets = [], dayDoc = null, busy = false;
      const today = U.dayKey();
      const t0 = new Date(); t0.setHours(0, 0, 0, 0);

      /* نصيب كل طريقة دفع من فاتورة */
      function parts(s) {
        const net = Number(s.net) || 0, out = { cash: 0, vodafone: 0, instapay: 0, other: 0 };
        if (s.pay === 'split' && s.split) { out.cash = +s.split.cash || 0; out.vodafone = +s.split.vodafone || 0; out.instapay = +s.split.instapay || 0; }
        else if (out[s.pay] !== undefined) out[s.pay] = net;
        else out.other = net;
        return out;
      }
      /* حركات الخزنة اللي اتكتبت وقت الحفظ (نفس منطق sales.js بالظبط):
         split بيكتب الجزء الكاش بس في box||'cash'، وغير split بيكتب الصافي كله في box||pay. */
      function cashMoves(s, sign) {
        sign = sign || 1;
        const net = Number(s.net) || 0;
        if (s.pay === 'split' && s.split) {
          const c = +s.split.cash || 0;
          return c ? [{ box: s.box || 'cash', amount: sign * c }] : [];
        }
        return net ? [{ box: s.box || (s.pay === 'other' ? 'cash' : s.pay || 'cash'), amount: sign * net }] : [];
      }
      function payLabel(s) {
        if (s.pay === 'split' && s.split) {
          const p = [];
          if (+s.split.cash) p.push('كاش ' + U.num(s.split.cash));
          if (+s.split.vodafone) p.push('فودافون ' + U.num(s.split.vodafone));
          if (+s.split.instapay) p.push('إنستاباي ' + U.num(s.split.instapay));
          return p.join(' + ') || 'مقسّم';
        }
        return PAY[s.pay] || s.pay || '—';
      }

      root.innerHTML = '<div class="m-dayclose erp-page"><div class="dc-body"><p class="erp-muted">بيجهّز يومية النهارده...</p></div></div>';
      const body = root.querySelector('.dc-body');

      /* بيانات تجريبية (ذاكرة بس) عشان الشاشة تتجرّب — نفس فكرة returns.js */
      async function seedDemo() {
        if (!ERP.demo) return;
        const have = await ERP.data.list('sales', { where: ['createdAt', '>=', t0.getTime()] });
        if (have.length) return;
        /* توقيتات مضمونة جوه النهارده حتى لو التجربة اتعملت بعد نص الليل */
        const now = Date.now(), at = mins => Math.max(t0.getTime() + 60e3, now - mins * 60e3);
        await ERP.data.save('sales', 'dc-demo-1', { no: 1, lines: [{ id: '1001', name: 'طقم ساتان كلاسيك', variant: 'M', qty: 1, unit: 'قطعة', price: 850, disc: 0, total: 850, note: '' }], subtotal: 850, lineDiscount: 0, couponCode: null, couponDiscount: 0, discount: 0, net: 850, points: 0, pay: 'cash', split: null, priceList: 'retail', customerId: null, customerName: 'منى علي', customerPhone: null, box: '', notes: '', status: 'done', createdAt: at(180) });
        await ERP.data.save('sales', 'dc-demo-2', { no: 2, lines: [{ id: '1002', name: 'روب حرير بحزام', variant: null, qty: 1, unit: 'قطعة', price: 960, disc: 0, total: 960, note: '' }], subtotal: 960, lineDiscount: 0, couponCode: null, couponDiscount: 0, discount: 0, net: 960, points: 0, pay: 'split', split: { cash: 300, vodafone: 660, instapay: 0 }, priceList: 'retail', customerId: null, customerName: null, customerPhone: null, box: '', notes: '', status: 'done', createdAt: at(90) });
        await ERP.data.save('sales', 'dc-demo-3', { no: 3, lines: [{ id: '1003', name: 'قميص نوم قطن', variant: null, qty: 1, unit: 'قطعة', price: 650, disc: 0, total: 650, note: '' }], subtotal: 650, lineDiscount: 0, couponCode: null, couponDiscount: 0, discount: 0, net: 650, points: 0, pay: 'vodafone', split: null, priceList: 'retail', customerId: null, customerName: 'سارة', customerPhone: '01000000003', box: '', notes: 'هدية — اتغلفت', status: 'done', createdAt: at(20) });
        await ERP.data.save('salesReturns', 'dc-demo-rt1', { no: 1, kind: 'return', saleId: 'dc-demo-1', saleNo: 1, customerName: 'منى علي', lines: [{ idx: 0, id: '1001', name: 'طقم ساتان كلاسيك', variant: null, qty: 1, price: 200, total: 200 }], exchangeLines: [], back: 200, added: 0, net: 200, reason: 'مقاس غير مناسب', box: 'cash', notes: '' , createdAt: at(120) });
      }

      async function load(force) {
        await seedDemo();
        const t = t0.getTime();
        [sales, rets, dayDoc] = await Promise.all([
          ERP.data.list('sales', { where: ['createdAt', '>=', t], force: !!force }),
          ERP.data.list('salesReturns', { where: ['createdAt', '>=', t], force: !!force }),
          ERP.data.get('dailyStats', today)
        ]);
        sales.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
      }

      function totals() {
        const live = sales.filter(s => s.status !== 'void');
        const cashSales = live.reduce((t, s) => t + parts(s).cash, 0);
        const cashReturns = rets.reduce((t, r) => t + Math.max(0, Number(r.net) || 0), 0) - rets.reduce((t, r) => t + Math.max(0, -(Number(r.net) || 0)), 0);
        return {
          count: live.length,
          total: live.reduce((t, s) => t + (Number(s.net) || 0), 0),
          cashSales, cashReturns,
          expected: cashSales - cashReturns
        };
      }

      function paint() {
        const c = totals(), closed = !!(dayDoc && dayDoc.closed);
        const k = (l, v, cls) => '<div class="erp-stat' + (cls ? ' ' + cls : '') + '"><span>' + l + '</span><b>' + v + '</b></div>';
        body.innerHTML =
          '<div class="dc-head"><h2 class="erp-h">تقفيل اليومية</h2><span class="dc-day">' + E(U.date(new Date())) + '</span>' +
          '<span class="dc-chip ' + (closed ? 'closed' : 'open') + '">' + (closed ? 'اليوم مقفول' : 'اليوم مفتوح') + '</span></div>' +
          '<div class="erp-cards">' +
            '<div class="erp-stat"><span>مبيعات النهارده</span><b>' + U.money(c.total) + '</b><small class="dc-sub">' + U.num(c.count) + ' فاتورة</small></div>' +
            k('كاش المبيعات', U.money(c.cashSales)) +
            k('مرتجع كاش', U.money(c.cashReturns)) +
            k('المفروض في الدرج', U.money(c.expected), 'dc-expected') +
          '</div>' +
          '<div class="erp-card"><h3>فواتير النهارده</h3>' +
            (sales.length
              ? '<table class="erp-table dc-tbl"><thead><tr><th>رقم</th><th>الوقت</th><th>العميلة</th><th>الدفع</th><th>الصافي</th><th>الحالة</th></tr></thead><tbody>' +
                sales.map(s => '<tr data-inv="' + E(s.id) + '" class="' + (s.status === 'void' ? 'dc-void' : '') + '">' +
                  '<td>#' + U.num(s.no) + '</td><td>' + E(new Date(s.createdAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })) + '</td>' +
                  '<td>' + E(s.customerName || 'عميل نقدي') + '</td><td>' + E(payLabel(s)) + '</td>' +
                  '<td>' + U.money(s.net) + '</td><td>' + (s.status === 'void' ? '<span class="dc-chip void">ملغاة</span>' : 'تمام') + '</td></tr>').join('') +
                '</tbody></table><p class="erp-muted">دوس على أي فاتورة تفتحها.</p>'
              : '<p class="erp-muted">لسه مفيش فواتير النهارده.</p>') +
          '</div>' +
          '<div class="erp-card dc-close-card"><h3>تقفيل اليوم</h3>' +
            (!closed && dayDoc && dayDoc.reopenedAt ? '<p class="erp-muted">اليوم ده اتقفل قبل كده واتفتح تاني بعد التقفيل' + (dayDoc.reopenedBy ? ' — ' + E(dayDoc.reopenedBy) : '') + ' عشان بيع اتسجل بعده.</p>' : '') +
            (closed
              ? '<p>اليوم اتقفل ' + E(U.date(dayDoc.closedAt, true)) + (dayDoc.closedBy ? ' بواسطة ' + E(dayDoc.closedBy) : '') + '.</p>' +
                '<p>اتقفل على: مبيعات ' + U.money(dayDoc.closeTotal) + ' · ' + U.num(dayDoc.closeCount) + ' فاتورة · المفروض في الدرج ' + U.money(dayDoc.closeCash) + '.</p>' +
                '<p class="erp-muted">الفواتير مقفولة: مفيش تعديل أو إلغاء من الشاشة دي. أي تغيير بعد التقفيل يتعمل بمرتجع.</p>' +
                (isOwner ? '<div class="erp-row" style="margin-top:12px"><button class="erp-btn" id="dc-reopen">إعادة فتح اليوم</button></div>' : '')
              : '<div class="dc-calc">' +
                  '<div class="dc-ln"><span>كاش المبيعات</span><b>' + U.money(c.cashSales) + '</b></div>' +
                  '<div class="dc-ln"><span>− مرتجع كاش</span><b>' + U.money(c.cashReturns) + '</b></div>' +
                  '<div class="dc-ln g"><span>المفروض في الدرج</span><b>' + U.money(c.expected) + '</b></div>' +
                '</div>' +
                '<p class="erp-muted">بعد التقفيل: فواتير النهارده بتتقفل — مفيش تعديل أو إلغاء من الشاشة دي، وأي تغيير يتعمل بمرتجع. التقفيل بيتسجّل باسمك ووقته.</p>' +
                '<div class="erp-row" style="margin-top:12px"><button class="erp-btn primary" id="dc-close">تقفيل اليومية</button></div>') +
          '</div>';
        body.querySelectorAll('[data-inv]').forEach(tr => tr.onclick = () => openInvoice(sales.find(s => s.id === tr.dataset.inv)));
        const cb = body.querySelector('#dc-close'); if (cb) cb.onclick = closeDay;
        const rb = body.querySelector('#dc-reopen'); if (rb) rb.onclick = reopenDay;
      }

      /* ---------- فتح فاتورة ---------- */
      function openInvoice(s) {
        if (!s) return;
        const closed = !!(dayDoc && dayDoc.closed);
        const box = document.createElement('div');
        box.innerHTML =
          '<div class="dc-inv-head"><b>فاتورة #' + U.num(s.no) + '</b><span>' + E(U.date(s.createdAt, true)) + '</span>' +
          (s.status === 'void' ? '<span class="dc-chip void">ملغاة</span>' : '') + '</div>' +
          '<p class="dc-inv-meta">' + E(s.customerName || 'عميل نقدي') + (s.customerPhone ? ' · ' + E(s.customerPhone) : '') + ' · ' + E(payLabel(s)) + '</p>' +
          '<table class="erp-table"><thead><tr><th>المنتج</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' +
          (s.lines || []).map(l => '<tr><td>' + E(l.name) + (l.variant ? ' (' + E(l.variant) + ')' : '') + (l.note ? '<br><small>' + E(l.note) + '</small>' : '') + '</td><td>' + U.num(l.qty) + '</td><td>' + U.num(l.price) + (l.disc ? ' - ' + U.num(l.disc) + '%' : '') + '</td><td>' + U.num(l.total) + '</td></tr>').join('') +
          '</tbody></table>' +
          '<div class="dc-inv-tot"><span>الإجمالي ' + U.money(s.subtotal) + '</span><span>الخصم ' + U.money(s.discount) + '</span><b>الصافي ' + U.money(s.net) + '</b></div>' +
          (s.notes ? '<p class="erp-muted">ملاحظات: ' + E(s.notes) + '</p>' : '') +
          (s.status === 'void' && s.voidReason ? '<p class="erp-muted">سبب الإلغاء: ' + E(s.voidReason) + '</p>' : '');
        const actions = [];
        const m = U.modal({ title: 'تفاصيل الفاتورة', body: box, actions: [{ label: 'إغلاق', primary: true }] });
        if (!closed && s.status !== 'void' && isOwner) {
          const acts = m.body.closest('.erp-modal-card').querySelector('.erp-modal-actions');
          const mk = (label, fn) => { const b = document.createElement('button'); b.className = 'erp-btn'; b.textContent = label; b.onclick = () => { m.close(); fn(s); }; acts.insertBefore(b, acts.firstChild); };
          mk('إلغاء الفاتورة', voidInvoice);
          mk('تعديل', editInvoice);
        }
        if (closed && s.status !== 'void') box.insertAdjacentHTML('beforeend', '<p class="erp-muted">اليوم مقفول — الفاتورة دي مبقتش تتعدّل من هنا.</p>');
        if (!isOwner && !closed && s.status !== 'void') box.insertAdjacentHTML('beforeend', '<p class="erp-muted">التعديل والإلغاء لصاحب المتجر بس.</p>');
      }

      /* ---------- تعديل فاتورة (المالك) ---------- */
      function editInvoice(s) {
        const wrap = document.createElement('div');
        wrap.innerHTML =
          '<div class="erp-row"><label>اسم العميلة<input id="de-name" value="' + E(s.customerName || '') + '"></label>' +
          '<label>تليفون العميلة<input id="de-phone" dir="ltr" value="' + E(s.customerPhone || '') + '"></label></div>' +
          '<div class="erp-row"><label>طريقة الدفع<select id="de-pay">' + Object.entries(PAY).map(([k2, v]) => '<option value="' + k2 + '"' + (s.pay === k2 ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label></div>' +
          '<div class="erp-row" id="de-split" hidden><label>كاش<input type="number" min="0" id="de-cash" value="' + (s.split ? +s.split.cash || '' : '') + '"></label>' +
          '<label>فودافون كاش<input type="number" min="0" id="de-voda" value="' + (s.split ? +s.split.vodafone || '' : '') + '"></label>' +
          '<label>إنستاباي<input type="number" min="0" id="de-insta" value="' + (s.split ? +s.split.instapay || '' : '') + '"></label></div>' +
          '<div class="erp-row"><label>ملاحظات<input id="de-notes" value="' + E(s.notes || '') + '"></label></div>' +
          '<p class="erp-muted">تعديل الأصناف أو الأسعار بيتعمل بمرتجع/تبديل من شاشة المرتجعات.</p>';
        const paySel = wrap.querySelector('#de-pay'), splitRow = wrap.querySelector('#de-split');
        const syncSplit = () => { splitRow.hidden = paySel.value !== 'split'; };
        paySel.onchange = syncSplit; syncSplit();
        U.modal({ title: 'تعديل فاتورة #' + U.num(s.no), body: wrap, actions: [
          { label: 'إلغاء' },
          { label: 'حفظ التعديل', primary: true, onClick: async () => {
            if (busy) return false;
            const pay = paySel.value;
            let split = null;
            if (pay === 'split') {
              split = { cash: +wrap.querySelector('#de-cash').value || 0, vodafone: +wrap.querySelector('#de-voda').value || 0, instapay: +wrap.querySelector('#de-insta').value || 0 };
              if (Math.abs(split.cash + split.vodafone + split.instapay - (Number(s.net) || 0)) > 0.01) { U.toast('مجموع التقسيم لازم يساوي ' + U.num(s.net)); return false; }
            }
            const upd = { customerName: wrap.querySelector('#de-name').value.trim() || null, customerPhone: wrap.querySelector('#de-phone').value.trim() || null, pay, split, notes: wrap.querySelector('#de-notes').value.trim() };
            const after = Object.assign({}, s, upd);
            const oldP = parts(s), newP = parts(after);
            const ops = [{ op: 'update', col: 'sales', id: s.id, data: upd }];
            const statsData = {}, cash = ERP.api.accounts && ERP.api.accounts.cashOp;
            ['cash', 'vodafone', 'instapay', 'other'].forEach(k2 => {
              const d = newP[k2] - oldP[k2];
              if (Math.abs(d) > 0.001) statsData['pay_' + k2] = ERP.inc(d);
            });
            /* عكس حركات الخزنة القديمة وتطبيق الجديدة (الإحصائيات بتتظبط بالفرق فوق) */
            if (cash) cashMoves(s, -1).concat(cashMoves(after, 1)).forEach(m => ops.push(...cash({ box: m.box, amount: m.amount, type: 'adjust', ref: 'تعديل فاتورة ' + s.no })));
            if (Object.keys(statsData).length) ops.push({ op: 'update', col: 'dailyStats', id: today, data: statsData });
            busy = true;
            try { await ERP.data.batch(ops); U.toast('التعديل اتحفظ ✓'); await reload(); }
            catch (e) { console.error(e); U.toast('التعديل فشل: ' + (e.code === 'permission-denied' ? 'مفيش صلاحية' : 'راجع النت')); busy = false; return false; }
            busy = false;
          } }
        ] });
      }

      /* ---------- إلغاء فاتورة (المالك): يرجّع المخزون ويعكس الكاش والإحصائيات، والفاتورة تفضل ظاهرة كـ«ملغاة» ---------- */
      async function voidInvoice(s) {
        if (busy) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = '<p>هتلغي فاتورة <b>#' + U.num(s.no) + '</b> بصافي <b>' + U.money(s.net) + '</b>. الأصناف هترجع المخزون، والكاش والإحصائيات هتتعكس. الفاتورة هتفضل ظاهرة بحالة «ملغاة».</p>' +
          '<div class="erp-row"><label>سبب الإلغاء<input id="dv-why" placeholder="لازم تكتب السبب"></label></div>';
        U.modal({ title: 'إلغاء فاتورة #' + U.num(s.no), body: wrap, actions: [
          { label: 'رجوع' },
          { label: 'إلغاء الفاتورة', primary: true, onClick: async () => {
            const why = wrap.querySelector('#dv-why').value.trim();
            if (!why) { U.toast('اكتب سبب الإلغاء'); return false; }
            busy = true;
            try {
              const ops = [{ op: 'update', col: 'sales', id: s.id, data: { status: 'void', voidedAt: Date.now(), voidBy: ERP.user && ERP.user.email, voidReason: why } }];
              if (ERP.api.inventory && ERP.api.inventory.moveOps) {
                await ERP.api.inventory.ready();
                (s.lines || []).forEach(l => {
                  try { ops.push(...ERP.api.inventory.moveOps({ productId: l.id, variant: l.variant || undefined, qty: l.qty, type: 'return', ref: 'إلغاء فاتورة ' + s.no })); }
                  catch (err) {   /* فاتورة قديمة من غير مقاس: رجّع المخزون يدوي (نفس fallback بتاع sales) */
                    ops.push({ op: 'update', col: 'products', id: l.id, data: { stock: ERP.inc(l.qty) } });
                    ops.push({ op: 'set', col: 'stockMoves', id: 'smv' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4), data: { productId: l.id, name: l.name || '', variant: l.variant || null, qty: l.qty, type: 'return', ref: 'إلغاء فاتورة ' + s.no } });
                  }
                });
              }
              const p = parts(s), statsData = { salesCount: ERP.inc(-1), salesTotal: ERP.inc(-(Number(s.net) || 0)), salesDiscount: ERP.inc(-(Number(s.discount) || 0)) };
              const cash = ERP.api.accounts && ERP.api.accounts.cashOp;
              ['cash', 'vodafone', 'instapay', 'other'].forEach(k2 => {
                if (p[k2] > 0.001) statsData['pay_' + k2] = ERP.inc(-p[k2]);
              });
              if (cash) cashMoves(s, -1).forEach(m => ops.push(...cash({ box: m.box, amount: m.amount, type: 'adjust', ref: 'إلغاء فاتورة ' + s.no })));
              (s.lines || []).forEach(l => { statsData['units_' + l.id] = ERP.inc((statsData['units_' + l.id] ? statsData['units_' + l.id].__inc : 0) - l.qty); statsData['rev_' + l.id] = ERP.inc((statsData['rev_' + l.id] ? statsData['rev_' + l.id].__inc : 0) - (Number(l.total) || 0)); });
              ops.push({ op: 'update', col: 'dailyStats', id: today, data: statsData });
              await ERP.data.batch(ops);
              ERP.events.emit('stock:changed', {});
              U.toast('الفاتورة اتلغت ✓'); await reload();
            } catch (e) { console.error(e); U.toast('الإلغاء فشل: ' + (e.code === 'permission-denied' ? 'مفيش صلاحية' : 'راجع النت')); busy = false; return false; }
            busy = false;
          } }
        ] });
      }

      /* ---------- التقفيل / إعادة الفتح ---------- */
      async function closeDay() {
        if (busy) return;
        const c = totals();
        if (!(await U.confirm('تقفيل يومية النهارده؟ مبيعات ' + U.money(c.total) + ' (' + U.num(c.count) + ' فاتورة) · المفروض في الدرج ' + U.money(c.expected) + '. بعد التقفيل الفواتير مبقتش تتعدّل أو تتلغي من الشاشة دي.', 'تقفيل اليومية'))) return;
        busy = true;
        try {
          await ERP.data.save('dailyStats', today, { closed: true, closedAt: Date.now(), closedBy: ERP.user && ERP.user.email, closeCount: c.count, closeTotal: c.total, closeCash: c.expected, closeReturnsCash: c.cashReturns });
          ERP.events.emit('day:closed', { day: today });
          U.toast('اليومية اتقفلت ✓'); await reload();
        } catch (e) { console.error(e); U.toast('التقفيل فشل، راجع النت'); }
        busy = false;
      }
      async function reopenDay() {
        if (busy || !isOwner) return;
        if (!(await U.confirm('إعادة فتح يومية النهارده؟ الفواتير هتبقى تتعدّل وتتلغي من هنا تاني.', 'إعادة فتح'))) return;
        busy = true;
        try {
          await ERP.data.save('dailyStats', today, { closed: false, reopenedAt: Date.now(), reopenedBy: ERP.user && ERP.user.email });
          ERP.events.emit('day:reopened', { day: today });
          U.toast('اليوم اتفتح تاني'); await reload();
        } catch (e) { console.error(e); U.toast('فشل، راجع النت'); }
        busy = false;
      }

      async function reload() { await load(true); paint(); }
      reload().catch(e => { console.error(e); body.innerHTML = '<div class="erp-empty"><h2>حصل خطأ في تحميل اليومية</h2><p>راجع النت وجرّب تاني.</p></div>'; });
    }
  });
})();
