/* وحدة: invdesign — محرر شكل الفاتورة المطبوعة.
   تعدّل الشعار والهيدر والفوتر واللون والخط والحدود والحقول والأعمدة،
   والمعاينة جنبك بتتحدث فورًا، وتقدر تطبع أو تحفظ PDF على طول.
   التصميم بيتحفظ في settings/print، وصفحة الفاتورة العامة بتقراه من هناك. */
(function () {
  const SAMPLE = {
    num: 'INV-1042', createdAt: new Date().toISOString(),
    name: 'منة الله سيد', phone: '01012345678', gov: 'القاهرة', address: 'مدينة نصر، شارع عباس العقاد',
    orderCode: 'RZ-1042',
    items: [{ name: 'طقم ساتان كلاسيك', qty: 2, price: 850 }, { name: 'روب حرير بحزام', qty: 1, price: 960 }, { name: 'قميص نوم قطن', qty: 1, price: 650 }],
    subtotal: 3310, delivery: 70, total: 3380
  };

  function printDoc(html, size) {
    const w = window.open('', '_blank');
    if (!w) return false;
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<link href="https://fonts.googleapis.com/css2?family=Marcellus&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet">' +
      '<style>' + window.RZ_PRINT.CSS + (size === '80' ? '@page{size:80mm auto;margin:4mm}' : '@page{size:A4;margin:10mm}') +
      'body{margin:0;background:#fff}</style></head><body>' + html +
      '<scr' + 'ipt>window.onload=function(){setTimeout(function(){window.print()},350)}</scr' + 'ipt></body></html>');
    w.document.close();
    return true;
  }

  ERP.register({
    id: 'invdesign', title: 'تصميم الفاتورة', perm: 'settings',
    rail: { label: 'تصميم الفاتورة', icon: 'receipt', order: 27 },
    async render(root) {
      const U = ERP.ui, e = U.esc, P = window.RZ_PRINT;
      let d = P.merge({});
      try { const saved = await ERP.data.get('settings', 'print'); if (saved) d = P.merge(saved); } catch (err) { /* أول مرة */ }
      let view = new URLSearchParams(location.search).get('size') === '80' ? '80' : (d.size || 'a4');

      root.innerHTML = '<div class="m-invdesign erp-page">' +
        '<div class="ivd-top"><div class="ivd-title"><h2>تصميم الفاتورة المطبوعة</h2>' +
          '<p class="erp-muted">اللي بتشوفه هنا هو اللي بيطلع في الطباعة وفي لينك الفاتورة اللي تبعتها للعميلة.</p></div>' +
          '<div class="ivd-actions"><div class="ivd-seg" id="ivd-size">' +
            '<button data-size="a4" class="' + (view === 'a4' ? 'on' : '') + '">A4</button>' +
            '<button data-size="80" class="' + (view === '80' ? 'on' : '') + '">٨٠ مم</button></div>' +
            '<button class="erp-btn" id="ivd-print">طباعة / PDF</button>' +
            '<button class="erp-btn primary" id="ivd-save">حفظ</button></div></div>' +
        '<div class="ivd-grid">' +
          '<div class="ivd-controls" id="ivd-controls"></div>' +
          '<div class="ivd-preview"><div class="ivd-stage" id="ivd-stage"></div></div>' +
        '</div></div>';

      const controls = root.querySelector('#ivd-controls');
      const stage = root.querySelector('#ivd-stage');

      function paint() {
        stage.innerHTML = P.render(SAMPLE, Object.assign({}, d, { size: view }));
        stage.className = 'ivd-stage' + (view === '80' ? ' is-80' : '');
      }

      function drawControls() {
        const f = d.fields, c = d.columns;
        controls.innerHTML =
          '<section class="erp-card ivd-card"><h3>الشعار</h3>' +
            '<div class="ivd-seg" id="ivd-logo">' +
              ['wordmark|كلمة RAZMERA', 'custom|شعار من جهازك', 'none|بدون'].map(x => {
                const [v, l] = x.split('|');
                return '<button data-logo="' + v + '" class="' + (d.logoMode === v ? 'on' : '') + '">' + l + '</button>';
              }).join('') + '</div>' +
            (d.logoMode === 'custom' ? '<div class="ivd-file"><input type="file" id="ivd-logo-file" accept="image/*"><span class="erp-muted" id="ivd-logo-note">' + (d.logo ? 'الشعار محفوظ ✓' : 'اختاري صورة') + '</span></div>' : '') +
            '<label class="ivd-range">حجم الشعار <b id="ivd-ls-val">' + d.logoSize + 'px</b>' +
              '<input type="range" id="ivd-ls" min="50" max="220" step="5" value="' + d.logoSize + '"></label>' +
          '</section>' +
          '<section class="erp-card ivd-card"><h3>الهيدر والفوتر</h3>' +
            '<label>سطر الهيدر ١<input id="ivd-h1" value="' + e(d.header1) + '" placeholder="مثال: رازميرا — لانجري وهوم وير"></label>' +
            '<label>سطر الهيدر ٢<input id="ivd-h2" value="' + e(d.header2) + '" placeholder="مثال: واتساب 01550218946"></label>' +
            '<label>سطر الفوتر ١<input id="ivd-f1" value="' + e(d.footer1) + '"></label>' +
            '<label>سطر الفوتر ٢<input id="ivd-f2" value="' + e(d.footer2) + '"></label>' +
          '</section>' +
          '<section class="erp-card ivd-card"><h3>الشكل</h3>' +
            '<div class="ivd-inline"><label class="ivd-color">لون الفاتورة <input type="color" id="ivd-accent" value="' + e(d.accent) + '"></label>' +
              '<div class="ivd-swatches">' + ['#C9A227', '#1B1B1B', '#7A5C2E', '#2E6B5A', '#8C2F39'].map(col =>
                '<button class="ivd-sw" data-accent="' + col + '" style="background:' + col + '" aria-label="' + col + '"></button>').join('') + '</div></div>' +
            '<label class="ivd-range">حجم الخط <b id="ivd-fs-val">' + d.fontSize + 'px</b>' +
              '<input type="range" id="ivd-fs" min="11" max="18" step="1" value="' + d.fontSize + '"></label>' +
            '<div class="ivd-seg" id="ivd-borders">' +
              [['none', 'بدون حدود'], ['light', 'خفيف'], ['strong', 'واضح']].map(x =>
                '<button data-border="' + x[0] + '" class="' + (d.borders === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
          '</section>' +
          '<section class="erp-card ivd-card"><h3>الحقول اللي تظهر</h3><div class="ivd-checks">' +
            P.FIELDS.map(x => '<label class="ivd-check"><input type="checkbox" data-field="' + x[0] + '"' + (f[x[0]] ? ' checked' : '') + '><span>' + x[1] + '</span></label>').join('') +
            '</div>' +
            '<div class="ivd-two"><label>اسم البائع<input id="ivd-seller" value="' + e(d.seller) + '" placeholder="اسم اللي بتبيع"></label>' +
            '<label>الرقم الضريبي<input id="ivd-tax" value="' + e(d.taxNo) + '" dir="ltr" placeholder="اختياري"></label></div>' +
          '</section>' +
          '<section class="erp-card ivd-card"><h3>أعمدة الأصناف</h3><div class="ivd-checks">' +
            P.COLS.map(x => '<label class="ivd-check"><input type="checkbox" data-col="' + x[0] + '"' + (c[x[0]] ? ' checked' : '') + '><span>' + x[1] + '</span></label>').join('') +
          '</div><p class="erp-muted ivd-note">اسم الصنف بيظهر دايمًا.</p></section>' +
          '<button class="erp-btn ivd-reset" id="ivd-reset">استرجاع الشكل الافتراضي</button>';

        const on = (sel, ev, fn) => { const el = controls.querySelector(sel); if (el) el.addEventListener(ev, fn); };
        controls.querySelectorAll('[data-logo]').forEach(b => b.onclick = () => { d.logoMode = b.dataset.logo; drawControls(); paint(); });
        on('#ivd-ls', 'input', ev => { d.logoSize = Number(ev.target.value); controls.querySelector('#ivd-ls-val').textContent = d.logoSize + 'px'; paint(); });
        on('#ivd-fs', 'input', ev => { d.fontSize = Number(ev.target.value); controls.querySelector('#ivd-fs-val').textContent = d.fontSize + 'px'; paint(); });
        on('#ivd-h1', 'input', ev => { d.header1 = ev.target.value; paint(); });
        on('#ivd-h2', 'input', ev => { d.header2 = ev.target.value; paint(); });
        on('#ivd-f1', 'input', ev => { d.footer1 = ev.target.value; paint(); });
        on('#ivd-f2', 'input', ev => { d.footer2 = ev.target.value; paint(); });
        on('#ivd-accent', 'input', ev => { d.accent = ev.target.value; paint(); });
        on('#ivd-seller', 'input', ev => { d.seller = ev.target.value; paint(); });
        on('#ivd-tax', 'input', ev => { d.taxNo = ev.target.value; paint(); });
        controls.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => { d.accent = b.dataset.accent; const i = controls.querySelector('#ivd-accent'); if (i) i.value = d.accent; paint(); });
        controls.querySelectorAll('[data-border]').forEach(b => b.onclick = () => { d.borders = b.dataset.border; drawControls(); paint(); });
        controls.querySelectorAll('[data-field]').forEach(cb => cb.onchange = () => { d.fields[cb.dataset.field] = cb.checked; paint(); });
        controls.querySelectorAll('[data-col]').forEach(cb => cb.onchange = () => { d.columns[cb.dataset.col] = cb.checked; paint(); });
        on('#ivd-logo-file', 'change', async ev => {
          const file = ev.target.files && ev.target.files[0];
          if (!file) return;
          try {
            const dataUrl = (window.RZ && RZ.img && RZ.img.compress) ? await RZ.img.compress(file, { maxDim: 500, maxBytes: 60000 }) : await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
            d.logo = dataUrl; drawControls(); paint(); U.toast('الشعار اتظبط — ما تنسيش الحفظ');
          } catch (err) { U.toast('مقدرتش أقرا الصورة'); }
        });
        on('#ivd-reset', 'click', async () => {
          if (!await U.confirm('استرجاع الشكل الافتراضي؟ التعديلات اللي مش محفوظة بتضيع.', 'استرجعي')) return;
          d = P.merge({}); drawControls(); paint(); U.toast('رجعت للافتراضي — اضغطي حفظ');
        });
      }

      root.querySelectorAll('#ivd-size [data-size]').forEach(b => b.onclick = () => {
        view = b.dataset.size;
        root.querySelectorAll('#ivd-size [data-size]').forEach(x => x.classList.toggle('on', x === b));
        paint();
      });
      root.querySelector('#ivd-print').onclick = () => { if (!printDoc(P.render(SAMPLE, Object.assign({}, d, { size: view })), view)) U.toast('اسمحي بالنوافذ المنبثقة للطباعة'); };
      root.querySelector('#ivd-save').onclick = async ev => {
        const btn = ev.currentTarget; btn.disabled = true;
        try {
          await ERP.data.save('settings', 'print', Object.assign({}, d, { size: view, updatedAt: Date.now() }));
          U.toast('اتحفظ ✓ الفاتورة الجديدة هتطلع بالشكل ده');
        } catch (err) { U.toast('مقدرتش أحفظ: ' + ((err && err.message) || 'خطأ')); }
        btn.disabled = false;
      };

      drawControls();
      paint();
    }
  });
})();
