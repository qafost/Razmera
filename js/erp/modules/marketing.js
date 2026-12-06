/* وحدة: marketing (كوبونات، عروض، قوايم واتساب). المالك بس.
   coupons/{CODE} = {code, kind:'pct'|'amount', value, minSubtotal, startsAt, endsAt, maxUses, uses, active, note}
   offers/{id}    = {label, scope:'product'|'category', targetId, pct, startsAt, endsAt, active}
   ERP.api.marketing: applyCoupon(code,{subtotal}) -> {ok,discount,msg} | useOps(code) -> ops | unuseOps(code) -> ops | activeOffers() */
(function () {
  const U = ERP.ui, e = U.esc;
  const day = t => t ? new Date(t).getTime() : null;
  const api = (ERP.api.marketing = {
    async applyCoupon(code, cart) {
      code = String(code || '').trim().toUpperCase();
      if (!code) return { ok: false, discount: 0, msg: 'اكتب الكود' };
      /* الكود بيتحول لـ document id — رموز غريبة بترمي خطأ،
         فبنرفضه بهدوء برسالة بدل ما نكسر الفاتورة. */
      if (!/^[A-Z0-9_-]{2,30}$/.test(code)) return { ok: false, discount: 0, msg: 'الكود فيه رموز مش مسموحة' };
      const c = await ERP.data.get('coupons', code);
      const now = Date.now(), sub = Number(cart && cart.subtotal) || 0;
      if (!c || c.active === false) return { ok: false, discount: 0, msg: 'الكود مش موجود' };
      if (c.startsAt && now < c.startsAt) return { ok: false, discount: 0, msg: 'الكود لسه ما بدأش' };
      if (c.endsAt && now > c.endsAt + 864e5 - 1) return { ok: false, discount: 0, msg: 'الكود انتهى' };
      if (c.maxUses && (c.uses || 0) >= c.maxUses) return { ok: false, discount: 0, msg: 'الكود خلّص عدد مرات الاستخدام' };
      if (c.minSubtotal && sub < c.minSubtotal) return { ok: false, discount: 0, msg: 'الحد الأدنى للفاتورة ' + U.money(c.minSubtotal) };
      const d = c.kind === 'pct' ? Math.round(sub * c.value) / 100 : Math.min(c.value, sub);
      return { ok: true, discount: Math.min(d, sub), msg: 'اتطبّق الكود ' + code, code };
    },
    useOps(code) { const id = this.cleanCode(code); return id ? [{ op: 'update', col: 'coupons', id, data: { uses: ERP.inc(1) } }] : []; },
    unuseOps(code) { const id = this.cleanCode(code); return id ? [{ op: 'update', col: 'coupons', id, data: { uses: ERP.inc(-1) } }] : []; },
    cleanCode(code) { const id = String(code == null ? '' : code).trim().toUpperCase(); return /^[A-Z0-9_-]{2,30}$/.test(id) ? id : ''; },
    async activeOffers() {
      const now = Date.now();
      return (await ERP.data.list('offers')).filter(o => o.active !== false && (!o.startsAt || now >= o.startsAt) && (!o.endsAt || now <= o.endsAt + 864e5));
    }
  });
  const dateVal = t => t ? U.dayKey(t) : '';

  ERP.register({
    id: 'marketing', title: 'التسويق والكوبونات', perm: 'marketing', rail: { label: 'تسويق', icon: 'tag', order: 70 },
    render(root) {
      root.innerHTML = '<div class="m-marketing erp-page"><h2 class="erp-h">التسويق</h2>' +
        '<div class="m-mk-tabs"><button class="erp-btn primary" data-t="c">أكواد الخصم</button><button class="erp-btn" data-t="o">العروض</button><button class="erp-btn" data-t="w">قوايم واتساب</button></div><div id="mk-body"></div></div>';
      const body = root.querySelector('#mk-body'); let tab = 'c';
      const tabs = root.querySelector('.m-mk-tabs');
      tabs.onclick = ev => { const b = ev.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; tabs.querySelectorAll('button').forEach(x => x.classList.toggle('primary', x === b)); draw(); };

      async function coupons() {
        const list = await ERP.data.list('coupons', { force: true });
        body.innerHTML = '<div class="erp-card"><h3>كود جديد</h3><div class="erp-row"><label>الكود<input id="k-code" dir="ltr" placeholder="RAZ10"></label>' +
          '<label>النوع<select id="k-kind"><option value="pct">نسبة %</option><option value="amount">مبلغ ثابت</option></select></label><label>القيمة<input id="k-val" type="number" min="1"></label>' +
          '<label>أقل فاتورة<input id="k-min" type="number" min="0"></label><label>من<input id="k-from" type="date"></label><label>لحد<input id="k-to" type="date"></label><label>أقصى استخدام<input id="k-max" type="number" min="0" placeholder="من غير حد"></label>' +
          '<button class="erp-btn primary" id="k-add">حفظ</button></div></div><div class="erp-card"><table class="erp-table"><thead><tr><th>الكود</th><th>الخصم</th><th>أقل فاتورة</th><th>الصلاحية</th><th>الاستخدام</th><th></th></tr></thead><tbody>' +
          (list.map(c => '<tr><td dir="ltr"><b>' + e(c.id) + '</b></td><td>' + (c.kind === 'pct' ? U.num(c.value) + '%' : U.money(c.value)) + '</td><td>' + (c.minSubtotal ? U.money(c.minSubtotal) : '-') + '</td><td>' + (c.startsAt ? U.date(c.startsAt) : 'دايمًا') + ' → ' + (c.endsAt ? U.date(c.endsAt) : 'مفتوح') + '</td><td>' + U.num(c.uses || 0) + (c.maxUses ? ' / ' + U.num(c.maxUses) : '') + '</td><td><button class="erp-btn" data-tog="' + e(c.id) + '">' + (c.active === false ? 'تفعيل' : 'إيقاف') + '</button></td></tr>').join('') || '<tr><td colspan="6" class="erp-muted">لسه مفيش أكواد.</td></tr>') + '</tbody></table></div>';
        body.querySelector('#k-add').onclick = async () => {
          const code = body.querySelector('#k-code').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''), val = +body.querySelector('#k-val').value, kind = body.querySelector('#k-kind').value;
          if (!code || !(val > 0)) return U.toast('اكتب كود صالح (حروف إنجليزي وأرقام) وقيمة');
          if (kind === 'pct' && val > 100) return U.toast('النسبة لازم تكون أقل من ١٠٠');
          if (await ERP.data.get('coupons', code)) return U.toast('الكود ده موجود');
          await ERP.data.save('coupons', code, { code, kind, value: val, minSubtotal: +body.querySelector('#k-min').value || 0, startsAt: day(body.querySelector('#k-from').value), endsAt: day(body.querySelector('#k-to').value), maxUses: +body.querySelector('#k-max').value || 0, uses: 0, active: true });
          U.toast('اتحفظ الكود'); coupons();
        };
        body.onclick = async ev => { const b = ev.target.closest('[data-tog]'); if (!b) return; const c = list.find(x => x.id === b.dataset.tog); await ERP.data.save('coupons', c.id, { active: c.active === false }); coupons(); };
      }

      async function offers() {
        const list = await ERP.data.list('offers', { force: true });
        const prods = await ERP.data.list('products'), cats = await ERP.data.list('categories');
        const opt = (arr, k) => arr.map(x => '<option value="' + e(x.id) + '">' + e(x.name || x.id) + '</option>').join('');
        body.innerHTML = '<div class="erp-card"><h3>عرض جديد</h3><div class="erp-row"><label>الاسم<input id="o-label"></label><label>على<select id="o-scope"><option value="category">قسم</option><option value="product">منتج</option></select></label>' +
          '<label>اختار<select id="o-target"></select></label><label>خصم %<input id="o-pct" type="number" min="1" max="90"></label><label>من<input id="o-from" type="date"></label><label>لحد<input id="o-to" type="date"></label><button class="erp-btn primary" id="o-add">حفظ</button></div>' +
          '<p class="erp-muted">العرض بيتسجّل هنا ويتطبّق في شاشة الفاتورة. تطبيقه على سعر المتجر الأونلاين محتاج ربط تاني.</p></div>' +
          '<div class="erp-card"><table class="erp-table"><thead><tr><th>العرض</th><th>على</th><th>الخصم</th><th>الفترة</th><th></th></tr></thead><tbody>' +
          (list.map(o => '<tr><td>' + e(o.label) + '</td><td>' + (o.scope === 'product' ? 'منتج ' : 'قسم ') + e(o.targetName || o.targetId) + '</td><td>' + U.num(o.pct) + '%</td><td>' + (o.startsAt ? U.date(o.startsAt) : '-') + ' → ' + (o.endsAt ? U.date(o.endsAt) : '-') + '</td><td><button class="erp-btn" data-otog="' + o.id + '">' + (o.active === false ? 'تفعيل' : 'إيقاف') + '</button></td></tr>').join('') || '<tr><td colspan="5" class="erp-muted">لسه مفيش عروض.</td></tr>') + '</tbody></table></div>';
        const fill = () => { body.querySelector('#o-target').innerHTML = opt(body.querySelector('#o-scope').value === 'product' ? prods : cats); };
        body.querySelector('#o-scope').onchange = fill; fill();
        body.querySelector('#o-add').onclick = async () => {
          const pct = +body.querySelector('#o-pct').value, label = body.querySelector('#o-label').value.trim(), scope = body.querySelector('#o-scope').value, sel = body.querySelector('#o-target');
          if (!label || !(pct > 0 && pct <= 90) || !sel.value) return U.toast('اكتب اسم ونسبة وحدد الهدف');
          await ERP.data.save('offers', null, { label, scope, targetId: sel.value, targetName: sel.selectedOptions[0].textContent, pct, startsAt: day(body.querySelector('#o-from').value), endsAt: day(body.querySelector('#o-to').value), active: true });
          U.toast('اتحفظ العرض'); offers();
        };
        body.onclick = async ev => { const b = ev.target.closest('[data-otog]'); if (!b) return; const o = list.find(x => x.id === b.dataset.otog); await ERP.data.save('offers', o.id, { active: o.active === false }); offers(); };
      }

      async function wa() {
        const cs = await ERP.data.list('customers');
        body.innerHTML = '<div class="erp-card"><h3>قايمة عملاء + رسالة</h3><div class="erp-row"><label>الشريحة<select id="w-seg"><option value="all">كل العملاء</option><option value="wholesale">الجملة</option><option value="top">الأكتر شراء (أعلى ١٠)</option><option value="idle">ما اشترتش من ٦٠ يوم</option><option value="points">عندها نقاط</option></select></label></div>' +
          '<label class="m-mk-msg">الرسالة<textarea id="w-msg" rows="3" placeholder="اكتب الرسالة بنفسك"></textarea></label><p class="erp-muted">بتفتح واتساب برسالة جاهزة لكل عميلة وإنت بتضغط إرسال. مفيش إرسال تلقائي.</p><div id="w-list"></div></div>';
        const draw = () => {
          const seg = body.querySelector('#w-seg').value, msg = body.querySelector('#w-msg').value, now = Date.now();
          let r = cs.filter(c => c.phone);
          if (seg === 'wholesale') r = r.filter(c => c.type === 'wholesale');
          if (seg === 'top') r = r.slice().sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0)).slice(0, 10);
          if (seg === 'idle') r = r.filter(c => c.lastPurchaseAt && now - c.lastPurchaseAt > 60 * 864e5);
          if (seg === 'points') r = r.filter(c => (c.points || 0) > 0);
          const link = ERP.api.customers ? ERP.api.customers.waLink : (p, t) => '#';
          body.querySelector('#w-list').innerHTML = '<p>' + U.num(r.length) + ' عميلة</p>' + r.map(c => '<div class="m-mk-row"><span>' + e(c.name) + '</span><span dir="ltr">' + e(c.phone) + '</span><a class="erp-btn" target="_blank" rel="noopener" href="' + link(c.phone, msg.replace(/\{الاسم\}/g, c.name)) + '">ابعت</a></div>').join('');
        };
        body.querySelector('#w-seg').onchange = draw; body.querySelector('#w-msg').oninput = draw; draw();
      }
      const draw = () => tab === 'c' ? coupons() : tab === 'o' ? offers() : wa();
      draw();
    }
  });
})();
