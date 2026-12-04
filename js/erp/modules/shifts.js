/* ============================================================
   وحدة: shifts (تقفيل اليوم / الورديات). بتملك: shifts.
   الوردية بتبدأ من وقت آخر تقفيل (أو بداية النهارده). المفروض في الدرج =
   عهدة + كاش طلبات اتسلّمت + كاش فواتير مبيعات + مقبوضات − مرتجع كاش − مصروفات.
   القراءة: طلبات (مخبّأة)، sales/salesReturns/vouchers من بداية الوردية بس، وdailyStats لليوم.
   ============================================================ */
(function () {
  ERP.register({
    id: 'shifts', title: 'تقفيل اليوم', perm: 'shifts', bar: [{ label: 'تقفيل اليوم', order: 90, end: true }],
    render(root) {
      const U = ERP.ui, E = U.esc;
      root.innerHTML = '<div class="m-shifts erp-page"><h2 class="erp-h">تقفيل اليوم</h2><div class="ms-body"><p class="erp-muted">بحسب الوردية...</p></div></div>';
      const body = root.querySelector('.ms-body');
      const cashOf = s => s.pay === 'cash' ? (Number(s.net) || 0) : s.pay === 'split' && s.split ? (Number(s.split.cash) || 0) : 0;
      async function load() {
        const hist = (await ERP.data.list('shifts', { orderBy: ['closedAt', 'desc'], max: 30 })).sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)));
        const t0 = new Date(); t0.setHours(0, 0, 0, 0);
        const start = hist.length ? new Date(hist[0].closedAt) : t0, iso = start.toISOString();
        /* بدل ما نقرا ٢٠٠ طلب كل مرة: طلبات الوردية بس + اللي اتسلّم في الوردية + اللي في الطريق */
        let orders, deliveredNow, shipped;
        try {
          const r = await Promise.all([
            ERP.data.list('orders', { where: ['createdAt', '>=', iso], max: 300 }),
            ERP.data.list('orders', { where: ['deliveredAt', '>=', iso], max: 300 }),
            ERP.data.list('orders', { where: ['status', '==', 'shipped'], max: 200 })
          ]);
          orders = r[0]; deliveredNow = r[1]; shipped = r[2];
        } catch (e) {   /* طلبات قديمة متخزّنة بشكل تاني: نرجع للقراءة القديمة */
          orders = await ERP.data.list('orders', { orderBy: ['createdAt', 'desc'], max: 200 });
          deliveredNow = []; shipped = orders.filter(o => o.status === 'shipped');
        }
        const [sales, rets, vouchers, today] = await Promise.all([
          ERP.data.list('sales', { where: ['createdAt', '>=', start.getTime()] }),
          ERP.data.list('salesReturns', { where: ['createdAt', '>=', start.getTime()] }),
          ERP.data.list('vouchers', { where: ['createdAt', '>=', start.getTime()] }),
          ERP.stats.range(U.dayKey(), U.dayKey())
        ]);
        const seen = {};
        const dl = orders.concat(deliveredNow).filter(o => {
          if (seen[o.id]) return false; seen[o.id] = 1;
          return o.status === 'delivered' && String(o.deliveredAt || o.createdAt) >= iso;
        });
        const inP = orders, sh = shipped;
        const c = {
          start, newOrders: inP.length, cancelled: inP.filter(o => o.status === 'cancelled').length, delivered: dl.length,
          cashOrders: dl.reduce((s, o) => s + (Number(o.total) || 0), 0), salesCount: sales.length, salesTotal: sales.reduce((s, x) => s + (Number(x.net) || 0), 0),
          cashSales: sales.reduce((s, x) => s + cashOf(x), 0), refunds: rets.reduce((s, r) => s + Math.max(0, Number(r.net) || 0), 0) - rets.reduce((s, r) => s + Math.max(0, -(Number(r.net) || 0)), 0),
          expenses: vouchers.filter(v => v.kind !== 'receipt').reduce((s, v) => s + (Number(v.amount) || 0), 0), receipts: vouchers.filter(v => v.kind === 'receipt').reduce((s, v) => s + (Number(v.amount) || 0), 0),
          pendingCount: sh.length, pendingCash: sh.reduce((s, o) => s + (Number(o.total) || 0), 0)
        };
        const d = today[0] || {}, defOpen = hist.length && hist[0].counted != null ? hist[0].counted : 0;
        const k = (l, v) => '<div class="erp-stat"><span>' + l + '</span><b>' + v + '</b></div>';
        body.innerHTML = '<p class="erp-muted">الوردية الحالية من ' + U.date(start, true) + ' لحد دلوقتي</p>' +
          '<div class="erp-cards">' + k('طلبات جديدة', U.num(c.newOrders)) + k('اتسلّمت', U.num(c.delivered)) + k('ملغية', U.num(c.cancelled)) + k('فواتير مبيعات', U.num(c.salesCount) + ' · ' + U.money(c.salesTotal)) + k('كاش الطلبات المسلّمة', U.money(c.cashOrders)) + k('لسه في الطريق (مش اتحصّل)', U.num(c.pendingCount) + ' · ' + U.money(c.pendingCash)) + '</div>' +
          '<div class="erp-card"><h3>جرد الدرج</h3><div class="erp-row"><label>العهدة (أول الوردية)<input type="number" id="ms-open" value="' + defOpen + '"></label><label>الكاش الفعلي في الدرج<input type="number" id="ms-count" placeholder="عدّي الفلوس واكتبيها"></label><label>ملاحظات<input id="ms-note"></label></div><div class="ms-calc"></div>' +
          '<div class="erp-row" style="margin-top:12px"><button class="erp-btn primary" id="ms-close">تقفيل الوردية</button><button class="erp-btn" id="ms-print">طباعة</button></div></div>' +
          '<div class="erp-card"><h3>ملخص النهارده</h3><p>مبيعات ' + U.money(d.salesTotal || 0) + ' · مصروفات ' + U.money(d.expensesTotal || 0) + ' · مرتجع ' + U.money(d.returnsTotal || 0) + ' · طلبات اتسلّمت ' + U.num(d.ordersCount || 0) + '</p></div>' +
          '<div class="erp-card"><h3>الورديات اللي اتقفلت</h3>' + (hist.length ? '<table class="erp-table"><thead><tr><th>رقم</th><th>من</th><th>لحد</th><th>المفروض</th><th>الفعلي</th><th>الفرق</th></tr></thead><tbody>' + hist.slice(0, 30).map(s => '<tr><td dir="ltr">' + E(s.id) + '</td><td>' + U.date(s.startedAt, true) + '</td><td>' + U.date(s.closedAt, true) + '</td><td>' + U.money(s.expected) + '</td><td>' + U.money(s.counted) + '</td><td class="' + (s.diff === 0 ? 'ms-ok' : 'ms-bad') + '">' + (s.diff === 0 ? 'مظبوط' : (s.diff > 0 ? 'زيادة ' : 'عجز ') + U.money(Math.abs(s.diff))) + '</td></tr>').join('') + '</tbody></table>' : '<p class="erp-muted">لسه مفيش ورديات اتقفلت.</p>') + '</div>';
        const nums = () => {
          const opening = parseFloat(body.querySelector('#ms-open').value) || 0, cr = body.querySelector('#ms-count').value, counted = cr === '' ? null : parseFloat(cr) || 0;
          const expected = opening + c.cashOrders + c.cashSales + c.receipts - c.refunds - c.expenses;
          return { opening, counted, expected, diff: counted === null ? null : Math.round((counted - expected) * 100) / 100 };
        };
        const paint = () => {
          const n = nums(), ln = (l, v, g) => '<div class="ms-ln' + (g ? ' g' : '') + '"><span>' + l + '</span><b>' + v + '</b></div>';
          body.querySelector('.ms-calc').innerHTML = ln('العهدة', U.money(n.opening)) + ln('+ كاش الطلبات المسلّمة', U.money(c.cashOrders)) + ln('+ كاش فواتير المبيعات', U.money(c.cashSales)) + ln('+ مقبوضات', U.money(c.receipts)) + ln('− مرتجع كاش', U.money(c.refunds)) + ln('− مصروفات', U.money(c.expenses)) + ln('المفروض في الدرج', U.money(n.expected), 1) +
            ln('الفرق', n.diff === null ? 'اكتبي الكاش الفعلي' : n.diff === 0 ? 'مظبوط ✓' : (n.diff > 0 ? 'زيادة ' : 'عجز ') + U.money(Math.abs(n.diff)), 1);
        };
        body.querySelectorAll('#ms-open,#ms-count').forEach(i => i.oninput = paint); paint();
        body.querySelector('#ms-print').onclick = () => window.print();
        body.querySelector('#ms-close').onclick = async () => {
          const n = nums(); if (n.counted === null) return U.toast('اكتبي الكاش الفعلي الأول');
          if (!(await U.confirm('تقفيل الوردية؟ ' + (n.diff === 0 ? 'الدرج مظبوط.' : (n.diff > 0 ? 'زيادة ' : 'عجز ') + U.money(Math.abs(n.diff))), 'تقفيل'))) return;
          const now = new Date(), p = x => String(x).padStart(2, '0'), id = 'S-' + now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate()) + '-' + p(now.getHours()) + p(now.getMinutes());
          await ERP.data.save('shifts', id, { startedAt: start.toISOString(), closedAt: now.toISOString(), newOrders: c.newOrders, deliveredCount: c.delivered, cancelledCount: c.cancelled, cashOrders: c.cashOrders, manualSales: c.cashSales, salesCount: c.salesCount, receipts: c.receipts, refunds: c.refunds, expenses: c.expenses, opening: n.opening, expected: n.expected, counted: n.counted, diff: n.diff, notes: body.querySelector('#ms-note').value.trim(), closedBy: ERP.user && ERP.user.email });
          U.toast('اتقفلت الوردية ✓'); load();
        };
      }
      load();
    }
  });
})();
