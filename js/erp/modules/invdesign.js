/* وحدة: invdesign — محرر شكل الفاتورة المطبوعة.
   كل عنصر في الفاتورة بيتسحب ويتحط في أي مكان في المعاينة (شبكة ١٢ عمود)،
   والتعديلات بتتحفظ في settings/print والطباعة بتطلع بنفس الترتيب. */
(function () {
  const SAMPLE = {
    num: 'INV-1042', createdAt: new Date().toISOString(),
    name: 'منة الله سيد', phone: '01012345678', gov: 'القاهرة', address: 'مدينة نصر، شارع عباس العقاد',
    orderCode: 'RZ-1042',
    items: [{ name: 'طقم ساتان كلاسيك', qty: 2, price: 850 }, { name: 'روب حرير بحزام', qty: 1, price: 960 }, { name: 'قميص نوم قطن', qty: 1, price: 650 }],
    subtotal: 3310, delivery: 70, total: 3380
  };
  const WIDTHS = [['٣', 3], ['٤', 4], ['٦', 6], ['٨', 8], ['كامل', 12]];
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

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
      let sel = null, drag = null;

      root.innerHTML = '<div class="m-invdesign erp-page">' +
        '<div class="ivd-top"><div class="ivd-title"><h2>تصميم الفاتورة المطبوعة</h2>' +
          '<p class="erp-muted">اسحب أي حاجة في المعاينة وحطها في أي مكان. اللي بتشوفه هو اللي بيطبع على A4 و٨٠ مم وفي لينك الفاتورة.</p></div>' +
          '<div class="ivd-actions"><div class="ivd-seg" id="ivd-size">' +
            '<button data-size="a4" class="' + (view === 'a4' ? 'on' : '') + '">A4</button>' +
            '<button data-size="80" class="' + (view === '80' ? 'on' : '') + '">٨٠ مم</button></div>' +
            '<button class="erp-btn" id="ivd-fit" title="تصغير/تكبير المعاينة">ملاءمة الشاشة</button>' +
            '<button class="erp-btn" id="ivd-print">طباعة / PDF</button>' +
            '<button class="erp-btn primary" id="ivd-save">حفظ</button></div></div>' +
        '<div class="ivd-grid">' +
          '<div class="ivd-controls" id="ivd-controls"></div>' +
          '<div class="ivd-preview"><div class="ivd-stage" id="ivd-stage"><div class="ivd-ghost" id="ivd-ghost" hidden></div></div></div>' +
        '</div></div>';

      const controls = root.querySelector('#ivd-controls');
      const stage = root.querySelector('#ivd-stage');
      const ghost = root.querySelector('#ivd-ghost');
      const fitBtn = root.querySelector('#ivd-fit');

      /* المعاينة بتتقاس على المساحة الفاضية: افتراضيًا الفاتورة كلها
         تبان من غير سكرول، والزرار بيبدّل بين «ملاءمة» و«١٠٠٪». */
      let fit = true;
      function applyFit() {
        const box = stage.parentElement;
        const sheet = stage.querySelector('.rzp');
        if (!box || !sheet) return;
        stage.style.zoom = 1;
        const availH = Math.max(120, box.clientHeight - 14);
        const availW = Math.max(120, box.clientWidth - 14);
        const h = sheet.offsetHeight || 1, w = sheet.offsetWidth || 1;
        let z = fit ? Math.min(availH / h, availW / w, 1) : 1;
        z = Math.max(0.25, z);
        stage.style.zoom = z.toFixed(3);
        if (fitBtn) fitBtn.textContent = fit ? 'ملاءمة · ' + Math.round(z * 100) + '٪' : '١٠٠٪';
      }
      let fitT = null;
      window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(applyFit, 120); });
      if (fitBtn) fitBtn.onclick = () => { fit = !fit; applyFit(); };

      function paint(rebuild) {
        const keepSel = sel;
        stage.querySelectorAll('.rzp').forEach(n => n.remove());
        const wrap = document.createElement('div');
        wrap.innerHTML = P.render(SAMPLE, Object.assign({}, d, { size: view }));
        stage.appendChild(wrap.firstChild);
        stage.className = 'ivd-stage' + (view === '80' ? ' is-80' : '');
        sel = keepSel;
        stage.querySelectorAll('.rzp-el').forEach(el => {
          if (el.dataset.el === sel) el.classList.add('sel');
          el.addEventListener('pointerdown', onDown);
          el.addEventListener('click', onPick);
        });
        if (rebuild !== false) drawPanel();
        requestAnimationFrame(applyFit);
      }

      /* ---------- السحب ---------- */
      function rowBoxes() {
        const canvas = stage.querySelector('.rzp-canvas');
        const out = {};
        if (!canvas) return out;
        stage.querySelectorAll('.rzp-el').forEach(el => {
          const id = el.dataset.el, pos = d.layout[id];
          if (!pos) return;
          const b = el.getBoundingClientRect();
          const o = out[pos.r] || (out[pos.r] = { top: b.top, bottom: b.bottom });
          o.top = Math.min(o.top, b.top); o.bottom = Math.max(o.bottom, b.bottom);
        });
        return out;
      }
      function slotFor(x, y) {
        const canvas = stage.querySelector('.rzp-canvas');
        if (!canvas) return { r: 1, c: 1, w: 12 };
        const cr = canvas.getBoundingClientRect();
        const boxes = rowBoxes(), rs = Object.keys(boxes).map(Number).sort((a, b) => a - b);
        let r = 1;
        rs.forEach(k => { const mid = (boxes[k].top + boxes[k].bottom) / 2; if (y > mid) r = k + 1; });
        const w = d.layout[drag.id].w || 12;
        const fromRight = Math.floor((cr.right - x) / cr.width * 12);
        const c = clamp(fromRight - Math.floor(w / 2) + 1, 1, 13 - w);
        return { r: r, c: c, w: w };
      }
      function showGhost(slot, boxes) {
        const canvas = stage.querySelector('.rzp-canvas');
        if (!canvas) return;
        const cr = canvas.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        const colW = cr.width / 12;
        const top = boxes[slot.r] ? boxes[slot.r].top : (cr.bottom - 4);
        const left = cr.right - (slot.c - 1) * colW - slot.w * colW;
        ghost.hidden = false;
        ghost.style.top = (top - sr.top + stage.scrollTop) + 'px';
        ghost.style.left = (left - sr.left + stage.scrollLeft) + 'px';
        ghost.style.height = '38px';
        ghost.style.width = Math.max(24, slot.w * colW - 8) + 'px';
      }
      function onDown(ev) {
        if (ev.button && ev.button !== 0) return;
        const el = ev.currentTarget;
        const id = el.dataset.el;
        if (d.layout[id] && d.layout[id].on === false) return;
        ev.preventDefault();
        drag = { id: id, el: el, x0: ev.clientX, y0: ev.clientY, lastX: ev.clientX, lastY: ev.clientY, moved: false };
        drag.timer = setInterval(edgeScroll, 16);
        try { el.setPointerCapture(ev.pointerId); } catch (err) { /* متصفح قديم */ }
        el.classList.add('dragging');
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp, { once: true });
        document.addEventListener('pointercancel', onUp, { once: true });
      }
      /* لو الصباع قرب حافة المعاينة، الورقة بتتزحلق لوحدها عشان توصل لأي مكان */
      function edgeScroll() {
        if (!drag || !drag.moved) return;
        const sr = stage.getBoundingClientRect();
        const y = drag.lastY;
        if (y < sr.top + 34) stage.scrollTop -= 9;
        else if (y > sr.bottom - 34) stage.scrollTop += 9;
        else return;
        const slot = slotFor(drag.lastX, drag.lastY);
        drag.slot = slot;
        showGhost(slot, rowBoxes());
      }
      function onMove(ev) {
        if (!drag) return;
        drag.lastX = ev.clientX; drag.lastY = ev.clientY;
        const dx = ev.clientX - drag.x0, dy = ev.clientY - drag.y0;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        drag.moved = true;
        drag.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        const slot = slotFor(ev.clientX, ev.clientY);
        drag.slot = slot;
        showGhost(slot, rowBoxes());
      }
      function onUp() {
        document.removeEventListener('pointermove', onMove);
        if (!drag) return;
        const id = drag.id, slot = drag.slot, moved = drag.moved;
        if (drag.timer) clearInterval(drag.timer);
        drag.el.style.transform = '';
        drag.el.classList.remove('dragging');
        ghost.hidden = true;
        drag = null;
        if (moved && slot) placeAt(id, slot.r, slot.c, slot.w);
        paint();
      }
      function placeAt(id, r, c, w) {
        const L = d.layout;
        const vis = Object.keys(L).filter(k => k !== id && L[k].on !== false);
        const clash = vis.some(k => L[k].r === r && c < L[k].c + L[k].w && L[k].c < c + w);
        const empty = !vis.some(k => L[k].r === r);
        if (clash || empty) vis.forEach(k => { if (L[k].r >= r) L[k].r++; });
        L[id] = { r: r, c: c, w: w, on: true };
        d.layout = P.normalize(L);
      }
      function onPick(ev) {
        if (drag && drag.moved) return;
        sel = ev.currentTarget.dataset.el;
        stage.querySelectorAll('.rzp-el').forEach(n => n.classList.toggle('sel', n.dataset.el === sel));
        drawPanel();
      }

      /* ---------- اللوحة ---------- */
      function drawPanel() {
        const lay = d.layout;
        const elRows = P.ELEMENTS.map(x => {
          const id = x[0], pos = lay[id] || {};
          const on = pos.on !== false;
          return '<div class="ivd-elrow' + (sel === id ? ' sel' : '') + '" data-row="' + id + '">' +
            '<button class="ivd-eye' + (on ? ' on' : '') + '" data-eye="' + id + '" title="' + (on ? 'اخفي' : 'اظهر') + '">' + (on ? 'ظاهر' : 'مخفي') + '</button>' +
            '<span class="ivd-elname">' + x[1] + '</span>' +
            '<span class="ivd-wbtn">' + WIDTHS.map(wv => '<button data-w="' + wv[1] + '" data-wid="' + id + '" class="' + ((pos.w || 12) === wv[1] ? 'on' : '') + '">' + wv[0] + '</button>').join('') + '</span>' +
            '<button class="ivd-undo" data-reset="' + id + '" title="رجّع مكانه">↺</button></div>';
        }).join('');

        controls.innerHTML =
          '<section class="erp-card ivd-card"><h3>العناصر — اسحب في المعاينة أو رتّب من هنا</h3>' +
            '<div class="ivd-ellist">' + elRows + '</div>' +
            '<p class="erp-muted ivd-note">دوس على أي عنصر في المعاينة يتحدد، واسحبه بالفينجر أو الماوس وحطه في أي مكان. ↺ بيرجّعه لمكانه الأصلي.</p></section>' +
          '<section class="erp-card ivd-card"><h3>الشعار</h3>' +
            '<div class="ivd-seg" id="ivd-logo">' +
              ['wordmark|كلمة RAZMERA', 'custom|شعار من جهازك', 'none|بدون'].map(x => {
                const [v, l] = x.split('|');
                return '<button data-logo="' + v + '" class="' + (d.logoMode === v ? 'on' : '') + '">' + l + '</button>';
              }).join('') + '</div>' +
            (d.logoMode === 'custom' ? '<div class="ivd-file"><input type="file" id="ivd-logo-file" accept="image/*"><span class="erp-muted" id="ivd-logo-note">' + (d.logo ? 'الشعار محفوظ ✓' : 'اختار صورة') + '</span></div>' : '') +
            '<label class="ivd-range">حجم الشعار <b id="ivd-ls-val">' + d.logoSize + 'px</b>' +
              '<input type="range" id="ivd-ls" min="50" max="220" step="5" value="' + d.logoSize + '"></label></section>' +
          '<section class="erp-card ivd-card"><h3>الهيدر والفوتر</h3>' +
            '<label>سطر الهيدر ١<input id="ivd-h1" value="' + e(d.header1) + '" placeholder="مثال: رازميرا — لانجري وهوم وير"></label>' +
            '<label>سطر الهيدر ٢<input id="ivd-h2" value="' + e(d.header2) + '" placeholder="مثال: واتساب 01550218946"></label>' +
            '<label>سطر الفوتر ١<input id="ivd-f1" value="' + e(d.footer1) + '"></label>' +
            '<label>سطر الفوتر ٢<input id="ivd-f2" value="' + e(d.footer2) + '"></label>' +
            '<div class="ivd-two"><label>اسم البائع<input id="ivd-seller" value="' + e(d.seller) + '" placeholder="اسم اللي بتبيع"></label>' +
            '<label>الرقم الضريبي<input id="ivd-tax" value="' + e(d.taxNo) + '" dir="ltr" placeholder="اختياري"></label></div></section>' +
          '<section class="erp-card ivd-card"><h3>الشكل</h3>' +
            '<div class="ivd-inline"><label class="ivd-color">لون الفاتورة <input type="color" id="ivd-accent" value="' + e(d.accent) + '"></label>' +
              '<div class="ivd-swatches">' + ['#C9A227', '#1B1B1B', '#7A5C2E', '#2E6B5A', '#8C2F39'].map(col =>
                '<button class="ivd-sw" data-accent="' + col + '" style="background:' + col + '" aria-label="' + col + '"></button>').join('') + '</div></div>' +
            '<label class="ivd-range">حجم الخط <b id="ivd-fs-val">' + d.fontSize + 'px</b>' +
              '<input type="range" id="ivd-fs" min="11" max="18" step="1" value="' + d.fontSize + '"></label>' +
            '<div class="ivd-seg" id="ivd-borders">' +
              [['none', 'بدون حدود'], ['light', 'خفيف'], ['strong', 'واضح']].map(x =>
                '<button data-border="' + x[0] + '" class="' + (d.borders === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></section>' +
          '<section class="erp-card ivd-card"><h3>أعمدة الأصناف</h3><div class="ivd-checks">' +
            P.COLS.map(x => '<label class="ivd-check"><input type="checkbox" data-col="' + x[0] + '"' + (d.columns[x[0]] ? ' checked' : '') + '><span>' + x[1] + '</span></label>').join('') +
          '</div><p class="erp-muted ivd-note">اسم الصنف بيظهر دايمًا.</p></section>' +
          '<button class="erp-btn ivd-reset" id="ivd-reset">استرجاع الشكل والمكان الافتراضي</button>';

        const q = s => controls.querySelector(s);
        const on = (s, ev2, fn) => { const el = q(s); if (el) el.addEventListener(ev2, fn); };
        controls.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => {
          const id = b.dataset.eye;
          d.layout[id] = Object.assign({}, d.layout[id], { on: d.layout[id].on === false });
          paint();
        });
        controls.querySelectorAll('[data-w]').forEach(b => b.onclick = () => {
          const id = b.dataset.wid, w = Number(b.dataset.w);
          const pos = d.layout[id];
          const c = clamp(pos.c, 1, 13 - w);
          d.layout[id] = Object.assign({}, pos, { c: c, w: w });
          d.layout = P.normalize(d.layout);
          sel = id;
          paint();
        });
        controls.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => {
          const id = b.dataset.reset;
          d.layout[id] = Object.assign({}, P.DEF_LAYOUT[id], { on: true });
          d.layout = P.normalize(d.layout);
          sel = id;
          paint();
        });
        controls.querySelectorAll('[data-row]').forEach(r => r.onclick = ev2 => {
          if (ev2.target.closest('button')) return;
          sel = r.dataset.row;
          stage.querySelectorAll('.rzp-el').forEach(n => n.classList.toggle('sel', n.dataset.el === sel));
          const t = stage.querySelector('.rzp-el[data-el="' + sel + '"]');
          if (t && t.scrollIntoView) { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) { } }
          drawPanel();
        });
        controls.querySelectorAll('[data-logo]').forEach(b => b.onclick = () => { d.logoMode = b.dataset.logo; drawPanel(); paint(false); });
        on('#ivd-ls', 'input', ev2 => { d.logoSize = Number(ev2.target.value); q('#ivd-ls-val').textContent = d.logoSize + 'px'; paint(false); });
        on('#ivd-fs', 'input', ev2 => { d.fontSize = Number(ev2.target.value); q('#ivd-fs-val').textContent = d.fontSize + 'px'; paint(false); });
        on('#ivd-h1', 'input', ev2 => { d.header1 = ev2.target.value; paint(false); });
        on('#ivd-h2', 'input', ev2 => { d.header2 = ev2.target.value; paint(false); });
        on('#ivd-f1', 'input', ev2 => { d.footer1 = ev2.target.value; paint(false); });
        on('#ivd-f2', 'input', ev2 => { d.footer2 = ev2.target.value; paint(false); });
        on('#ivd-accent', 'input', ev2 => { d.accent = ev2.target.value; paint(false); });
        on('#ivd-seller', 'input', ev2 => { d.seller = ev2.target.value; paint(false); });
        on('#ivd-tax', 'input', ev2 => { d.taxNo = ev2.target.value; paint(false); });
        controls.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => { d.accent = b.dataset.accent; const i = q('#ivd-accent'); if (i) i.value = d.accent; paint(false); });
        controls.querySelectorAll('[data-border]').forEach(b => b.onclick = () => { d.borders = b.dataset.border; drawPanel(); paint(false); });
        controls.querySelectorAll('[data-col]').forEach(cb => cb.onchange = () => { d.columns[cb.dataset.col] = cb.checked; paint(false); });
        on('#ivd-logo-file', 'change', async ev2 => {
          const file = ev2.target.files && ev2.target.files[0];
          if (!file) return;
          try {
            const dataUrl = (window.RZ && RZ.img && RZ.img.compress) ? await RZ.img.compress(file, { maxDim: 500, maxBytes: 60000 }) : await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
            d.logo = dataUrl; d.logoMode = 'custom'; drawPanel(); paint(false); U.toast('الشعار اتظبط — ما تنسيش الحفظ');
          } catch (err) { U.toast('مقدرتش أقرا الصورة'); }
        });
        on('#ivd-reset', 'click', async () => {
          if (!await U.confirm('استرجاع الشكل الافتراضي؟ كل التعديلات اللي مش محفوظة بتضيع.', 'استرجع')) return;
          d = P.merge({}); sel = null; drawPanel(); paint(false); U.toast('رجعت للافتراضي — اضغط حفظ');
        });
      }

      root.querySelectorAll('#ivd-size [data-size]').forEach(b => b.onclick = () => {
        view = b.dataset.size;
        root.querySelectorAll('#ivd-size [data-size]').forEach(x => x.classList.toggle('on', x === b));
        paint(false);
      });
      root.querySelector('#ivd-print').onclick = () => { if (!printDoc(P.render(SAMPLE, Object.assign({}, d, { size: view })), view)) U.toast('اسمح بالنوافذ المنبثقة للطباعة'); };
      root.querySelector('#ivd-save').onclick = async ev2 => {
        const btn = ev2.currentTarget; btn.disabled = true;
        try {
          await ERP.data.save('settings', 'print', Object.assign({}, d, { size: view, updatedAt: Date.now() }));
          U.toast('اتحفظ ✓ الفاتورة الجديدة هتطلع بالشكل ده');
        } catch (err) { U.toast('مقدرتش أحفظ: ' + ((err && err.message) || 'خطأ')); }
        btn.disabled = false;
      };

      paint();
    }
  });
})();
