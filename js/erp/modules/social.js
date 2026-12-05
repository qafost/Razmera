/* ============================================================
   وحدة: social — بوستات المنتجات (أتوميشن المحتوى)
   بتدخّل المنتج مرة واحدة، وتطلع منه نسخة لكل قناة مع معاينة تشوفها قبل أي حاجة.
   مفيش نشر من هنا ومفيش اتصال بأي حساب حقيقي: كل اللي بيتحفظ مسودة (social_drafts).
   القنوات: الموقع، فيسبوك، إنستجرام — أوتوماتيك لما يتوصلوا. تيك توك: توليد بس، إنت اللي ترفعه.
   ============================================================ */
(function () {
  const U = ERP.ui;
  const CH = [
    { id: 'site', name: 'الموقع', sub: 'بوست في صفحة المتجر', auto: true, limit: 1400 },
    { id: 'fb', name: 'فيسبوك', sub: 'صفحة المتجر', auto: true, limit: 2000 },
    { id: 'ig', name: 'إنستجرام', sub: 'كابشن وهاشتاجات', auto: true, limit: 2200 },
    { id: 'tiktok', name: 'تيك توك', sub: 'فيديو وكابشن — ترفعهم بإيدك', auto: false, limit: 2200 }
  ];
  const SITE_URL = 'https://qafost.github.io/Razmera/';
  const DKEY = 'social_drafts';   // مفتاح المسودات في erpSettings
  const AR = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
  const money = n => U.money(n);
  const one = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const cut = (s, n) => { s = one(s); return s.length > n ? s.slice(0, n - 1).replace(/[،.\s]+$/, '') + '…' : s; };

  /* ---------- قراءة المنتج ---------- */
  function parts(p) {
    if (Array.isArray(p.sizes) || Array.isArray(p.colors)) return { sizes: p.sizes || [], colors: p.colors || [] };
    const vs = Array.isArray(p.variants) ? p.variants : [];
    const sizes = [], colors = [];
    const isSize = b => /^(xxs|xs|s|m|l|xl|xxl|xxxl)$/i.test(b) || /^[0-9٠-٩]{2,3}$/.test(b);
    vs.forEach(v => {
      const lab = String((v && (v.label || v.key)) || '').trim();
      if (!lab) return;
      lab.split(/[\/\-،,]/).map(s => s.trim()).filter(Boolean).forEach(b => {
        if (isSize(b)) { const k = b.toUpperCase(); if (!sizes.includes(k)) sizes.push(k); }
        else if (!colors.includes(b)) colors.push(b);
      });
    });
    return { sizes, colors };
  }
  const priceLine = p => {
    const pr = Number(p.price) || 0, old = Number(p.oldPrice) || 0;
    return money(pr) + (old > pr ? ' بدل ' + money(old) : '');
  };
  const stockLine = p => {
    const st = Number(p.stock);
    if (!Number.isFinite(st) || st <= 0 || st > 5) return '';
    return 'آخر ' + AR(st) + ' قطع';
  };
  const detail = p => {
    const { sizes, colors } = parts(p);
    return [sizes.length ? 'المقاسات: ' + sizes.join('، ') : '', colors.length ? 'الألوان: ' + colors.join('، ') : ''].filter(Boolean).join('\n');
  };
  const detailOne = p => {
    const { sizes, colors } = parts(p);
    return [sizes.length ? sizes.join(' · ') : '', colors.length ? colors.join(' · ') : ''].filter(Boolean).join('  |  ');
  };
  function tagsFor(p) {
    const out = ['#رازميرا', '#ملابس_حريمي'];
    const cat = one(p.categoryName || p.category || '').replace(/\s+/g, '_');
    if (cat && !/^[0-9a-z-]+$/i.test(cat)) out.push('#' + cat);
    out.push('#توصيل_لكل_المحافظات');
    return out;
  }
  const waLine = ctx => ctx.wa ? 'أو كلمينا واتساب: wa.me/' + ctx.wa : '';

  /* ---------- المولّد: نفس السجل، نسخة لكل قناة ---------- */
  const GEN = {
    site: [
      p => [p.name, p.desc || 'قطعة تستاهليها، وتفاصيلها كلها في الصفحة.', 'السعر: ' + priceLine(p), detail(p), stockLine(p), 'اطلبيها من الموقع، والتوصيل لكل المحافظات.'].filter(Boolean).join('\n'),
      p => ['وصل جديد: ' + p.name, p.desc || '', priceLine(p) + ' — كود ' + (p.code || ''), detail(p), stockLine(p), 'متوفرة دلوقتي في المتجر.'].filter(Boolean).join('\n'),
      p => [p.name + ' من رازميرا', p.desc || 'قطعة هادية، والقماش بيتحسّ في الإيد.', 'السعر: ' + priceLine(p), detail(p), stockLine(p), 'اطلبي دلوقتي قبل ما تخلص.'].filter(Boolean).join('\n')
    ],
    fb: [
      (p, ctx) => [p.name, p.desc || 'قطعة بسيطة وشيك، وبتتلبس كل يوم.', detail(p), 'السعر ' + priceLine(p), stockLine(p), 'اطلبي من الموقع: ' + ctx.url, waLine(ctx)].filter(Boolean).join('\n'),
      (p, ctx) => ['نزلت عندنا ' + p.name + '، ومش هتفضل كتير.', p.desc || '', 'السعر ' + priceLine(p) + '، ' + (detailOne(p) || 'وكل المقاسات متوفرة'), stockLine(p), 'اللينك: ' + ctx.url, waLine(ctx)].filter(Boolean).join('\n'),
      (p, ctx) => [p.name + ' 🤍', p.desc || 'من اللي بيتلبس مرة وتفضل تحبيها.', priceLine(p) + ' — ' + (detailOne(p) || 'متوفرة دلوقتي'), stockLine(p), 'اطلبي من هنا: ' + ctx.url, waLine(ctx)].filter(Boolean).join('\n')
    ],
    ig: [
      p => [p.name, p.desc ? cut(p.desc, 90) : 'قطعة هادية وتفاصيلها تستاهل.', priceLine(p), detailOne(p), stockLine(p), '', 'اطلبي من الموقع — اللينك في البايو.'].filter(s => s !== undefined).join('\n'),
      p => [p.name + ' ✨', cut(p.desc || 'من الجديد اللي وصل رازميرا.', 80), priceLine(p), detailOne(p), stockLine(p), '', 'اطلبي من الموقع — اللينك في البايو.'].filter(s => s !== undefined).join('\n')
    ],
    tiktok: [
      p => [p.name, priceLine(p), 'اطلبي من الموقع — اللينك في البايو.', stockLine(p)].filter(Boolean).join('\n'),
      p => [p.name, cut(p.desc || 'تفاصيلها أحلى من الصورة.', 70), priceLine(p), 'اللينك في البايو.'].filter(Boolean).join('\n')
    ]
  };
  function scenesFor(p) {
    const { sizes, colors } = parts(p);
    const d = [sizes.length ? 'مقاسات ' + sizes.join(' · ') : '', colors.length ? 'ألوان ' + colors.join(' · ') : ''].filter(Boolean).join(' — ');
    return [
      { t: '٠–٢ ث', shot: 'كادر قريب على القماش والتفاصيل', text: p.name },
      { t: '٢–٤ ث', shot: 'القطعة كاملة على المانيكان، لفّة بطيئة', text: cut(p.desc || 'شوفي القماش من قريب', 38) },
      { t: '٤–٦ ث', shot: 'إيد بتقلّب المقاس واللون', text: d || 'كل المقاسات متوفرة' },
      { t: '٦–٨ ث', shot: 'لقطة ثابتة، الاسم والسعر على الشاشة', text: money(p.price) + ' — اطلبي من الموقع' }
    ];
  }
  function generate(p, ch, seed, ctx) {
    const list = GEN[ch] || GEN.site;
    const fn = list[Math.abs(seed) % list.length];
    const text = fn(p, ctx);
    if (ch === 'ig' || ch === 'tiktok') return { text, tags: tagsFor(p), scenes: ch === 'tiktok' ? scenesFor(p) : null };
    return { text, tags: [], scenes: null };
  }
  window.RZ_SOCIAL_GEN = { generate, parts, tagsFor, scenesFor };

  /* ---------- الشاشة ---------- */
  ERP.register({
    id: 'social', title: 'بوستات المنتجات', perm: 'social',
    rail: { label: 'بوستات المنتجات', icon: 'share', order: 26 },
    async render(root) {
      const E = U.esc;
      const S = {
        prod: null, products: [], cats: {}, q: '', drafts: [], draftId: null,
        seeds: { site: 0, fb: 0, ig: 0, tiktok: 0 },
        on: { site: true, fb: true, ig: true, tiktok: true },
        text: {}, tags: {}, scenes: {},
        view: { site: 'text', fb: 'text', ig: 'text', tiktok: 'text' },
        ctx: { url: SITE_URL, wa: '' }
      };
      root.innerHTML = '<div class="m-social erp-page">' +
        '<div class="so-top"><div class="so-title"><h2>بوستات المنتجات</h2>' +
          '<p class="erp-muted">تدخّل المنتج مرة واحدة، وتطلع منه نسخة لكل قناة. كل اللي هنا مسودة — مفيش نشر من غير موافقتك.</p></div>' +
          '<div class="so-actions"><button class="erp-btn" id="so-new">مسودة جديدة</button>' +
          '<button class="erp-btn primary" id="so-save">حفظ المسودة</button></div></div>' +
        '<div class="so-prod" id="so-prod"></div>' +
        '<div class="so-grid" id="so-grid"></div>' +
        '<div class="so-drafts" id="so-drafts"></div></div>';
      const prodEl = root.querySelector('#so-prod');
      const gridEl = root.querySelector('#so-grid');
      const draftsEl = root.querySelector('#so-drafts');

      /* ---------- بيانات ---------- */
      async function load() {
        try {
          const [ps, cs, site] = await Promise.all([
            ERP.data.list('products', { max: 500 }),
            ERP.data.list('categories', { max: 200 }).catch(() => []),
            ERP.data.get('settings', 'site').catch(() => null)
          ]);
          S.products = (ps || []).filter(p => p && p.name);
          (cs || []).forEach(c => { S.cats[c.id] = c.name; });
          if (site && site.whatsapp) S.ctx.wa = String(site.whatsapp).replace(/\D/g, '');
        } catch (e) { S.products = []; }
        try { const box = await ERP.data.get('erpSettings', DKEY); S.drafts = (box && Array.isArray(box.value)) ? box.value : []; }
        catch (e) { S.drafts = []; }
      }

      /* المسودات بتتحفظ في erpSettings/social_drafts (مستند واحد: {value:[...]}).
         الصلاحية دي موجودة أصلاً (قراءة للموظفين، كتابة للمالك) فمفيش قواعد جديدة مطلوبة. */
      async function writeDrafts() {
        await ERP.data.save('erpSettings', DKEY, { value: S.drafts.slice(0, 40) });
      }

      /* ---------- اختيار المنتج ---------- */
      function fromProduct(p) {
        const { sizes, colors } = parts(p);
        return {
          id: p.id, name: p.name || '', code: p.code || p.barcode || '',
          price: Number(p.price) || 0, oldPrice: Number(p.oldPrice) || 0,
          desc: one(p.desc || p.subtitle || ''), image: p.image || '',
          category: p.category || '', categoryName: S.cats[p.category] || '',
          stock: Number(p.stock), sizes, colors
        };
      }
      function setProduct(p, keepDraft) {
        S.prod = fromProduct(p);
        if (!keepDraft) { S.draftId = null; S.seeds = { site: 0, fb: 0, ig: 0, tiktok: 0 }; }
        regenAll();
        drawProd(); drawChannels(); drawDrafts();
      }
      function regenAll() { CH.forEach(c => regen(c.id, true)); }
      function regen(ch, silent) {
        if (!S.prod) return;
        const g = generate(S.prod, ch, S.seeds[ch], S.ctx);
        S.text[ch] = g.text; S.tags[ch] = g.tags || []; S.scenes[ch] = g.scenes;
        if (!silent) { drawChannels(); }
      }
      const fullText = ch => (S.text[ch] || '') + (S.tags[ch] && S.tags[ch].length ? '\n\n' + S.tags[ch].join(' ') : '');

      function pickModal() {
        const list = S.products;
        const body = document.createElement('div');
        body.className = 'so-pick';
        body.innerHTML = '<input class="so-pick-q" id="so-pq" placeholder="دوري بالاسم أو الكود" autocomplete="off">' +
          '<div class="so-pick-list" id="so-pl"></div>' +
          '<p class="erp-muted so-pick-note">المنتج مش موجود؟ اقفلي واختاري «منتج بإيدي» واكتبيه مرة واحدة.</p>';
        let q = '';
        const paint = () => {
          const rows = list.filter(p => !q || ((p.name || '') + ' ' + (p.code || '') + ' ' + (p.barcode || '')).toLowerCase().includes(q)).slice(0, 60);
          const box = body.querySelector('#so-pl');
          box.innerHTML = rows.length ? rows.map(p =>
            '<button class="so-pick-row" data-id="' + E(p.id) + '">' + RZ.img.html(p.image, { w: 38, h: 38, alt: '' }) +
            '<span class="so-pr-t"><b>' + E(p.name) + '</b><small dir="ltr">' + E(p.code || p.barcode || '') + '</small></span>' +
            '<span class="so-pr-p">' + money(p.price) + '</span></button>').join('')
            : '<p class="erp-muted" style="padding:10px 4px">مفيش منتج بالاسم ده.</p>';
        };
        paint();
        body.querySelector('#so-pq').oninput = ev => { q = one(ev.target.value).toLowerCase(); paint(); };
        const m = U.modal({ title: 'اختاري المنتج', body, actions: [{ label: 'إلغاء' }] });
        body.addEventListener('click', ev => {
          const b = ev.target.closest('.so-pick-row'); if (!b) return;
          const p = list.find(x => x.id === b.dataset.id);
          if (p) { setProduct(p); m.close(); }
        });
      }

      /* ---------- منتج بإيدي ---------- */
      function manualModal() {
        const p = S.prod || { name: '', code: '', price: 0, oldPrice: 0, desc: '', image: '', sizes: [], colors: [], stock: null };
        const body = document.createElement('div');
        body.className = 'so-form';
        body.innerHTML =
          '<label class="so-f-full">اسم المنتج<input id="sm-name" value="' + E(p.name) + '"></label>' +
          '<label>الكود<input id="sm-code" dir="ltr" value="' + E(p.code || '') + '"></label>' +
          '<label>السعر<input id="sm-price" type="number" min="0" value="' + (p.price || '') + '"></label>' +
          '<label>السعر قبل الخصم<input id="sm-old" type="number" min="0" value="' + (p.oldPrice || '') + '"></label>' +
          '<label>المقاسات (بفاصلة)<input id="sm-sizes" value="' + E((p.sizes || []).join('، ')) + '"></label>' +
          '<label>الألوان (بفاصلة)<input id="sm-colors" value="' + E((p.colors || []).join('، ')) + '"></label>' +
          '<label class="so-f-full">صورة (لينك أو مسار)<input id="sm-img" dir="ltr" value="' + E(p.image || '') + '"></label>' +
          '<label class="so-f-full">وصف قصير<input id="sm-desc" value="' + E(p.desc || '') + '"></label>';
        U.modal({
          title: 'بيانات المنتج', body,
          actions: [{ label: 'إلغاء' }, {
            label: 'اعملي البوستات', primary: true, onClick: () => {
              const g = id => body.querySelector('#' + id).value;
              const nm = one(g('sm-name'));
              if (!nm) { U.toast('اكتبي اسم المنتج'); return false; }
              const sizes = g('sm-sizes').split(/[،,]/).map(s => one(s)).filter(Boolean);
              const colors = g('sm-colors').split(/[،,]/).map(s => one(s)).filter(Boolean);
              S.prod = { id: '', name: nm, code: one(g('sm-code')), price: Number(g('sm-price')) || 0, oldPrice: Number(g('sm-old')) || 0, desc: one(g('sm-desc')), image: one(g('sm-img')), category: '', categoryName: '', stock: null, sizes, colors };
              S.draftId = null; S.seeds = { site: 0, fb: 0, ig: 0, tiktok: 0 };
              regenAll(); drawProd(); drawChannels(); drawDrafts();
            }
          }]
        });
      }

      /* ---------- كارت المنتج ---------- */
      function drawProd() {
        if (!S.prod) {
          prodEl.innerHTML = '<div class="so-empty"><div class="so-empty-ic">✦</div>' +
            '<b>ابدئي بمنتج</b><p class="erp-muted">اختاري منتج من المتجر، أو اكتبيه بإيدك مرة واحدة — والباقي بيتولّد لوحده.</p>' +
            '<div class="so-empty-act"><button class="erp-btn primary" id="so-pick0">اختاري منتج</button>' +
            '<button class="erp-btn" id="so-manual0">منتج بإيدي</button></div></div>';
          prodEl.querySelector('#so-pick0').onclick = pickModal;
          prodEl.querySelector('#so-manual0').onclick = manualModal;
          return;
        }
        const p = S.prod;
        const chips = []
          .concat((p.sizes || []).map(s => '<i class="so-chip">' + E(s) + '</i>'))
          .concat((p.colors || []).map(c => '<i class="so-chip soft">' + E(c) + '</i>')).join('');
        prodEl.innerHTML = '<div class="so-prod-card">' +
          '<div class="so-p-thumb">' + (p.image ? RZ.img.html(p.image, { w: 62, h: 62, alt: '' }) : '<span class="so-p-ph">' + E((p.name || '؟').slice(0, 1)) + '</span>') + '</div>' +
          '<div class="so-p-t"><div class="so-p-name"><b>' + E(p.name) + '</b>' +
            (p.code ? '<span class="so-p-code" dir="ltr">' + E(p.code) + '</span>' : '') + '</div>' +
            '<div class="so-p-meta"><span class="so-p-price">' + priceLine(p) + '</span>' +
            (chips ? '<span class="so-chips">' + chips + '</span>' : '') +
            (Number(p.stock) > 0 && Number(p.stock) <= 5 ? '<span class="so-p-low">' + stockLine(p) + '</span>' : '') + '</div></div>' +
          '<div class="so-p-act"><button class="erp-btn" id="so-change">تغيير المنتج</button>' +
          '<button class="erp-btn" id="so-manual">تعديل البيانات</button></div></div>';
        prodEl.querySelector('#so-change').onclick = pickModal;
        prodEl.querySelector('#so-manual').onclick = manualModal;
      }

      /* ---------- الكروت ---------- */
      const rowsFor = t => Math.min(12, Math.max(4, Math.ceil(String(t || '').length / 46)));
      function drawChannels() {
        if (!S.prod) { gridEl.innerHTML = ''; return; }
        gridEl.innerHTML = CH.map(c => {
          const on = S.on[c.id], v = S.view[c.id];
          const body = v === 'preview' ? preview(c.id) : editor(c.id);
          const len = fullText(c.id).length;
          return '<article class="so-ch' + (on ? '' : ' is-off') + '" data-ch="' + c.id + '">' +
            '<header class="so-ch-h"><div class="so-ch-n"><b>' + c.name + '</b><small>' + c.sub + '</small>' +
              (c.auto ? '' : '<i class="so-badge">توليد بس</i>') + '</div>' +
              '<div class="so-ch-tools"><button class="so-mini" data-act="copy">نسخ</button>' +
              '<label class="so-sw" title="' + (on ? 'مشغّلة' : 'مقفولة') + '"><input type="checkbox" data-act="on"' + (on ? ' checked' : '') + '><span></span></label></div></header>' +
            '<div class="so-seg"><button data-v="text"' + (v === 'text' ? ' class="on"' : '') + '>النص</button>' +
              '<button data-v="preview"' + (v === 'preview' ? ' class="on"' : '') + '>المعاينة</button></div>' +
            '<div class="so-ch-body">' + body + '</div>' +
            '<footer class="so-ch-f"><span class="so-count' + (len > c.limit ? ' over' : '') + '">' + U.num(len) + ' / ' + U.num(c.limit) + '</span>' +
              '<button class="so-mini" data-act="again">صياغة تانية</button></footer></article>';
        }).join('');
        growAll();
      }
      /* الصندوق بيكبر على قد النص، فمفيش سكرول جوه صندوق صغير */
      function grow(el) { el.style.height = 'auto'; el.style.height = Math.min(420, Math.max(120, el.scrollHeight + 2)) + 'px'; }
      function growAll() { gridEl.querySelectorAll('.so-txt').forEach(grow); }
      function editor(ch) {
        const E = U.esc, c = CH.find(x => x.id === ch);
        const tags = (S.tags[ch] || []).join(' ');
        return '<textarea class="so-txt" data-f="text" rows="' + rowsFor(S.text[ch]) + '">' + E(S.text[ch] || '') + '</textarea>' +
          ((ch === 'ig' || ch === 'tiktok') ? '<div class="so-tagline"><span>هاشتاجات</span><input class="so-tags" data-f="tags" dir="rtl" value="' + E(tags) + '"></div>' : '') +
          (ch === 'tiktok' ? sceneList() : '') +
          (c.auto ? '' : '<p class="so-hint">مفيش نشر من هنا: بنجهّز الفيديو والكابشن، وإنت ترفعهم من تطبيق تيك توك.</p>');
      }
      function sceneList() {
        const sc = S.scenes.tiktok || [];
        if (!sc.length) return '';
        return '<div class="so-scenes"><b class="so-sc-h">مشاهد الفيديو</b>' + sc.map((s, i) =>
          '<div class="so-scene"><span class="so-sc-t">' + U.esc(s.t) + '</span>' +
          '<span class="so-sc-b"><b>' + U.esc(s.text) + '</b><small>' + U.esc(s.shot) + '</small></span></div>').join('') + '</div>';
      }

      /* ---------- المعاينات ---------- */
      const nl = t => U.esc(t || '').replace(/\n/g, '<br>');
      function preview(ch) {
        const p = S.prod, E = U.esc;
        const text = S.text[ch] || '', tags = (S.tags[ch] || []).join(' ');
        const img = p.image ? '<img src="' + E(p.image) + '" alt="" loading="lazy">' : '<span class="so-ph2"></span>';
        if (ch === 'site') {
          return '<div class="so-pv so-pv-site"><span class="so-pv-lbl">بوست في صفحة المتجر</span>' +
            '<div class="so-site-in">' + img + '<div class="so-site-t"><b>' + E(p.name) + '</b><p>' + nl(text) + '</p>' +
            '<span class="so-site-cta">اطلبي من الموقع</span></div></div></div>';
        }
        if (ch === 'fb') {
          return '<div class="so-pv so-pv-fb"><div class="so-fb-h"><span class="so-av">R</span>' +
            '<div class="so-fb-n"><b>رازميرا</b><small>الآن · 🌐</small></div></div>' +
            '<p class="so-fb-t">' + nl(text) + '</p>' + img +
            '<div class="so-fb-f"><span>أعجبني</span><span>تعليق</span><span>مشاركة</span></div></div>';
        }
        if (ch === 'ig') {
          return '<div class="so-pv so-pv-ig"><div class="so-ig-h"><span class="so-av">R</span><b>razmera</b></div>' +
            '<div class="so-ig-img">' + img + '</div>' +
            '<p class="so-ig-t"><b>razmera</b> ' + nl(text) + (tags ? '<br><span class="so-ig-tags">' + E(tags) + '</span>' : '') + '</p></div>';
        }
        return '<div class="so-pv so-pv-tt"><div class="so-tt-frame">' + img +
          '<div class="so-tt-ov"><b>' + E(p.name) + '</b><span>' + priceLine(p) + '</span></div></div>' +
          '<div class="so-tt-cap"><p>' + nl(text) + '</p>' + (tags ? '<span class="so-ig-tags">' + E(tags) + '</span>' : '') +
          '<small class="erp-muted">ده الغلاف. الفيديو نفسه بيتولّد في المرحلة اللي بعد كده.</small></div></div>';
      }

      /* ---------- المسودات ---------- */
      function drawDrafts() {
        const list = S.drafts || [];
        draftsEl.innerHTML = '<div class="so-d-head"><h3>المسودات</h3><span class="erp-muted">' + U.num(list.length) + ' مسودة محفوظة</span></div>' +
          (list.length ? '<div class="so-d-list">' + list.map(d => {
            const p = d.product || {};
            const chs = CH.filter(c => d.channels && d.channels[c.id] && d.channels[c.id].on).map(c => '<i class="so-chip tiny">' + c.name + '</i>').join('');
            return '<div class="so-d-row' + (d.id === S.draftId ? ' cur' : '') + '" data-id="' + E(d.id) + '">' +
              '<div class="so-d-t"><b>' + E(p.name || 'من غير اسم') + '</b><small>' + U.date(d.updatedAt || d.createdAt, true) + '</small></div>' +
              '<div class="so-d-ch">' + chs + '<i class="so-st">مسودة</i></div>' +
              '<div class="so-d-act"><button class="erp-btn" data-d="open">فتح</button>' +
              '<button class="erp-btn so-del" data-d="del">حذف</button></div></div>';
          }).join('') + '</div>'
            : '<p class="erp-muted so-d-empty">لسه مفيش مسودات. اعتبري كل بوست بتعمليه هنا مسودة لحد ما تحفظيه.</p>');
      }
      draftsEl.addEventListener('click', async ev => {
        const row = ev.target.closest('.so-d-row'); if (!row) return;
        const d = S.drafts.find(x => x.id === row.dataset.id); if (!d) return;
        const act = (ev.target.dataset || {}).d;
        if (act === 'del') {
          if (!await U.confirm('حذف مسودة «' + ((d.product || {}).name || '') + '»؟', 'حذف')) return;
          const before = S.drafts;
          S.drafts = S.drafts.filter(x => x.id !== d.id);
          if (S.draftId === d.id) S.draftId = null;
          try { await writeDrafts(); drawDrafts(); U.toast('اتحذفت'); }
          catch (e) { S.drafts = before; drawDrafts(); U.toast('مقدرتش أحذف: ' + (e.message || e)); }
          return;
        }
        if (act === 'open') {
          S.prod = Object.assign({}, d.product || {});
          S.draftId = d.id;
          S.seeds = {}; S.text = {}; S.tags = {}; S.scenes = {};
          CH.forEach(c => {
            const cc = (d.channels || {})[c.id] || {};
            S.on[c.id] = cc.on !== false;
            S.seeds[c.id] = Number(cc.seed) || 0;
            S.text[c.id] = cc.text != null ? cc.text : '';
            S.tags[c.id] = cc.tags || [];
          });
          S.scenes.tiktok = d.scenes || scenesFor(S.prod);
          drawProd(); drawChannels(); drawDrafts();
          U.toast('فتحنا المسودة');
        }
      });

      /* ---------- الأحداث ---------- */
      gridEl.addEventListener('click', async ev => {
        const card = ev.target.closest('.so-ch'); if (!card) return;
        const ch = card.dataset.ch, act = (ev.target.dataset || {}).act;
        if (ev.target.dataset && ev.target.dataset.v) {
          S.view[ch] = ev.target.dataset.v; drawChannels(); return;
        }
        if (act === 'copy') {
          const t = fullText(ch);
          try { await navigator.clipboard.writeText(t); U.toast('اتنسخ نص ' + (CH.find(c => c.id === ch) || {}).name); }
          catch (e) { U.toast('المتصفح منع النسخ — انسخيه من الصندوق'); }
          return;
        }
        if (act === 'again') { S.seeds[ch] = (S.seeds[ch] || 0) + 1; regen(ch); U.toast('صياغة تانية'); return; }
      });
      gridEl.addEventListener('input', ev => {
        const card = ev.target.closest('.so-ch'); if (!card) return;
        const ch = card.dataset.ch, f = ev.target.dataset.f;
        if (f === 'text') {
          S.text[ch] = ev.target.value;
          const c = CH.find(x => x.id === ch);
          const len = fullText(ch).length;
          const cnt = card.querySelector('.so-count');
          if (cnt) { cnt.textContent = U.num(len) + ' / ' + U.num(c.limit); cnt.classList.toggle('over', len > c.limit); }
          grow(ev.target);
        }
        if (f === 'tags') S.tags[ch] = one(ev.target.value).split(/\s+/).filter(Boolean);
      });
      gridEl.addEventListener('change', ev => {
        const card = ev.target.closest('.so-ch'); if (!card) return;
        if ((ev.target.dataset || {}).act === 'on') {
          S.on[card.dataset.ch] = ev.target.checked;
          card.classList.toggle('is-off', !ev.target.checked);
        }
      });

      root.querySelector('#so-save').onclick = async () => {
        if (!S.prod) { U.toast('اختاري منتج الأول'); return; }
        const now = Date.now();
        const id = S.draftId || ('sd' + now.toString(36) + Math.random().toString(36).slice(2, 6));
        const data = { id, productId: S.prod.id || '', product: S.prod, status: 'draft', channels: {}, scenes: S.scenes.tiktok || [], createdAt: now, updatedAt: now };
        CH.forEach(c => { data.channels[c.id] = { on: !!S.on[c.id], text: S.text[c.id] || '', tags: S.tags[c.id] || [], seed: S.seeds[c.id] || 0 }; });
        const i = S.drafts.findIndex(d => d.id === id);
        if (i >= 0) data.createdAt = S.drafts[i].createdAt || now;
        const next = S.drafts.filter(d => d.id !== id);
        next.unshift(data);
        const before = S.drafts;
        S.drafts = next; S.draftId = id;
        try { await writeDrafts(); drawDrafts(); U.toast(i >= 0 ? 'اتحدّثت المسودة' : 'اتحفظت مسودة'); }
        catch (e) { S.drafts = before; drawDrafts(); U.toast('فشل الحفظ: ' + (e.message || e)); }
      };
      root.querySelector('#so-new').onclick = () => { S.prod = null; S.draftId = null; drawProd(); drawChannels(); drawDrafts(); pickModal(); };

      await load();
      drawProd(); drawChannels(); drawDrafts();
    }
  });
})();
