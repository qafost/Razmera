/* وحدة: settings (إعدادات الـ ERP). المالك بس. erpSettings/{name} = { value }.
   ERP.api.settings.get(name) -> القيمة (مع الافتراضي) | set(name, value) | defaults */
(function () {
  const DEFAULTS = {
    priceLists: [{ id: 'retail', label: 'قطاعي', discountPct: 0 }, { id: 'wholesale', label: 'جملة', discountPct: 0 }],
    units: ['قطعة', 'طقم', 'كرتونة'],
    payMethods: [{ id: 'cash', label: 'كاش' }, { id: 'vodafone', label: 'فودافون كاش' }, { id: 'instapay', label: 'إنستاباي' }],
    points: { earnPerEgp: 100, redeemValue: 0 },      // نقطة لكل ١٠٠ ج.م. redeemValue = قيمة النقطة بالجنيه (٠ = الاستبدال مقفول)
    deliveryFees: { default: 100, byGov: {} },
    expenseCategories: ['إيجار', 'شحن', 'تغليف', 'إعلانات', 'مرتبات', 'أخرى'],
    perms: { daycloseCashier: false }
  };
  const GOVS = ['القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','البحيرة','المنوفية','الغربية','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح','شمال سيناء','جنوب سيناء'];
  const store = {};
  const api = (ERP.api.settings = {
    defaults: DEFAULTS, governorates: GOVS,
    async deliveryFee(gov) { const d = await api.get('deliveryFees'); const v = d.byGov && d.byGov[gov]; return typeof v === 'number' ? v : d.default; },
    async get(name) {
      if (!(name in store)) {
        let v = null;
        try { const d = await ERP.data.get('erpSettings', name); v = d && d.value; } catch (e) { /* مفيش صلاحية */ }
        const def = DEFAULTS[name];
        store[name] = v == null ? def : (Array.isArray(def) || typeof def !== 'object' ? v : Object.assign({}, def, v));
      }
      return store[name];
    },
    async set(name, value) { await ERP.data.save('erpSettings', name, { value }); store[name] = value; ERP.events.emit('settings:changed', { name }); },
    /* نسخة عامة من رسوم التوصيل (المتجر ميقدرش يقرا erpSettings): settings/shop. المالك بس بيكتبها. */
    async publishShop() {
      const f = await api.get('deliveryFees');
      const byGov = {}; Object.keys(f.byGov || {}).forEach(g => { if (typeof f.byGov[g] === 'number') byGov[g] = f.byGov[g]; });
      const pm = (await api.get('payMethods')).filter(m => m.id !== 'cash' && m.store === true && String(m.account || '').trim()).map(m => ({ id: m.id, label: m.label, account: String(m.account).trim() }));
      await ERP.data.save('settings', 'shop', { deliveryFees: { default: Number(f.default) || 0, byGov }, payMethods: pm });
    }
  });

  ERP.register({
    id: 'settings', title: 'الإعدادات', perm: 'settings', rail: { label: 'إعدادات', icon: 'gear', order: 90 },
    async render(root) {
      const U = ERP.ui, e = U.esc;
      root.innerHTML = '<div class="m-settings erp-page"><h2 class="erp-h">إعدادات النظام</h2><div id="st-body"></div></div>';
      const body = root.querySelector('#st-body');
      const v = {};
      for (const k of Object.keys(DEFAULTS)) v[k] = JSON.parse(JSON.stringify(await api.get(k)));
      /* الرسوم اللي العميلات بتدفعها دلوقتي فعلًا (قراءة طازة): settings/shop لو اتنشرت، وإلا رسوم الموقع، وإلا ١٠٠.
         null = القراءة فشلت. بتتستخدم في حاجتين: نبدأ منها لو الرسوم عمرها ما اتحفظت هنا، وحارس قبل الحفظ. */
      let liveFee = null;
      try {
        const shop = await ERP.data.getFresh('settings', 'shop');
        if (shop && shop.deliveryFees && typeof shop.deliveryFees.default === 'number') liveFee = shop.deliveryFees.default;
        else {
          const site = await ERP.data.getFresh('settings', 'site');
          liveFee = site && site.deliveryFee !== '' && site.deliveryFee != null && Number(site.deliveryFee) >= 0 ? Number(site.deliveryFee) : 100;
        }
      } catch (e) { liveFee = null; }
      try {
        const raw = await ERP.data.get('erpSettings', 'deliveryFees');
        if (!raw && liveFee != null) v.deliveryFees.default = liveFee;
      } catch (e) { /* الحارس عند الحفظ هيمسك أي اختلاف */ }
      const listEditor = (k, title, hint) => '<div class="erp-card"><h3>' + title + '</h3><div class="m-settings-chips" data-list="' + k + '">' +
        v[k].map((x, i) => '<span class="chip">' + e(typeof x === 'string' ? x : x.label) + '<i data-del="' + k + ':' + i + '">×</i></span>').join('') + '</div>' +
        '<div class="erp-row"><input data-add-in="' + k + '" placeholder="اسم جديد" aria-label="اسم جديد"><button class="erp-btn" data-add="' + k + '">إضافة</button></div><p class="erp-muted">' + hint + '</p></div>';
      const draw = () => {
        body.innerHTML =
          '<div class="erp-card"><h3>قوائم الأسعار</h3><p class="erp-muted">قطاعي هو سعر المنتج. جملة = خصم بنسبة من السعر. الافتراضي صفر لحد ما تحدده.</p>' +
          '<div class="erp-row">' + v.priceLists.map((p, i) => '<label>' + e(p.label) + ' (خصم %)<input type="number" min="0" max="90" data-pl="' + i + '" value="' + (p.discountPct || 0) + '"></label>').join('') + '</div></div>' +
          listEditor('units', 'وحدات القياس', 'بتظهر في الفاتورة وصفحة المنتج.') +
          listEditor('expenseCategories', 'تصنيفات المصروفات', 'بتظهر في سند المصروفات.') +
          '<div class="erp-card"><h3>النقاط</h3><div class="erp-row"><label>نقطة لكل كام جنيه<input type="number" min="1" data-pt="earnPerEgp" value="' + v.points.earnPerEgp + '"></label>' +
          '<label>قيمة النقطة بالجنيه عند الاستبدال (٠ = مقفول)<input type="number" min="0" step="0.1" data-pt="redeemValue" value="' + v.points.redeemValue + '"></label></div></div>' +
          '<div class="erp-card"><h3>التوصيل</h3><div class="erp-row"><label>رسوم التوصيل الافتراضية (ج.م)<input type="number" min="0" data-fee value="' + v.deliveryFees.default + '"></label></div><p class="erp-muted">الرسوم الحالية في الكاشير: ' + (liveFee == null ? 'مقدرتش أقراها' : U.num(liveFee) + ' ج.م') + '</p><details><summary>رسوم لكل محافظة (سيب الخانة فاضية = الرسوم الافتراضية)</summary><div class="erp-row">' + GOVS.map(g => '<label>' + g + '<input type="number" min="0" data-gov="' + g + '" value="' + (typeof v.deliveryFees.byGov[g] === 'number' ? v.deliveryFees.byGov[g] : '') + '"></label>').join('') + '</div></details></div>' +
          '<div class="erp-card"><h3>طرق الدفع</h3><div class="pm-list">' + v.payMethods.map((p, i) => p.id === 'cash'
            ? '<div class="pm-row"><b>' + e(p.label) + '</b><span class="erp-muted">شغال في الكاشير دايمًا</span></div>'
            : '<div class="pm-row"><label class="pm-on"><input type="checkbox" data-pm-on="' + i + '"' + (p.store ? ' checked' : '') + '> ' + e(p.label) + ' في الكاشير</label><input class="pm-acc" data-pm-acc="' + i + '" placeholder="الرقم أو الحساب" value="' + e(p.account || '') + '"></div>').join('') +
          '</div><p class="erp-muted">مبيظهرش في الكاشير غير اللي مفعّلة ومكتوب جنبها رقمها.</p></div>' +
          '<div class="erp-card"><h3>صلاحيات</h3>' +
            '<label class="pm-on"><input type="checkbox" data-perm="daycloseCashier"' + (v.perms.daycloseCashier ? ' checked' : '') + '> الكاشير يقدر يقفل يومية المحل</label>' +
            '<p class="erp-muted">مقفولة افتراضيًا: المالك بس اللي بيقفل اليومية. لو فتحت المفتاح ده الكاشير يقدر كمان.</p></div>' +
            '<button class="erp-btn primary" id="st-save">حفظ الإعدادات</button>';
      };
      draw();
      body.addEventListener('click', async ev => {
        const d = ev.target.closest('[data-del]');
        if (d) { const [k, i] = d.dataset.del.split(':'); v[k].splice(+i, 1); draw(); return; }
        const a = ev.target.closest('[data-add]');
        if (a) { const k = a.dataset.add, inp = body.querySelector('[data-add-in="' + k + '"]'), t = inp.value.trim(); if (t && !v[k].includes(t)) { v[k].push(t); draw(); } return; }
        if (ev.target.id === 'st-save') {
          const newFee = Math.max(0, +body.querySelector('[data-fee]').value || 0);
          if (liveFee == null || newFee !== liveFee) {
            const msg = liveFee == null
              ? 'مقدرتش أقرا رسوم التوصيل الحالية في الكاشير. الحفظ هيخلي ' + newFee + ' ج.م هي الرسوم الافتراضية لكل المحافظات اللي ملهاش رسم خاص. متأكدة؟'
              : 'رسوم التوصيل الافتراضية هتتغير من ' + liveFee + ' لـ ' + newFee + ' ج.م لكل المحافظات اللي ملهاش رسم خاص، وده بيأثر على كل الطلبات الجديدة. متأكدة؟';
            if (!(await U.confirm(msg, 'أيوة، احفظ'))) return;
          }
          body.querySelectorAll('[data-pl]').forEach(i => v.priceLists[+i.dataset.pl].discountPct = Math.max(0, Math.min(90, +i.value || 0)));
          body.querySelectorAll('[data-pt]').forEach(i => v.points[i.dataset.pt] = Math.max(0, +i.value || 0));
          if (!v.points.earnPerEgp) v.points.earnPerEgp = 100;
          body.querySelectorAll('[data-pm-on]').forEach(c => { const m = v.payMethods[+c.dataset.pmOn]; if (m) m.store = c.checked; });
          body.querySelectorAll('[data-pm-acc]').forEach(c => { const m = v.payMethods[+c.dataset.pmAcc]; if (m) m.account = c.value.trim(); });
          body.querySelectorAll('[data-perm]').forEach(c => { v.perms[c.dataset.perm] = c.checked; });
          ERP.permFlags = Object.assign({}, ERP.permFlags, { dayclose: !!(v.perms && v.perms.daycloseCashier) });
          v.deliveryFees.default = Math.max(0, +body.querySelector('[data-fee]').value || 0);
          v.deliveryFees.byGov = {}; body.querySelectorAll('[data-gov]').forEach(i => { if (i.value !== '') v.deliveryFees.byGov[i.dataset.gov] = Math.max(0, +i.value || 0); });
          Promise.all(Object.keys(v).map(k => api.set(k, v[k]))).then(() => api.publishShop()).then(() => { liveFee = newFee; U.toast('اتحفظت الإعدادات'); }).catch(() => U.toast('الحفظ فشل، راجع الصلاحيات'));
        }
      });
    }
  });
})();
