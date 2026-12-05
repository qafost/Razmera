/* وحدة: content (محتوى الموقع + المود النشط). المالك بس.
   بتكتب في settings/site و media/* — نفس اللي كانت صفحة الأدمن بتعمله.
   المتجر بيقرا المحتوى من باقة الكتالوج، فبعد الحفظ بنطلب نشر (ERP.catalog.schedule).
   ملاحظة: القيم الافتراضية تحت نسخة من DEFAULT_SETTINGS في js/data.js — لو اتغيرت هناك تتغير هنا. */
(function () {
  const DEF = {
    announce: ['توصيل لكل المحافظات', 'الدفع عند الاستلام', 'تغليف سري'],
    heroCaption: 'مجموعة الموسم الجديدة',
    heroCta: 'تسوّقي الآن ←',
    bannerTitle: 'قطع تُقتنى',
    bannerText: 'خامات مختارة وتفاصيل مدروسة، من أول غرزة لآخر تغليف.',
    bannerCta: 'اكتشفي قصة رازميرا',
    secNew: 'وصل حديثًا',
    secCats: 'تسوّقي حسب القسم',
    secBest: 'الأكثر مبيعًا',
    footerTagline: 'صُنع بحب في القاهرة',
    promises: ['تغليف سري', 'توصيل لكل المحافظات', 'الدفع عند الاستلام'],
    heroMain: null, heroTile1: null, heroTile2: null
  };
  const HERO = [
    { field: 'heroMain', key: 'hero-slide-1', label: 'صورة الهيرو الرئيسية' },
    { field: 'heroTile1', key: 'hero-slide-2', label: 'المربع الأول' },
    { field: 'heroTile2', key: 'hero-slide-3', label: 'المربع التاني' }
  ];

  ERP.register({
    id: 'content', title: 'محتوى الموقع', perm: 'settings', rail: { label: 'الموقع', icon: 'home', order: 85 },
    async render(root) {
      const U = ERP.ui, e = U.esc;
      root.innerHTML = '<div class="m-content erp-page"><h2 class="erp-h">محتوى الموقع</h2><div id="ct-body"><p class="erp-muted">بتحمّل…</p></div></div>';
      const body = root.querySelector('#ct-body');
      let s = {}, pending = {};   // field -> dataUrl | null (null = إزالة)

      try { s = Object.assign({}, DEF, (await ERP.data.get('settings', 'site')) || {}); }
      catch (err) { s = Object.assign({}, DEF); }

      const val = k => e(s[k] == null ? '' : s[k]);
      const arr = (k, i) => e((Array.isArray(s[k]) ? s[k][i] : '') || '');

      body.innerHTML =
        '<div class="erp-card"><h3>المود الموسمي</h3><div class="ct-themes" id="ct-themes"></div></div>' +
        '<div class="erp-card"><h3>الشريط العلوي</h3><div class="erp-row"><label>جملة ١<input id="ct-an1" value="' + arr('announce', 0) + '"></label><label>جملة ٢<input id="ct-an2" value="' + arr('announce', 1) + '"></label><label>جملة ٣<input id="ct-an3" value="' + arr('announce', 2) + '"></label></div></div>' +
        '<div class="erp-card"><h3>الهيرو</h3><div class="erp-row"><label>العنوان<input id="ct-hero-cap" value="' + val('heroCaption') + '"></label><label>زرار الهيرو<input id="ct-hero-go" value="' + val('heroCta') + '"></label></div>' +
          '<div class="ct-heroes">' + HERO.map(h => '<div class="ct-hero"><b>' + h.label + '</b><div class="ct-prev" id="ct-prev-' + h.field + '"></div>' +
            '<label class="erp-btn ct-file">ارفعي صورة<input type="file" accept="image/*" data-herofile="' + h.field + '" hidden></label>' +
            '<button class="erp-btn" data-heroclear="' + h.field + '">شيل الصورة</button></div>').join('') + '</div></div>' +
        '<div class="erp-card"><h3>البانر</h3><div class="erp-row"><label>العنوان<input id="ct-ban-t" value="' + val('bannerTitle') + '"></label><label>الزرار<input id="ct-ban-c" value="' + val('bannerCta') + '"></label></div>' +
          '<label class="ct-full">النص<textarea id="ct-ban-x" rows="2">' + val('bannerText') + '</textarea></label></div>' +
        '<div class="erp-card"><h3>عناوين الأقسام</h3><div class="erp-row"><label>وصل حديثًا<input id="ct-sec-new" value="' + val('secNew') + '"></label><label>تسوّقي حسب القسم<input id="ct-sec-cats" value="' + val('secCats') + '"></label><label>الأكثر مبيعًا<input id="ct-sec-best" value="' + val('secBest') + '"></label></div></div>' +
        '<div class="erp-card"><h3>الوعود والفوتر</h3><div class="erp-row"><label>وعد ١<input id="ct-pr1" value="' + arr('promises', 0) + '"></label><label>وعد ٢<input id="ct-pr2" value="' + arr('promises', 1) + '"></label><label>وعد ٣<input id="ct-pr3" value="' + arr('promises', 2) + '"></label></div>' +
          '<label class="ct-full">جملة الفوتر<input id="ct-footer" value="' + val('footerTagline') + '"></label></div>' +
        '<div class="erp-card"><div class="erp-row"><button class="erp-btn primary" id="ct-save">حفظ المحتوى</button><a class="erp-btn" href="../index.html" target="_blank" rel="noopener">شوفي المتجر</a><span class="erp-muted">الحفظ بيبعت المحتوى للمتجر على طول.</span></div></div>';

      /* ---------- المود ---------- */
      const themes = (window.RAZMERA_THEMES && window.RAZMERA_THEMES.THEMES) || [];
      const cur = s.theme || 'default';
      const tEl = body.querySelector('#ct-themes');
      tEl.innerHTML = themes.length
        ? themes.map(t => '<button class="ct-theme' + (t.id === cur ? ' on' : '') + '" data-theme-pick="' + e(t.id) + '"><span class="ct-dots">' +
            (t.dots || []).map(c => '<i style="background:' + e(c) + '"></i>').join('') + '</span><b>' + e(t.name) + '</b><small>' + e(t.desc || '') + '</small>' +
            (t.id === cur ? '<span class="ct-on">شغال دلوقتي</span>' : '') + '</button>').join('')
        : '<p class="erp-muted">قايمة المودات مش متاحة هنا. المود الحالي: ' + e(cur) + '</p>';
      tEl.querySelectorAll('[data-theme-pick]').forEach(b => b.onclick = async () => {
        const id = b.dataset.themePick;
        try { await ERP.data.save('settings', 'site', { theme: id }); s.theme = id; await ERP.catalog.schedule(); U.toast('المود اتغير'); await this.render(root); }
        catch (err) { U.toast('فشل تغيير المود: ' + (err.message || err)); }
      });

      /* ---------- صور الهيرو ---------- */
      const drawPrev = field => {
        const el = body.querySelector('#ct-prev-' + field);
        if (!el) return;
        const u = (field in pending) ? pending[field] : null;
        el.innerHTML = u ? RZ.img.html(u, { w: 96, h: 64 }) : '<span class="erp-muted">' + (s[field] ? 'محفوظة' : 'الافتراضية') + '</span>';
      };
      HERO.forEach(h => drawPrev(h.field));
      body.querySelectorAll('[data-herofile]').forEach(inp => inp.onchange = async ev => {
        const f = ev.target.files[0]; if (!f) return;
        try { pending[ev.target.dataset.herofile] = await RZ.img.compress(f, { maxDim: 1400, maxBytes: 220000 }); drawPrev(ev.target.dataset.herofile); }
        catch (err) { U.toast('مقدرتش أقرا الصورة'); }
      });
      body.querySelectorAll('[data-heroclear]').forEach(b => b.onclick = () => { pending[b.dataset.heroclear] = null; drawPrev(b.dataset.heroclear); });

      /* ---------- الحفظ ---------- */
      body.querySelector('#ct-save').onclick = async () => {
        const g = id => body.querySelector('#' + id).value.trim();
        const btn = body.querySelector('#ct-save');
        btn.disabled = true;
        const patch = {
          announce: [g('ct-an1'), g('ct-an2'), g('ct-an3')],
          heroCaption: g('ct-hero-cap'), heroCta: g('ct-hero-go'),
          bannerTitle: g('ct-ban-t'), bannerText: g('ct-ban-x'), bannerCta: g('ct-ban-c'),
          secNew: g('ct-sec-new'), secCats: g('ct-sec-cats'), secBest: g('ct-sec-best'),
          footerTagline: g('ct-footer'),
          promises: [g('ct-pr1'), g('ct-pr2'), g('ct-pr3')]
        };
        try {
          for (const h of HERO) {
            if (!(h.field in pending)) continue;
            const data = pending[h.field];
            if (data) {
              const ver = h.key + '@' + Date.now().toString(36);
              await ERP.data.save('media', ver, { data });
              patch[h.field] = ver;
            } else {
              patch[h.field] = null;
            }
          }
          await ERP.data.save('settings', 'site', patch);
          Object.assign(s, patch);
          pending = {};
          await ERP.catalog.schedule();
          U.toast('اتحفظ المحتوى ✓ وطلبنا نشر المتجر');
        } catch (err) {
          U.toast('الحفظ ما تمش: ' + (err.message || err));
        }
        btn.disabled = false;
      };
    }
  });
})();
