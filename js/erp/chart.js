/* ============================================================
   chart.js — رسوم SVG خفيفة بدون أي مكتبة خارجية.
   ERP.chart.area(el, points, {value: fn})   رسم مساحي بخط + تظليل متدرّج + مؤشر hover
   points: [{ label:'١٤/١٢', value: 2920 }]
   ============================================================ */
(function () {
  const ERP = window.ERP;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in (a || {})) e.setAttribute(k, a[k]); return e; };

  /* ألوان الرسم من توكنز الثيم — عشان تتبدّل مع الوضع الفاتح/الغامق */
  function tok(name, fallback) {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  const C1 = () => tok('--chart-1', '#B99B6C');
  const AX = () => tok('--axis', 'currentColor');


  /* أعلى قيمة في المحور: رقم مستدير يسهّل القراءة (١٠ / ٢٠ / ٢٥ / ٥٠ …) */
  function niceStep(v) {
    if (!v || v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / p;
    const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return n * p;
  }

  /* منحنى ناعم بين النقاط (Catmull-Rom → بيزييه) */
  function smooth(pts) {
    if (pts.length < 2) return pts.length ? 'M' + pts[0][0] + ',' + pts[0][1] : '';
    let d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += 'C' + c1x + ',' + c1y + ' ' + c2x + ',' + c2y + ' ' + p2[0] + ',' + p2[1];
    }
    return d;
  }

  function area(root, points, opt) {
    opt = opt || {};
    if (!root) return;
    root.innerHTML = '';
    const tip = document.createElement('div');
    tip.className = 'v2-tip';
    tip.innerHTML = '<div class="t"></div><div class="r"><i></i><span></span><b></b></div>';
    root.appendChild(tip);
    const svg = el('svg', { preserveAspectRatio: 'none' });
    svg.style.direction = 'ltr';   /* الأرقام على المحور تتقري من الشمال لليمين */
    svg.style.unicodeBidi = 'bidi-override';   /* الأرقام العربية (AN) كانت بتقلب اتجاه النص فتقصّه */
    root.appendChild(svg);
    let geo = null;

    function draw() {
      const W = Math.round(root.clientWidth), H = Math.round(root.clientHeight);
      if (!W || !H) { requestAnimationFrame(draw); return; }
      /* المقاس بالبكسل بالظبط: مفيش تمدّد للنص لو الحاوية اتغيّرت */
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.innerHTML = '';
      const padT = 16, padB = 26, padR = 54, padL = 10;
      const iw = Math.max(10, W - padL - padR), ih = Math.max(10, H - padT - padB);
      const vals = points.map(p => Number(p.value) || 0);
      const peak = Math.max(1, ...vals);
      const step0 = niceStep(peak / 3.2);
      const ticks = Math.max(2, Math.ceil(peak / step0));
      const max = step0 * ticks;
      const n = Math.max(1, points.length - 1);
      const step = iw / n;
      const X = i => padL + step * i;
      const Y = v => padT + ih - (v / max) * ih;

      /* خطوط أفقية + أرقام المحور (على اليمين لأن الاتجاه RTL) */
      for (let t = 0; t <= ticks; t++) {
        const v = (max / ticks) * t, y = Y(v);
        svg.appendChild(el('line', {
          x1: padL, x2: padL + iw, y1: y, y2: y,
          stroke: 'currentColor', 'stroke-width': 1, opacity: t === 0 ? .22 : .10
        }));
        const tx = el('text', {
          x: W - 2, y: y + 3.5, 'text-anchor': 'end',
          'font-size': 10.5, fill: AX()
        });
        tx.textContent = ERP.ui.num(Math.round(v));
        svg.appendChild(tx);
      }
      svg.style.color = 'var(--muted)';

      const pts = points.map((p, i) => [X(i), Y(Number(p.value) || 0)]);
      const line = smooth(pts);

      /* تدرّج تحت الخط */
      const gid = 'v2g' + Math.random().toString(36).slice(2, 7);
      const defs = el('defs');
      const g = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });

      g.appendChild(el('stop', { offset: '0%', 'stop-color': C1(), 'stop-opacity': .28 }));
      g.appendChild(el('stop', { offset: '70%', 'stop-color': C1(), 'stop-opacity': .06 }));
      g.appendChild(el('stop', { offset: '100%', 'stop-color': C1(), 'stop-opacity': 0 }));
      defs.appendChild(g);
      svg.appendChild(defs);

      if (points.length > 1) {
        svg.appendChild(el('path', {
          d: line + 'L' + pts[pts.length - 1][0] + ',' + (padT + ih) + 'L' + pts[0][0] + ',' + (padT + ih) + 'Z',
          fill: 'url(#' + gid + ')', stroke: 'none'
        }));
      }
      svg.appendChild(el('path', {
        d: line, fill: 'none', stroke: C1(), 'stroke-width': 1.6,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }));

      /* أسماء التواريخ تحت المحور */
      const slots = Math.max(3, Math.floor(iw / 92));
      const every = Math.max(1, Math.ceil(points.length / slots));
      points.forEach((p, i) => {
        if (i % every !== 0 && i !== points.length - 1) return;
        const t = el('text', {
          x: Math.min(Math.max(X(i), 14), W - padR - 4), y: H - 6,
          'text-anchor': 'middle', 'font-size': 10.5, fill: AX()
        });
        t.textContent = p.label || '';
        svg.appendChild(t);
      });

      /* المؤشر + النقطة */
      const cross = el('line', { x1: 0, x2: 0, y1: padT - 6, y2: padT + ih, stroke: C1(), 'stroke-width': 1, opacity: 0 });
      const dot = el('circle', { cx: 0, cy: 0, r: 3.6, fill: C1(), stroke: 'var(--surface)', 'stroke-width': 2, opacity: 0 });
      svg.appendChild(cross); svg.appendChild(dot);

      geo = { W, H, padL, padR, padT, ih, step, X, Y, cross, dot, pts };

      /* مستطيل شفاف لالتقاط حركة الماوس/اللمس */
      const hit = el('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
      svg.appendChild(hit);
      const move = e => {
        const r = svg.getBoundingClientRect();
        const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
        const i = Math.max(0, Math.min(points.length - 1, Math.round((x - padL) / step)));
        show(i);
      };
      hit.addEventListener('pointermove', move);
      hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', hide);
    }

    function show(i) {
      if (!geo) return;
      const p = points[i]; if (!p) return;
      const x = geo.X(i), y = geo.Y(Number(p.value) || 0);
      geo.cross.setAttribute('x1', x); geo.cross.setAttribute('x2', x); geo.cross.setAttribute('opacity', .45);
      geo.dot.setAttribute('cx', x); geo.dot.setAttribute('cy', y); geo.dot.setAttribute('opacity', 1);
      tip.querySelector('.t').textContent = p.full || p.label || '';
      tip.querySelector('.r span').textContent = opt.series || 'المبيعات';
      tip.querySelector('.r b').textContent = ERP.ui.money(Number(p.value) || 0);
      const tw = tip.offsetWidth || 110;
      tip.style.left = Math.min(Math.max(x, tw / 2 + 2), geo.W - tw / 2 - 2) + 'px';
      tip.style.top = Math.max(y - 12, 40) + 'px';
      tip.classList.add('on');
    }
    function hide() {
      tip.classList.remove('on');
      if (geo) { geo.cross.setAttribute('opacity', 0); geo.dot.setAttribute('opacity', 0); }
    }

    const redraw = () => { try { draw(); } catch (e) { /* */ } };
    requestAnimationFrame(() => { redraw(); requestAnimationFrame(redraw); });
    setTimeout(redraw, 150);
    setTimeout(redraw, 600);
    window.addEventListener('resize', redraw);
    if (window.ResizeObserver) {
      let raf = 0, last = '';
      const ro = new ResizeObserver(() => {
        const k = root.clientWidth + 'x' + root.clientHeight;
        if (k === last) return;
        last = k;
        cancelAnimationFrame(raf); raf = requestAnimationFrame(redraw);
      });
      ro.observe(root);
    }
    return { redraw };
  }

  ERP.chart = { area, niceStep };
})();
