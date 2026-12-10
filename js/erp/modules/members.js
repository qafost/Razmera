/* وحدة: members (الأعضاء — حسابات العملاء المسجّلن في المتجر). المالك بس.
   بتقرا users/{uid} (قاعدة الأمان بتسمح للمالك). النشاط (سلة/مفضلة/آخر طلب) بيظهر
   بس لو العضوة وافقت — زي سياسة الخصوصية.
   بتجمع كمان طلبات المتجر وفواتير المحل اللي بنفس رقمها. */
(function () {
  const localPh = raw => { const d = String(raw || '').replace(/\D/g, ''); return d.length >= 10 ? '0' + d.slice(-10) : d; };
  const waLink = raw => {
    let d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.charAt(0) === '0') d = '20' + d.slice(1);
    else if (d.indexOf('20') !== 0 && d.length <= 10) d = '20' + d;
    return 'https://wa.me/' + d;
  };

  ERP.register({
    id: 'members', title: 'الأعضاء', perm: 'settings', rail: { label: 'الأعضاء', icon: 'user', order: 86 },
    async render(root) {
      const U = ERP.ui, e = U.esc;
      root.innerHTML = '<div class="m-members erp-page"><h2 class="erp-h">الأعضاء</h2><div id="mb-body"><p class="erp-muted">بتحمّل…</p></div></div>';
      const body = root.querySelector('#mb-body');
      let users = [], orders = [], sales = [], prods = [], carts = [], q = '', denied = false;

      async function load(force) {
        try { users = await ERP.data.list('users', { force: !!force, max: 400 }); denied = false; }
        catch (err) { users = []; denied = true; }
        try { orders = await ERP.data.list('orders', { force: !!force, max: 400 }); } catch (err) { orders = []; }
        try { sales = await ERP.data.list('sales', { force: !!force, max: 400 }); } catch (err) { sales = []; }
        try { prods = await ERP.data.list('products', { force: !!force, max: 800 }); } catch (err) { prods = []; }
        try { carts = await ERP.data.list('carts', { force: !!force, max: 500 }); } catch (err) { carts = []; }
      }

      /* اسم المنتج من مفتاح السلة/المفضلة (id المنتج أو كوده) */
      const pname = id => { const k = String(id || ''); const p = prods.find(x => x.id === k) || prods.find(x => String(x.code || '') === k); return p && p.name ? p.name : k; };
      const provOf = u => u.provider === 'whatsapp' ? 'واتساب' : u.provider === 'google' ? 'جوجل' : (u.provider || '—');
      const nameOf = u => u.name || (u.provider === 'whatsapp' ? 'دخلت بالواتساب' : 'بدون اسم');
      const phoneOf = u => u.phone || (/^\+?\d{10,15}$/.test(u.id || '') ? u.id : '');
      /* سلة الزايرة الحيّة: أحدث سلة مربوطة بالحساب أو اللي على الجهاز */
      const DAY7 = Date.now() - 7 * 864e5;
      const liveCart = u => {
        const mine = carts.filter(c => c && c.uid && u.id && c.uid === u.id);
        if (!mine.length) return null;
        return mine.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))[0];
      };
      const cartItems = c => Array.isArray(c && c.items) ? c.items : [];
      const cartTotal = c => cartItems(c).reduce((t, i) => t + (Number(i.qty) || 0) * (Number(priceOf(i.id)) || 0), 0);
      const priceOf = id => { const k = String(id || ''); const p = prods.find(x => x.id === k) || prods.find(x => String(x.code || '') === k); return p ? Number(p.price) || 0 : 0; };
      const isOwner = () => !!(ERP.user && ERP.user.role === 'owner');
      /* مسح سلة (للمالك بس): بيحذف مستند carts/{code} نهائيًا — السلة بترجع فاضية
         عند الزائرة في أول تحديث، وبتختفي من كارت «السلال النشطة». */
      async function deleteCart(id) {
        if (!isOwner()) return U.toast('مسح السلال للمالك بس');
        const ok = await U.confirm('تمسح السلة دي؟ الزائرة هتلاقي سلتها فاضية.', 'امسح');
        if (!ok) return;
        try {
          await ERP.data.remove('carts', id);
          carts = carts.filter(c => c.id !== id);
          U.toast('اتمسحت');
          draw();
        } catch (err) {
          U.toast('مش قادر يمسحها — جرّب تاني');
        }
      }
      function cartsCard() {
        const rows = activeCarts().slice(0, 20);
        if (!rows.length) return '<div class="erp-card"><h3>السلال النشطة</h3><p class="erp-muted">مفيش سلال في آخر ٧ أيام.</p></div>';
        const who = c => {
          const u = c.uid ? users.find(x => x.id === c.uid) : null;
          return u ? (nameOf(u) || 'عضوة') : 'زائر';
        };
        return '<div class="erp-card"><h3>السلال النشطة <small class="erp-muted">(آخر ٧ أيام — الأحدث الأول)</small></h3>' +
          '<table class="erp-table"><thead><tr><th>مين</th><th>اللي في السلة</th><th>قطعة</th><th>الإجمالي</th><th>آخر تحديث</th><th></th></tr></thead><tbody>' +
          rows.map(c => '<tr><td>' + e(who(c)) + '</td><td>' + cartItems(c).map(i => e(pname(i.id)) + ' ×' + U.num(i.qty)).join('، ') +
            '</td><td>' + U.num(Number(c.count) || 0) + '</td><td>' + U.money(cartTotal(c)) + '</td><td>' +
            U.date(new Date(Number(c.updatedAt)).toISOString(), true) + '</td><td class="mb-acts">' +
            (isOwner() ? '<button class="erp-btn mb-del" data-delcart="' + e(c.id) + '">مسح السلة</button>' : '') + '</td></tr>').join('') +
          '</tbody></table></div>';
      }
      const activeCarts = () => carts.filter(c => c && Number(c.updatedAt) > DAY7 && cartItems(c).length)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      const myOrders = u => { const k = localPh(phoneOf(u)); return k ? orders.filter(o => localPh(o.phone) === k).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : []; };
      const mySales = u => { const k = localPh(phoneOf(u)); return k ? sales.filter(s => localPh(s.customerPhone) === k).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)) : []; };

      function draw() {
        if (denied) {
          body.innerHTML = '<div class="erp-card"><p class="erp-muted">مقدرتش أقرا الأعضاء. القايمة دي للمالك بس — قواعد Firestore بتسمح للمالك أو لصاحب الحساب نفسه.</p></div>';
          return;
        }
        const needle = q.trim().toLowerCase();
        const list = users.filter(u => !needle || ((u.name || '') + ' ' + phoneOf(u) + ' ' + localPh(phoneOf(u)) + ' ' + (u.email || '')).toLowerCase().includes(needle));
        /* مجاميع الأعضاء: كل رقم مرة واحدة حتى لو اتكرر */
        const seenPh = {}, web = { n: 0, sum: 0 }, shop = { n: 0, sum: 0 };
        users.forEach(u => {
          const k = localPh(phoneOf(u));
          if (!k || seenPh[k]) return; seenPh[k] = 1;
          myOrders(u).forEach(o => { web.n++; if (o.status !== 'cancelled') web.sum += Number(o.total) || 0; });
          mySales(u).forEach(x => { shop.n++; shop.sum += Number(x.net) || 0; });
        });
        body.innerHTML = '<div class="erp-cards mb-stats"><div class="erp-stat"><span>عدد الأعضاء</span><b>' + U.num(users.length) + '</b></div>' +
          '<div class="erp-stat"><span>سلال نشطة (٧ أيام)</span><b>' + U.num(activeCarts().length) + '</b><small>' + U.num(activeCarts().reduce((n, c) => n + (Number(c.count) || 0), 0)) + ' قطعة</small></div>' +
          '<div class="erp-stat"><span>طلباتهم من المتجر</span><b>' + U.money(web.sum) + '</b><small>' + U.num(web.n) + ' طلب</small></div>' +
          '<div class="erp-stat"><span>تعاملهم في المحل</span><b>' + U.money(shop.sum) + '</b><small>' + U.num(shop.n) + ' فاتورة</small></div></div>' +
          cartsCard() +
          '<div class="erp-card"><div class="erp-row"><label>بحث (اسم / موبايل / إيميل)<input id="mb-q" value="' + e(q) + '" placeholder="اكتب للبحث"></label>' +
          '<button class="erp-btn" id="mb-ref">تحديث</button></div>' +
          '<p class="erp-muted mb-hint">دول الأعضاء اللي عملوا حساب في المتجر. عملاء المحل عندهم شاشة لوحدها. الطلبات والفواتير بتتجمع بالرقم.</p></div>' +
          '<div class="erp-card mb-scroll"><table class="erp-table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>الإيميل</th><th>الدخول</th><th>التسجيل</th><th>الطلبات</th><th></th></tr></thead><tbody>' +
          (list.length ? list.map(u => {
            const os = myOrders(u);
            const sum = os.filter(o => o.status !== 'cancelled').reduce((t, o) => t + (Number(o.total) || 0), 0);
            const ph = phoneOf(u);
            return '<tr><td><b>' + e(nameOf(u)) + '</b></td><td dir="ltr">' + (ph ? e(localPh(ph)) : '<span class="erp-muted">لسه ماحطّتش رقمها</span>') + '</td>' +
              '<td dir="ltr" class="mb-mail">' + (e(u.email || '') || '—') + '</td><td>' + e(provOf(u)) + '</td><td>' + (u.joinedAt ? U.date(u.joinedAt) : '—') + '</td>' +
              '<td>' + (os.length ? U.num(os.length) + ' · ' + U.money(sum) : '—') + '</td>' +
              '<td class="mb-acts"><button class="erp-btn" data-mb="' + e(u.id) + '">الملف</button>' + (ph ? '<a class="erp-btn" href="' + e(waLink(ph)) + '" target="_blank" rel="noopener">واتساب</a>' : '') + '</td></tr>';
          }).join('') : '<tr><td colspan="7" class="erp-muted">' + (users.length ? 'مفيش نتايج للبحث.' : 'لسه مفيش أعضاء مسجّلن — أي حد بيدخل بحسابه ويحط رقمه بيظهر هنا.') + '</td></tr>') + '</tbody></table></div>';
        body.querySelector('#mb-ref').onclick = async () => { await load(true); draw(); U.toast('اتحدّث'); };
        const qi = body.querySelector('#mb-q');
        qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; draw(); const n = body.querySelector('#mb-q'); n.focus(); n.setSelectionRange(pos, pos); };
        body.querySelectorAll('[data-mb]').forEach(b => b.onclick = () => profile(users.find(x => x.id === b.dataset.mb)));
        body.querySelectorAll('[data-delcart]').forEach(b => b.onclick = () => deleteCart(b.dataset.delcart));
      }

      function profile(u) {
        if (!u) return;
        const os = myOrders(u), ss = mySales(u);
        const live = os.filter(o => o.status !== 'cancelled');
        const webSpend = live.reduce((t, o) => t + (Number(o.total) || 0), 0);
        const shopSpend = ss.reduce((t, s) => t + (Number(s.net) || 0), 0);
        const ph = phoneOf(u);
        const row = (k, v) => '<div class="mb-row"><span>' + k + '</span><b>' + v + '</b></div>';
        const act = u.activity || null;
        const lc = liveCart(u);
        const cartSrc = lc ? cartItems(lc) : (act && Array.isArray(u.activity.cart) ? u.activity.cart : []);
        const cartTxt = cartSrc.length
          ? cartSrc.map(c => e(pname(c.id)) + ' ×' + U.num(c.qty)).join('<br>') +
            (lc ? '<br><b>الإجمالي ' + U.money(cartTotal(lc)) + '</b> · آخر تحديث ' + U.date(new Date(Number(lc.updatedAt)).toISOString(), true) : '')
          : 'فاضية';
        const wishTxt = act && Array.isArray(u.activity.wishlist) && u.activity.wishlist.length
          ? u.activity.wishlist.map(w => e(pname(w))).join('<br>') : 'فاضية';
        const wrap = document.createElement('div');
        wrap.className = 'mb-profile';
        wrap.innerHTML =
          '<div class="erp-card"><h3>بياناتها</h3>' +
            row('الموبايل', ph ? '<span dir="ltr">' + e(localPh(ph)) + '</span>' : 'لسه ماحطّتش رقمها') +
            row('الإيميل', u.email ? '<span dir="ltr">' + e(u.email) + '</span>' : '—') +
            row('طريقة الدخول', e(provOf(u))) +
            row('تاريخ التسجيل', u.joinedAt ? U.date(u.joinedAt, true) : '—') +
            row('آخر دخول', (u.lastLoginAt || u.updatedAt) ? U.date(u.lastLoginAt || u.updatedAt, true) : '—') + '</div>' +
          '<div class="erp-card"><h3>ملخصها</h3>' +
            row('طلبات المتجر', U.num(os.length) + (live.length ? ' · ' + U.money(webSpend) : '')) +
            row('فواتير المحل', U.num(ss.length) + (ss.length ? ' · ' + U.money(shopSpend) : '')) +
            row('إجمالي التعامل', U.money(webSpend + shopSpend)) +
            row('آخر طلب', os[0] ? U.date(os[0].createdAt, true) : '—') + '</div>' +
          '<div class="erp-card"><h3>نشاطها (بموافقتها)</h3>' + (act
            ? row('آخر نشاط', u.activity.lastVisit ? U.date(u.activity.lastVisit, true) : '—') + row('السلة دلوقتي', cartTxt) + row('المفضلة', wishTxt) +
              (u.activity.lastOrder ? row('سلة آخر طلب', '<span dir="ltr">' + e(u.activity.lastOrder.code || '') + '</span>') : '')
            : '<p class="erp-muted">' + (okConsent ? 'وافقت، ولسه مفيش نشاط اتسجل.' : 'ما وافقتش على حفظ السلة والمفضلة، فمفيش بيانات نشاط.') + '</p>') + '</div>' +
          '<div class="erp-card"><h3>طلبات المتجر</h3>' + (os.length
            ? os.map(o => '<div class="mb-order"><b dir="ltr">' + e(o.code) + '</b><span>' + U.date(o.createdAt, true) + ' · ' + U.money(o.total) + '</span></div>').join('')
            : '<p class="erp-muted">مفيش طلبات بنفس رقمها لسه.</p>') + '</div>' +
          '<div class="erp-card"><h3>فواتير المحل</h3>' + (ss.length
            ? ss.map(s => '<div class="mb-order"><b dir="ltr">#' + e(String(s.no || s.id)) + '</b><span>' + U.date(s.createdAt, true) + ' · ' + U.money(s.net) + '</span></div>').join('')
            : '<p class="erp-muted">مفيش فواتير بنفس رقمها.</p>') + '</div>';
        U.modal({ title: nameOf(u), body: wrap, actions: [{ label: 'إغلاق' }].concat(ph ? [{ label: 'واتساب', primary: true, onClick: () => { window.open(waLink(ph), '_blank', 'noopener'); return false; } }] : []) });
      }

      await load(false);
      draw();
    }
  });
})();
