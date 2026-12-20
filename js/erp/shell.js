/* ============================================================
   RAZMERA ERP — shell.js: الشريط الجانبي (بمجموعات) + الشريط العلوي + التابات + الدخول.
   مفيش وحدة تعدّل الملف ده.
   ============================================================ */
(function () {
  const ERP = window.ERP, $ = id => document.getElementById(id);
  const ICONS = {
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    cart: '<path d="M6 8h12l-1 12H7L6 8zM9 8a3 3 0 0 1 6 0"/>',
    box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/>',
    bag: '<path d="M3 4h3l2 11h10l2-8H7"/><circle cx="10" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.3-5 7-5s6.2 1.5 7 5M17 5a3.5 3.5 0 0 1 0 7M18 15c2.3.5 3.6 2 4 5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    bagin: '<path d="M5 8h14l-1 12H6L5 8zM9 8a3 3 0 0 1 6 0M12 12v5M9.5 14.5L12 17l2.5-2.5"/>',
    bagout: '<path d="M5 8h14l-1 12H6L5 8zM9 8a3 3 0 0 1 6 0M12 17v-5M9.5 14.5L12 12l2.5 2.5"/>',
    out: '<path d="M7 17L17 7M9 7h8v8"/>',
    inn: '<path d="M17 7L7 17M15 17H7V9"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 14l2 2 4-4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v7h14v-7"/>'
  };
  /* أيقونة ولون كل زرار في الشريط العلوي (المفتاح: id الشاشة أو id:نوع). الألوان متغيرات --nav-* في erp.css */
  const BAR = {
    sales: ['receipt', 'sales'], 'returns:return': ['undo', 'returns'], 'returns:exchange': ['swap', 'exchange'],
    'purchases:invoice': ['bagin', 'purchases'], 'purchases:return': ['bagout', 'purchret'],
    'expenses:expense': ['out', 'expense'], 'expenses:receipt': ['inn', 'income'],
    'inventory:stocktake': ['clip', 'stocktake'], shifts: ['lock', 'shifts']
  };
  /* النوع اللي الشاشة بتفتحه لو مفيش params (inventory مالهاش: جرد المخزن مش هو الافتراضي) */
  const DEFKIND = { returns: 'return', purchases: 'invoice', expenses: 'expense' };
  const barKey = (id, params) => (params && params.kind && BAR[id + ':' + params.kind]) ? id + ':' + params.kind : id;
  /* قائمة التنقل: قسمين كبار (المتجر / المحل)، وكل بند بيفتح شاشة أو أكتر.
     كل شاشة مسجّلة بـ rail بتتحط هنا؛ أي شاشة جديدة من غير مكان بتظهر في «المحل» تلقائيًا. */
  const NAV = [
    { id: 'overview', label: 'الرئيسية', icon: 'home', mods: ['dashboard'] },
    { id: 'invoices', label: 'الفواتير', mode: 'shop', gicon: 'receipt', collapsible: true, items: [
      { id: 'sell', label: 'فاتورة مبيعات', icon: 'cart', mods: ['sales'] },
      { id: 'ret', label: 'مرتجع مبيعات', icon: 'undo', mods: ['returns'], params: { kind: 'return' } },
      { id: 'exch', label: 'تبديلات', icon: 'swap', mods: ['returns'], params: { kind: 'exchange' } },
      { id: 'buy', label: 'فاتورة مشتريات', icon: 'bagin', mods: ['purchases'], params: { kind: 'invoice' } },
      { id: 'buyret', label: 'مرتجع مشتريات', icon: 'bagout', mods: ['purchases'], params: { kind: 'return' } } ] },
    { id: 'store', label: 'المتجر', mode: 'store', gicon: 'bag', collapsible: true, items: [
      { id: 'orders', label: 'الطلبات', icon: 'receipt', mods: ['orders'] },
      { id: 'storeinv', label: 'فواتير المتجر', icon: 'receipt', mods: ['invoices'] },
      { id: 'members', label: 'الأعضاء', icon: 'user', mods: ['members'] },
      { id: 'marketing', label: 'التسويق والكوبونات', icon: 'tag', mods: ['marketing'] },
      { id: 'social', label: 'بوستات المنتجات', icon: 'share', mods: ['social'] } ] },
    { id: 'shop', label: 'المحل', mode: 'shop', gicon: 'box', collapsible: true, items: [
      { id: 'stock', label: 'المخزون', icon: 'box', mods: ['inventory'] },
      { id: 'customers', label: 'العملاء', icon: 'users', mods: ['customers'] },
      { id: 'suppliers', label: 'الموردين', icon: 'truck', mods: ['suppliers'] },
      { id: 'accounts', label: 'الحسابات', icon: 'card', mods: ['accounts'] },
      { id: 'expenses', label: 'المصروفات', icon: 'out', mods: ['expenses'] },
      { id: 'reports', label: 'التقارير', icon: 'chart', mods: ['reports'] },
      { id: 'shifts', label: 'الورديات', icon: 'lock', mods: ['shifts'] },
      { id: 'dayclose', label: 'تقفيل اليوم', icon: 'clip', mods: ['dayclose'] } ] },
    { id: 'system', label: 'النظام', gicon: 'gear', collapsible: true, items: [
      { id: 'team', label: 'الموظفين', icon: 'gear', mods: ['staff'] },
      { id: 'invdesign', label: 'تصميم الفاتورة', icon: 'receipt', mods: ['invdesign'] },
      { id: 'erpaccess', label: 'الدخول والأمان', icon: 'lock', mods: ['erpaccess'] },
      { id: 'settings', label: 'الإعدادات', icon: 'gear', mods: ['settings'] } ] }
  ];
  /* شاشات بتفضل موجودة في الكود والبيانات بس مش بتظهر في القائمة */
  const HIDDEN = ['content'];
  const NAV_KEY = 'razmera-nav-open';
  /* ---------- الثيم (فاتح/غامق) ---------- */
  const THEME_KEY = 'razmera-theme';
  const THEME_ICONS = {
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M5.2 18.8L7 17M17 7l1.8-1.8"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'
  };
  function getTheme() {
    try {
      const q = new URLSearchParams(location.search).get('theme');
      if (q === 'dark' || q === 'light') return q;
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch (e) { return 'dark'; }
  }
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* وضع خاص */ }
    const b = document.getElementById('theme-toggle');
    if (b) {
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (t === 'dark' ? THEME_ICONS.sun : THEME_ICONS.moon) + '</svg>';
      b.setAttribute('aria-label', t === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق');
      b.setAttribute('title', t === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق');
    }
  }
  ERP.theme = { get: getTheme, set: applyTheme, toggle: () => applyTheme(getTheme() === 'dark' ? 'light' : 'dark') };

  const tabs = [];       // {key, mod, params, title, btn, pane}
  let active = null, seq = 0, groups = [], barList = [];

  function allowed(m) { return !m.perm || ERP.can(m.perm); }

  function buildNav(mods) {
    const byId = {}; mods.forEach(m => byId[m.id] = m);
    const used = new Set(HIDDEN);
    const out = [];
    NAV.forEach(sec => {
      if (!sec.items) {
        const alive = (sec.mods || []).filter(id => byId[id] && !HIDDEN.includes(id));
        if (alive.length) { alive.forEach(id => used.add(id)); out.push({ id: sec.id, label: sec.label, icon: sec.icon, mode: sec.mode || null, gicon: sec.gicon || null, single: alive[0] }); }
        return;
      }
      const items = (sec.items || []).map(it => ({
        id: it.id, label: it.label, icon: it.icon, params: it.params || null,
        mods: it.mods.filter(id => byId[id] && !HIDDEN.includes(id))
      })).filter(it => it.mods.length);
      items.forEach(it => it.mods.forEach(id => used.add(id)));
      if (items.length) out.push({ id: sec.id, label: sec.label, mode: sec.mode || null, gicon: sec.gicon || null, collapsible: !!sec.collapsible, items });
    });
    /* أي شاشة مسجّلة ومالهاش مكان في القائمة: بتضاف آخر «المحل» */
    const rest = mods.filter(m => !used.has(m.id))
      .sort((a, b) => ((a.rail && a.rail.order) || 99) - ((b.rail && b.rail.order) || 99));
    if (rest.length) {
      const extra = rest.map(m => ({ id: 'x-' + m.id, label: m.title, icon: 'tag', params: null, mods: [m.id] }));
      const shop = out.find(x => x.id === 'shop');
      if (shop) shop.items = shop.items.concat(extra);
      else out.push({ id: 'more', label: 'شاشات تانية', gicon: 'tag', collapsible: false, items: extra });
    }
    return out;
  }

  /* ---------- وضع القائمة: المحل / المتجر ---------- */
  const MODE_KEY = 'rz.sb.mode';
  function sbMode() { try { return localStorage.getItem(MODE_KEY) === 'store' ? 'store' : 'shop'; } catch (e) { return 'shop'; } }
  function paintMode(v) {
    document.querySelectorAll('[data-sbmode]').forEach(b => {
      const on = b.dataset.sbmode === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  }
  function sbSetMode(m) {
    const v = m === 'store' ? 'store' : 'shop';
    try { localStorage.setItem(MODE_KEY, v); } catch (e) { /* */ }
    paintMode(v); renderSide();
  }
  ERP.sbSetMode = sbSetMode;

  function navOpen() {
    try { const v = JSON.parse(localStorage.getItem(NAV_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function setNavOpen(id, on) {
    const v = navOpen(); v[id] = !!on;
    try { localStorage.setItem(NAV_KEY, JSON.stringify(v)); } catch (e) { /* وضع خاص */ }
  }

  function buildChrome() {
    const mods = Object.values(ERP.modules).filter(allowed);
    groups = buildNav(mods);
    renderSide();
    const bars = [];
    mods.forEach(m => [].concat(m.bar || []).forEach(b => bars.push({ m, b })));
    /* شريط الأزرار الأفقي اتشال من فوق خلاص — العناصر دي بقت في القائمة
       الجانبية، صف تحت صف، جوه مجموعتين: «الفواتير» و«السندات والجرد». */
    barList = bars.sort((x, y) => x.b.order - y.b.order);
    if ($('actions')) {
      /* زرار «الرئيسية» للشريط السفلي على الموبايل بس (CSS بتخفيه على الكمبيوتر) */
      const homeBtn = '<button class="act act-home" data-mod="dashboard" data-c="default">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS.home || ICONS.box) + '</svg><span>الرئيسية</span></button>';
      $('actions').innerHTML = homeBtn + barList.filter(({ m }) => m.id !== 'dashboard').map(({ m, b }) => {
        const bk = BAR[barKey(m.id, b.params)] || ['tag', 'default'];
        /* الأزرار اللي ليها شريحة في صف «الفواتير» تحت بتتشال من الشريط على الشاشات الكبيرة
           (CSS بتخفيها فوق 1100px) عشان الشريط يقعد في سطر واحد — وبتفضل موجودة في القائمة
           الجانبية وفي صف الشرائح. مش بتتشال من الموقع. */
        const dup = STRIP_DUP.indexOf(m.id) >= 0 ? ' data-dup="1"' : '';
        return '<button class="act' + (b.end ? ' end' : '') + '" data-mod="' + m.id + '" data-c="' + bk[1] + '"' + dup +
          (b.params ? " data-params='" + JSON.stringify(b.params) + "'" : '') + '>' +
          '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[bk[0]] + '</svg><span>' + b.label + '</span></button>';
      }).join('');
    }
    renderSubrow();
    $('who').textContent = ERP.user.name + ' · ' + ERP.ROLES[ERP.user.role].label + (ERP.demo ? ' (تجربة)' : '');
    paintAvatar(ERP._auth && ERP._auth.photo ? ERP._auth.photo() : '');
    if (ERP._auth && ERP._auth.loadPhoto) ERP._auth.loadPhoto().then(p => paintAvatar(p)).catch(() => {});
    applyTheme(getTheme());
  }

  /* الأزرار المتكررة: ليها شريحة في صف «الفواتير» تحت، فبتتشال من الشريط على الشاشات الكبيرة */
  const STRIP_DUP = ['sales', 'returns', 'exchange', 'purchases', 'purchret'];
  /* أزرار الفواتير بقت في الصف اللي فوق بس — مش بنكررهاش في القائمة الجانبية */
  const BAR_GROUPS = [
    { id: 'grp-invoices', label: 'الفواتير', icon: 'receipt', mods: ['sales', 'returns', 'purchases'] }
  ];
  /* ---------- الصف التاني تحت الشريط: «الرئيسية» و«الفواتير» جنب بعض ---------- */
  let subOpen = true;
  function renderSubrow() {
    const box = $('subrow');
    if (!box) return;
    /* الصف التاني اتشال: الخمس أزرار بقت في القائمة الجانبية تحت «الفواتير»،
       والشريط بقى سطر واحد على كل المقاسات. */
    box.innerHTML = '';
    box.hidden = true;
    return;
    const cur = activeMod();
    const grp = BAR_GROUPS[0];
    const rows = barList.filter(({ m }) => grp.mods.includes(m.id));
    const inGrp = rows.some(({ m }) => m.id === cur);
    const open = subOpen && rows.length > 0;
    box.innerHTML =
      '<button class="sub-tab' + (inGrp ? ' on' : '') + (open ? ' open' : '') + '" data-subtoggle="1" aria-expanded="' + open + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS.receipt || ICONS.box) + '</svg><span>الفواتير</span>' +
        '<i class="side-caret" aria-hidden="true"></i></button>' +
      '<div class="subrow-kids"' + (open ? '' : ' hidden') + '>' +
        rows.map(({ m, b }) => '<button class="sub-kid' + (m.id === cur ? ' on' : '') + '" data-mod="' + m.id + '"' +
          (b.params ? " data-params='" + JSON.stringify(b.params) + "'" : '') + '>' + ERP.ui.esc(b.label) + '</button>').join('') +
      '</div>';
    const tg = box.querySelector('[data-subtoggle]');
    if (tg) tg.onclick = () => { subOpen = !subOpen; renderSubrow(); };
  }
  function activeTab() { return tabs.find(t => t.key === active) || null; }

  /* ---------- الشريط الجانبي: سحب من الحرف + تصغير + حفظ المقاس ---------- */
  const SIDE_KEY = 'rz.side.w', SIDE_MIN = 'rz.side.min', SIDE_STATE = 'rz.side.state';
  const SIDE_FULL_W = 352, SIDE_MIN_W = 76;
  const isDesk = () => window.innerWidth > 1100;
  function sideW() {
    let w = 268;
    try { w = Number(localStorage.getItem(SIDE_KEY)) || 268; } catch (e) { /* */ }
    return Math.max(200, Math.min(420, Math.round(w)));
  }
  function sideStateOf() {
    if (document.body.classList.contains('side-min')) return 'min';
    if (document.body.classList.contains('side-full')) return 'full';
    return 'mid';
  }
  /* الزرار بيلف على ٣ حالات: أيقونات ← أسماء ← واسعة، وبيرجع لأيقونات.
     الأيقونة والاسم بيتغيّروا مع كل حالة عشان تعرف هتعمل إيه قبل ما تدوس. */
  const SIDE_BTN_ICON = {
    min: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M13.5 9.5l3 2.5-3 2.5"/>',
    mid: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M13 10.4l2.4 1.6-2.4 1.6M16.4 10.4L18.8 12l-2.4 1.6"/>',
    full: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M17 9.5l-3 2.5 3 2.5"/>'
  };
  const SIDE_BTN_TXT = { min: 'توسيع القائمة', mid: 'توسيع القائمة أكتر', full: 'تصغير القائمة لأيقونات' };
  function paintSideBtn(st) {
    const b = document.getElementById('side-min');
    if (!b) return;
    b.innerHTML = '<svg viewBox="0 0 24 24">' + SIDE_BTN_ICON[st] + '</svg>';
    b.setAttribute('aria-label', SIDE_BTN_TXT[st]);
    b.title = SIDE_BTN_TXT[st] + ' (Alt+B)';
    b.dataset.sideState = st;
  }
  function sideApply(st) {
    if (!isDesk()) st = 'mid';                 /* الدرج على الموبايل لازم يبان كامل */
    if (st !== 'min' && st !== 'mid' && st !== 'full') st = 'mid';
    document.body.classList.toggle('side-min', st === 'min');
    document.body.classList.toggle('side-full', st === 'full');
    const el = document.querySelector('.side');
    const w = st === 'min' ? SIDE_MIN_W : (st === 'full' ? Math.max(SIDE_FULL_W, sideW() + 60) : sideW());
    if (el) {
      if (isDesk()) el.style.setProperty('width', w + 'px', 'important');
      else el.style.removeProperty('width');
    }
    try {
      localStorage.setItem(SIDE_STATE, st);
      localStorage.setItem(SIDE_MIN, st === 'min' ? '1' : '0');
    } catch (e) { /* */ }
    paintSideBtn(st);
    return st;
  }
  function sideSet(w) {
    const v = Math.max(200, Math.min(420, Math.round(w)));
    document.documentElement.style.setProperty('--side-w', v + 'px');
    const el = document.querySelector('.side');
    /* على الموبايل الدرج عرضه ثابت من الـCSS — ممنوع عرض مضمّن يكسره */
    if (el) {
      if (isDesk() && !document.body.classList.contains('side-min')) el.style.setProperty('width', v + 'px', 'important');
      else el.style.removeProperty('width');
    }
    /* لو سحب الحرف وهو في الحالة الواسعة، بنرجّعه لحالة الأسماء */
    if (document.body.classList.contains('side-full') && v < SIDE_FULL_W) {
      document.body.classList.remove('side-full');
      try { localStorage.setItem(SIDE_STATE, 'mid'); } catch (e) { /* */ }
      paintSideBtn('mid');
    }
    try { localStorage.setItem(SIDE_KEY, String(v)); } catch (e) { /* */ }
    return v;
  }
  function sideInit() {
    sideSet(sideW());
    /* الحالة المحفوظة: min / mid / full. أي قيمة غريبة أو تصغير على الموبايل ترجع mid،
       عشان المستخدم مايتحبسش في حالة مش قادر يخرج منها. */
    let st = 'mid';
    try {
      st = localStorage.getItem(SIDE_STATE) || (localStorage.getItem(SIDE_MIN) === '1' ? 'min' : 'mid');
    } catch (e) { /* */ }
    sideApply(st);
    const side = document.querySelector('.side');
    if (!side || side.querySelector('.side-grip')) return;
    const grip = document.createElement('div');
    grip.className = 'side-grip';
    grip.title = 'اسحب لتغيير العرض · دبل كليك يرجّعه';
    side.appendChild(grip);
    let startX = 0, startW = 0, dragging = false;
    grip.addEventListener('pointerdown', e => {
      if (document.body.classList.contains('side-min')) return;
      dragging = true; startX = e.clientX; startW = side.getBoundingClientRect().width;
      side.classList.add('dragging'); grip.setPointerCapture(e.pointerId); e.preventDefault();
    });
    grip.addEventListener('pointermove', e => {
      if (!dragging) return;
      sideSet(startW + (startX - e.clientX));   /* RTL: السحب لليسار بيوسّع */
    });
    const end = () => { if (!dragging) return; dragging = false; side.classList.remove('dragging'); };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => sideSet(268));
  }
  function sideToggle() {
    if (!isDesk()) { closeDrawer(); return; }
    const s = sideStateOf();
    sideApply(s === 'min' ? 'mid' : (s === 'mid' ? 'full' : 'min'));
  }
  ERP.sideToggle = sideToggle;

  /* ---------- لوحة الأوامر (Ctrl+K) + ورقة الاختصارات (F1) ---------- */
  function palette() {
    const mods = Object.values(ERP.modules).filter(allowed);
    const el = document.createElement('div');
    el.className = 'rz-pal-back';
    el.innerHTML = '<div class="rz-pal" role="dialog" aria-label="انتقل لشاشة">' +
      '<input id="rz-pal-q" placeholder="اكتب اسم الشاشة… (Enter يفتح الأولى · Esc يقفل)" autocomplete="off">' +
      '<div class="rz-pal-list" id="rz-pal-list"></div>' +
      '<div class="rz-pal-foot"><kbd>↑</kbd><kbd>↓</kbd> تنقل · <kbd>Enter</kbd> فتح · <kbd>Esc</kbd> إغلاق</div></div>';
    document.body.appendChild(el);
    const q = el.querySelector('#rz-pal-q'), list = el.querySelector('#rz-pal-list');
    let idx = 0, rows = [];
    const close = () => el.remove();
    function draw() {
      const t = q.value.trim().toLowerCase();
      rows = mods.filter(m => !t || String(m.title).toLowerCase().includes(t) || m.id.includes(t)).slice(0, 9);
      idx = Math.min(idx, Math.max(0, rows.length - 1));
      list.innerHTML = rows.length ? rows.map((m, i) => '<button class="rz-pal-row' + (i === idx ? ' on' : '') + '" data-i="' + i + '">' + ERP.ui.esc(m.title) + '<small>' + ERP.ui.esc(m.id) + '</small></button>').join('')
        : '<p class="rz-pal-empty">مفيش شاشة بالاسم ده</p>';
      list.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { close(); ERP.open(rows[Number(b.dataset.i)].id); });
    }
    q.oninput = () => { idx = 0; draw(); };
    q.onkeydown = e => {
      if (e.key === 'ArrowDown') { idx = Math.min(idx + 1, rows.length - 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { idx = Math.max(idx - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') { const m = rows[idx]; if (m) { close(); ERP.open(m.id); } }
      else if (e.key === 'Escape') close();
    };
    el.addEventListener('pointerdown', e => { if (e.target === el) close(); });
    draw(); q.focus();
  }
  /* ---------- خريطة الاختصارات (كلها بتظهر في F1) ---------- */
  const KEYS = [
    { k: 'Ctrl K', g: 'nav', label: 'انتقل لأي شاشة', run: () => palette() },
    { k: 'F1', g: 'nav', label: 'ورقة الاختصارات', run: () => shortcutsSheet() },
    { k: 'Alt ArrowRight', g: 'nav', label: 'التاب اللي بعده', run: () => cycleTab(1) },
    { k: 'Alt ArrowLeft', g: 'nav', label: 'التاب اللي قبله', run: () => cycleTab(-1) },
    { k: 'Alt W', g: 'nav', label: 'يقفل التاب الحالي', run: () => { const t = activeTab(); if (t) closeTab(t.key); } },
    { k: 'Alt B', g: 'nav', label: 'تصغير/تكبير القائمة', run: () => sideToggle() },
    { k: 'Alt H', g: 'screen', label: 'لوحة التحكم', run: () => ERP.open('dashboard') },
    { k: 'Alt S', g: 'screen', label: 'فاتورة مبيعات', run: () => ERP.open('sales') },
    { k: 'Alt N', g: 'screen', label: 'فواتير المبيعات', run: () => ERP.open('invoices') },
    { k: 'Alt R', g: 'screen', label: 'مرتجع مبيعات', run: () => ERP.open('returns', { kind: 'return' }) },
    { k: 'Alt X', g: 'screen', label: 'تبديلات', run: () => ERP.open('returns', { kind: 'exchange' }) },
    { k: 'Alt P', g: 'screen', label: 'فاتورة مشتريات', run: () => ERP.open('purchases') },
    { k: 'Alt O', g: 'screen', label: 'طلبات الموقع', run: () => ERP.open('orders') },
    { k: 'Alt I', g: 'screen', label: 'المخزون', run: () => ERP.open('inventory') },
    { k: 'Alt C', g: 'screen', label: 'العملاء', run: () => ERP.open('customers') },
    { k: 'Alt F', g: 'screen', label: 'الموردين', run: () => ERP.open('suppliers') },
    { k: 'Alt A', g: 'screen', label: 'الحسابات والخزنة', run: () => ERP.open('accounts') },
    { k: 'Alt M', g: 'screen', label: 'التسويق والكوبونات', run: () => ERP.open('marketing') },
    { k: 'Alt G', g: 'screen', label: 'التقارير', run: () => ERP.open('reports') },
    { k: 'Alt E', g: 'screen', label: 'المصروفات', run: () => ERP.open('expenses') },
    { k: 'Alt J', g: 'screen', label: 'الورديات', run: () => ERP.open('shifts') },
    { k: 'Alt D', g: 'screen', label: 'تقفيل اليوم', run: () => ERP.open('dayclose') },
    { k: 'Alt U', g: 'screen', label: 'الموظفين', run: () => ERP.open('staff') },
    { k: 'Alt T', g: 'screen', label: 'إعدادات المتجر', run: () => ERP.open('settings') },
    { k: 'Ctrl P', g: 'act', label: 'طباعة الشاشة الحالية', run: () => printScreen() },
    { k: '/', g: 'act', label: 'روح لخانة البحث', run: () => focusSearch() },
    { k: 'Ctrl Enter', g: 'act', label: 'حفظ الفورم المفتوح', run: () => saveActive() },
    { k: 'Esc', g: 'act', label: 'يقفل النافذة أو القايمة', run: () => escAll() },
    { k: 'Shift F10', g: 'act', label: 'قايمة سريعة (كليك يمين)', run: () => contextOnActive() }
  ];
  function escAll() {
    const p = document.querySelector('.rz-pal-back'); if (p) { p.remove(); return; }
    if (ERP.ui.closeContextMenu) ERP.ui.closeContextMenu();
    const m = document.querySelector('.erp-modal'); if (m) m.remove();
  }
  function printScreen() {
    const pane = document.querySelector('.tabpane:not([hidden])');
    const btn = pane && pane.querySelector('[data-print],#ivd-print,.erp-print,.print-btn,#inv-print');
    if (btn) { btn.click(); return; }
    window.print();
  }
  function saveActive() {
    const pane = document.querySelector('.tabpane:not([hidden])');
    const btn = pane && pane.querySelector('[data-save],#inv-save,.erp-save,.btn-save,.save-btn');
    if (btn) { btn.click(); ERP.ui.toast('اتحفظ'); return; }
    ERP.ui.toast('مفيش فورم مفتوح بيحتاج حفظ');
  }
  function focusSearch() {
    const pane = document.querySelector('.tabpane:not([hidden])');
    const inp = pane && pane.querySelector('input[type=search],input[placeholder*="بحث"],input[placeholder*="ابحث"],input[placeholder*="دور"]');
    if (inp) { inp.focus(); if (inp.select) inp.select(); } else ERP.ui.toast('مفيش خانة بحث في الشاشة دي');
  }
  function contextOnActive() {
    const pane = document.querySelector('.tabpane:not([hidden])');
    const row = pane && (pane.querySelector('tr[data-code]') || pane.querySelector('tbody tr'));
    if (!row) { ERP.ui.toast('مفيش صف تفتح عليه القايمة'); return; }
    const r = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 60, clientY: r.top + 16 }));
  }
  function matchKey(e, spec) {
    const parts = spec.toLowerCase().split(' ');
    const want = parts[parts.length - 1];
    if (String(e.key || '').toLowerCase() !== want) return false;
    if (parts.includes('ctrl') !== !!(e.ctrlKey || e.metaKey)) return false;
    if (parts.includes('alt') !== !!e.altKey) return false;
    if (parts.includes('shift') !== !!e.shiftKey) return false;
    return true;
  }
  function disp(spec) {
    const map = { arrowright: '→', arrowleft: '←', enter: 'Enter', esc: 'Esc' };
    return spec.split(' ').map(w => map[w.toLowerCase()] || w).join('+').replace(/\+/g, '</kbd><kbd>');
  }
  function shortcutsSheet() {
    const sec = (title, list, cols) => '<div class="rz-keys-sec"><h4>' + title + '</h4><div class="rz-keys-grid' + (cols === 3 ? ' cols3' : '') + '">' +
      list.map(it => '<div><span>' + ERP.ui.esc(it.label) + '</span><kbd>' + disp(it.k) + '</kbd></div>').join('') + '</div></div>';
    const nav = KEYS.filter(it => it.g === 'nav'), screens = KEYS.filter(it => it.g === 'screen'), acts = KEYS.filter(it => it.g === 'act');
    ERP.ui.modal({
      title: 'اختصارات الكيبورد',
      body: '<div class="rz-keys">' + sec('تنقل', nav) + sec('الشاشات', screens, 3) + sec('أوامر', acts) + '</div>',
      actions: [{ label: 'تمام', primary: true }]
    });
  }
  /* دليل الاستخدام: الشاشات في إيه + أهم الاختصارات (زرار «دليل الاستخدام» تحت القائمة) */
  function guideSheet() {
    const rows = [
      ['الرئيسية', 'مبيعات النهارده، آخر ٧ أيام، وتفاصيل اليوم'],
      ['فاتورة مبيعات', 'الكاشير: بحث بالكود أو الاسم، Enter يضيف، F2 يحفظ'],
      ['مرتجع مبيعات / تبديلات', 'رجوع قطعة أو تبديلها بقطعة تانية'],
      ['فاتورة مشتريات / مرتجع مشتريات', 'تسجيل البضاعة الجاية من المورد'],
      ['المخزون', 'الأصناف، الكميات، الجرد، والحد الأدنى'],
      ['الطلبات', 'طلبات المتجر ومراحل تنفيذها'],
      ['العملاء والموردين', 'بيانات الطرفين وكشوف الحساب'],
      ['الحسابات والمصروفات', 'الخزنة، التحصيل، والمصروفات'],
      ['التقارير', 'مبيعات وأرباح ومخزون على فترة'],
      ['الورديات وتقفيل اليوم', 'فتح وقفل الوردية وتقفيل اليومية']
    ];
    ERP.ui.modal({
      title: 'دليل الاستخدام',
      body: '<div class="rz-keys">' +
        '<div class="rz-keys-sec"><h4>الشاشات</h4><div class="rz-keys-grid">' +
        rows.map(r => '<div><span>' + ERP.ui.esc(r[0]) + '</span><small style="display:block;color:var(--muted);font-size:11px;margin-top:2px">' + ERP.ui.esc(r[1]) + '</small></div>').join('') +
        '</div></div>' +
        '<div class="rz-keys-sec"><h4>أهم الاختصارات</h4><div class="rz-keys-grid">' +
        '<div><span>انتقل لأي شاشة</span><kbd>Ctrl+K</kbd></div>' +
        '<div><span>فاتورة مبيعات</span><kbd>Alt+S</kbd></div>' +
        '<div><span>حفظ الفورم المفتوح</span><kbd>Ctrl+Enter</kbd></div>' +
        '<div><span>كل الاختصارات</span><kbd>F1</kbd></div>' +
        '</div></div></div>',
      actions: [{ label: 'تمام', primary: true }]
    });
  }

  function installKeys() {
    document.addEventListener('keydown', e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
      for (const item of KEYS) {
        const spec = item.k;
        const isPlain = !/ctrl|alt|shift|f1|esc|shift f10/i.test(spec) && spec !== '/';
        if (typing && isPlain) continue;
        if (matchKey(e, spec)) {
          if (spec === 'Ctrl K' || spec === 'F1' || spec === 'Ctrl P' || spec === '/' || /^Alt /.test(spec) || spec === 'Shift F10' || spec === 'Esc') e.preventDefault();
          try { item.run(); } catch (err) { console.error(err); }
          return;
        }
      }
    });
  }
  function cycleTab(dir) {
    const all = [...document.querySelectorAll('.tabs .tab[data-key]')];
    if (all.length < 2) return;
    const i = all.findIndex(t => t.classList.contains('on'));
    const next = all[(i + dir + all.length) % all.length];
    if (next) next.click();
  }

  /* الشريط الجانبي: أقسام مفتوحة/مقفولة، وكل بند بيبان تحته الشاشات بتاعته */
  /* الخمس أزرار اللي كانت بتاخد سطر تاني تحت الشريط: مكانها هنا في القائمة الجانبية.
     كل واحد بيفتح نفس الشاشة بنفس النوع (params) زي ما كان في الشريط بالظبط. */
  /* بند القائمة بيتفعّل لو الشاشة المفتوحة هي هو، وبنفس النوع (مرتجع/تبديل..) */
  function curTab() { return tabs.find(t => t.key === active) || null; }
  function itemOn(it, cur, cp) {
    if (!cur) return false;
    const id = it.mods[0];
    if (cur !== id) return false;
    const kind = (cp && cp.kind) || DEFKIND[id];
    if (it.params && it.params.kind) return kind === it.params.kind;
    if (DEFKIND[id]) return kind === DEFKIND[id];
    return true;
  }

  function renderSide() {
    const box = $('side-items');
    if (!box) return;
    const open = navOpen();
    const t = curTab(), cur = t && t.mod, cp = (t && t.params) || {};
    const nav = $('sb-nav'), st = nav ? nav.scrollTop : 0;

    /* الوضع: المحل أو المتجر. لو الشاشة المفتوحة في الوضع التاني بنبدّل عليه
       تلقائيًا، عشان البند المفتوح يبان من غير ما يدوّر عليه. */
    let mode = sbMode();
    const activeSec = groups.find(sec => sec.single ? sec.single === cur : sec.items.some(it => itemOn(it, cur, cp)));
    if (activeSec && activeSec.mode && activeSec.mode !== mode) {
      mode = activeSec.mode;
      try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* */ }
    }
    paintMode(mode);
    const shown = groups.filter(sec => !sec.mode || sec.mode === mode);

    const itemHtml = it => {
      const on = itemOn(it, cur, cp);
      const params = it.params ? " data-params='" + JSON.stringify(it.params) + "'" : '';
      return '<button class="side-item' + (on ? ' on' : '') + '" data-mod="' + it.mods[0] + '"' + params +
        (on ? ' aria-current="page"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[it.icon] || ICONS.box) + '</svg>' +
        '<span>' + ERP.ui.esc(it.label) + '</span></button>';
    };
    const groupIcon = ic => ic ? '<svg class="sb-gi" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[ic] || ICONS.box) + '</svg>' : '';

    box.innerHTML = shown.map(sec => {
      if (sec.single) {
        const on = cur === sec.single;
        return '<div class="sb-group sb-one"><button class="side-item top' + (on ? ' on' : '') + '" data-mod="' + sec.single + '"' +
          (on ? ' aria-current="page"' : '') + '>' +
          '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[sec.icon] || ICONS.home) + '</svg>' +
          '<span>' + ERP.ui.esc(sec.label) + '</span></button></div>';
      }
      const has = sec.items.some(it => itemOn(it, cur, cp));
      if (!sec.collapsible) {
        return '<div class="sb-group"><span class="sb-gl">' + groupIcon(sec.gicon) + '<span>' + ERP.ui.esc(sec.label) + '</span></span>' +
          '<div class="side-list">' + sec.items.map(itemHtml).join('') + '</div></div>';
      }
      /* مفتوحة: اللي المستخدم فتحها، أو مجموعة الوضع الحالي، أو اللي فيها الشاشة المفتوحة */
      const primary = sec.id === (mode === 'store' ? 'store' : 'shop');
      const isOpen = open[sec.id] === true || (open[sec.id] !== false && (has || primary));
      return '<div class="sb-group side-sec' + (isOpen ? ' open' : '') + (has ? ' has-on' : '') + '" data-sec="' + sec.id + '">' +
        '<button class="side-h" data-sectoggle="' + sec.id + '" aria-expanded="' + isOpen + '">' +
        groupIcon(sec.gicon) + '<span>' + ERP.ui.esc(sec.label) + '</span>' +
        (isOpen ? '' : '<span class="sb-cnt">' + ERP.ui.num(sec.items.length) + '</span>') +
        '<i class="side-caret" aria-hidden="true"></i></button>' +
        '<div class="side-list">' + sec.items.map(itemHtml).join('') + '</div></div>';
    }).join('');
    if (nav) nav.scrollTop = st;
  }

  function activeMod() { const t = tabs.find(x => x.key === active); return t && t.mod; }

  /* على الموبايل الشريط بيتفتح كدرج (drawer) — دي فتحه وقفله */
  const NAV_ICON = {
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  function paintNavToggle(open) {
    const t = $('nav-toggle');
    if (!t) return;
    t.innerHTML = open ? NAV_ICON.close : NAV_ICON.menu;
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    t.setAttribute('aria-label', open ? 'قفل القائمة' : 'القائمة');
  }
  function openDrawer() {
    if (document.body.classList.contains('side-min')) sideApply('mid');
    document.body.classList.add('nav-open');
    const b = $('side-backdrop'); if (b) b.hidden = false;
    paintNavToggle(true);
  }
  function closeDrawer() {
    document.body.classList.remove('nav-open');
    const b = $('side-backdrop'); if (b) b.hidden = true;
    paintNavToggle(false);
  }
  function closeFlyout() { closeDrawer(); }

  /* سحب لبرّه (ناحية اليمين في RTL) بيقفل الدرج */
  function drawerSwipe() {
    const side = document.querySelector('.side');
    if (!side || side.dataset.swipe) return;
    side.dataset.swipe = '1';
    let sx = 0, sy = 0, on = false;
    side.addEventListener('touchstart', e => {
      if (window.innerWidth > 1100 || !e.touches[0]) return;
      on = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    side.addEventListener('touchmove', e => {
      if (!on || !e.touches[0]) return;
      const dx = e.touches[0].clientX - sx, dy = Math.abs(e.touches[0].clientY - sy);
      if (dx > 62 && dy < 48) { on = false; closeDrawer(); }
    }, { passive: true });
    side.addEventListener('touchend', () => { on = false; }, { passive: true });
  }

  /* تغيير المقاس: ننضّف أي عرض مضمّن أو تصغير اتساب من الديسكتوب */
  let lastDesk = window.innerWidth > 1100;
  window.addEventListener('resize', () => {
    const desk = window.innerWidth > 1100;
    if (desk === lastDesk) return;
    lastDesk = desk;
    const el = document.querySelector('.side');
    if (!desk) {
      /* على الموبايل الدرج عرضه من الـCSS — بنشيل أي عرض مضمّن وأي حالة تصغير،
         من غير ما نمسح الحالة المحفوظة، فترجع زي ما كانت على الديسكتوب */
      if (el) el.style.removeProperty('width');
      document.body.classList.remove('side-min');
      document.body.classList.remove('side-full');
      closeDrawer();
    } else {
      closeDrawer();
      let st = 'mid';
      try { st = localStorage.getItem(SIDE_STATE) || 'mid'; } catch (e) { /* */ }
      if (st !== 'min' && st !== 'full') st = 'mid';
      sideApply(st);
    }
  });

  ERP.open = function (id, params, forceNew) {
    const m = ERP.modules[id];
    if (!m) return ERP.ui.toast('الشاشة دي مش موجودة');
    if (!allowed(m)) return ERP.ui.toast('مفيش عندك صلاحية للشاشة دي');
    let t = !m.multi && !forceNew ? tabs.find(x => x.mod === id) : null;
    if (!t) {
      const key = id + ':' + (++seq);
      const pane = document.createElement('div'); pane.className = 'tabpane'; pane.hidden = true; pane.dataset.pane = id;
      $('panes').appendChild(pane);
      t = { key, mod: id, params: params || {}, title: m.title, pane };
      tabs.push(t);
      const ctx = {
        params: t.params, tab: t,
        setTitle(s) { t.title = s; renderTabs(); },
        close() { closeTab(t.key); }
      };
      try { m.render(pane, ctx); } catch (e) { console.error(e); pane.innerHTML = '<div class="erp-empty">حصل خطأ في الشاشة دي</div>'; }
    } else if (params) { t.params = params; if (m.onParams) m.onParams(t.pane, params); }
    activate(t.key);
    ERP.events.emit('tab:open', { id });
  };

  const AR_DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const arNum = n => String(n).replace(/\d/g, d => AR_DIGITS[+d]);
  function pageSub() {
    const d = new Date();
    const who = ERP.user ? (ERP.ROLES[ERP.user.role] ? ERP.ROLES[ERP.user.role].label : '') : '';
    return AR_DAYS[d.getDay()] + ' ' + arNum(d.getDate()) + ' ' + AR_MONTHS[d.getMonth()] + (who ? ' · ' + who : '');
  }
  function setPageTitle(t) {
    const el = document.getElementById('page-title'), sub = document.getElementById('page-sub');
    const m = t && ERP.modules[t.mod];
    if (el) el.textContent = m ? m.title : (t ? t.title : 'الرئيسية');
    if (sub) sub.textContent = pageSub();
  }

  function activate(key) {
    active = key;
    tabs.forEach(t => { t.pane.hidden = t.key !== key; if (t.pane.tabIndex < 0) t.pane.tabIndex = -1; });
    const t = tabs.find(x => x.key === key);
    /* خلّي التاب نفسه هو اللي عليه التركيز عشان PageDown/Home/End يسكرولوا */
    if (t && t.pane && !t.pane.contains(document.activeElement)) { try { t.pane.focus({ preventScroll: true }); } catch (e) { /* */ } }
    setPageTitle(t);
    const strip = document.getElementById('tabs');
    const cur = strip && strip.querySelector('.tab.on');
    if (strip && cur) {
      const cr = cur.getBoundingClientRect(), sr = strip.getBoundingClientRect();
      if (cr.right > sr.right) strip.scrollLeft += (cr.right - sr.right) + 10;
      else if (cr.left < sr.left) strip.scrollLeft -= (sr.left - cr.left) + 10;
    }
    document.querySelectorAll('.act').forEach(b => {
      /* لو الزرار ليه params (مرتجع/تبديل..) ما يتفعّلش غير لو الشاشة المفتوحة بنفس النوع */
      const bp = b.dataset.params ? JSON.parse(b.dataset.params) : null;
      const on = !!t && b.dataset.mod === t.mod && (!bp || bp.kind === ((t.params && t.params.kind) || DEFKIND[t.mod]));
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    renderSide(); renderSubrow();
    renderTabs();
  }
  function closeTab(key) {
    const i = tabs.findIndex(t => t.key === key); if (i < 0) return;
    tabs[i].pane.remove(); tabs.splice(i, 1);
    if (active === key) { if (tabs.length) activate(tabs[Math.max(0, i - 1)].key); else ERP.open('dashboard'); } else renderTabs();
  }
  function renderTabs() {
    $('tabs').innerHTML = tabs.map(t => `<div class="tab${t.key === active ? ' on' : ''}${String(t.key).split(':')[0] === 'dashboard' ? ' tab-dash' : ''}" data-tab="${t.key}">` +
      `<span class="tab-t">${ERP.ui.esc(t.title)}</span>` +
      (tabs.length > 1 && t.mod !== 'dashboard'
        ? `<button class="tab-x" data-close="${t.key}" title="إغلاق التبويب" aria-label="إغلاق التبويب">` +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
        : '') + '</div>').join('');
    /* تاب واحد بس (الرئيسية) = مفيش شريط تابات: العنوان فوق كفاية
       (بنسيب .tb-bar نفسه ظاهر لأن بار الموبايل السفلي جوّاه) */
    const top = document.querySelector('.topbar');
    if (top) top.classList.toggle('no-tabs', tabs.length <= 1);
    const addBox = document.getElementById('tb-add');
    if (addBox) addBox.innerHTML =
      ((ERP.modules.sales && allowed(ERP.modules.sales)) ? '<button class="tab add" data-newsale>+ فاتورة جديدة</button>' : '');
    /* خلّي التبويب المفتوح ظاهر بالكامل في الشريط لو الشريط بيتزحلق */
    const strip = $('tabs'), onTab = strip && strip.querySelector('.tab.on');
    if (onTab && strip.scrollWidth > strip.clientWidth + 2) {
      try { onTab.scrollIntoView({inline: 'nearest', block: 'nearest'}); } catch (e) {}
    }
  }

  document.addEventListener('click', e => {
    const t = e.target;
    const c = t.closest('[data-close]');
    if (c) { e.stopPropagation(); closeTab(c.dataset.close); return; }
    const secT = t.closest('[data-sectoggle]');
    if (secT) {
      const id = secT.dataset.sectoggle, box = secT.closest('.side-sec');
      const open = !box.classList.contains('open');
      box.classList.toggle('open', open); secT.setAttribute('aria-expanded', String(open)); setNavOpen(id, open);
      return;
    }
    const subT = t.closest('[data-subtoggle]');
    if (subT) {
      const id = subT.dataset.subtoggle, box = subT.closest('.side-sub');
      const open = !box.classList.contains('open');
      box.classList.toggle('open', open); subT.setAttribute('aria-expanded', String(open)); setNavOpen(id, open);
      return;
    }
    const nav = t.closest('[data-nav]');
    if (nav) {
      const g = groups.find(x => x.id === nav.dataset.nav);
      const first = g && g.mods ? g.mods[0] : nav.dataset.nav;
      closeDrawer(); ERP.open(first); return;
    }
    const mb = t.closest('[data-sbmode]');
    if (mb) { sbSetMode(mb.dataset.sbmode); return; }
    if (t.closest('#sb-search')) { closeDrawer(); palette(); return; }
    if (t.closest('#sb-help')) { shortcutsSheet(); return; }
    if (t.closest('#sb-doc')) { guideSheet(); return; }
    if (t.closest('#sb-close')) { closeDrawer(); return; }
    if (t.closest('#side-min')) { sideToggle(); return; }
    const goBtn = t.closest('[data-goto]');
    if (goBtn) { closeDrawer(); ERP.open(goBtn.dataset.goto); return; }
    if (t.closest('#nav-toggle')) { openDrawer(); return; }
    if (t.closest('#side-backdrop')) { closeDrawer(); return; }
    const tb = t.closest('[data-tab]');
    if (tb) { activate(tb.dataset.tab); return; }
    if (t.closest('[data-newsale]')) { ERP.open('sales', null, true); return; }
    if (t.closest('#theme-toggle')) { ERP.theme.toggle(); return; }
    const m = t.closest('[data-mod]');
    if (m) { closeFlyout(); ERP.open(m.dataset.mod, m.dataset.params ? JSON.parse(m.dataset.params) : undefined); return; }
    if (t.closest('#signout')) { if (ERP._auth) ERP._auth.signOut().then(() => location.reload()); else location.reload(); return; }
    if (!t.closest('.side') && !t.closest('#nav-toggle')) closeDrawer();
  });
  /* أوامر قوائم تطبيق سطح المكتب (ملف > فاتورة جديدة / فاتورة مشتريات).
     كل أمر بيتنفّذ مرة واحدة بس — نفس مستمع الـ document هو اللي بيفتح الشاشات. */
  (function desktopMenu() {
    const api = window.RAZMERA_DESKTOP_API;
    if (!api || !api.onMenu) return;
    api.onMenu(cmd => {
      if (cmd === 'new-sale') ERP.open('sales', null, true);
      else if (cmd === 'new-purchase') ERP.open('purchases', { kind: 'invoice' }, true);
    });
  })();

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeDrawer();
    if (e.key === 'F11') { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
  });

  function paintAvatar(url) {
    const el = $('who-av'); if (!el) return;
    if (url) { el.style.backgroundImage = 'url("' + url + '")'; el.textContent = ''; el.hidden = false; }
    else { el.style.backgroundImage = ''; el.textContent = (ERP.user && ERP.user.name ? ERP.user.name.trim().charAt(0) : '؟'); el.hidden = false; }
  }
  function showGate(msg) {
    $('gate').hidden = false; $('erp-app').hidden = true;
    const t = $('erp-toast'); if (t) t.hidden = true;   /* رسالة واحدة بس على شاشة القفل */
    const pw = $('gate-pass'); if (pw) pw.value = '';   /* كلمة المرور دايمًا بتتطلب من جديد */
    const b = $('gate-login'); if (b) { b.disabled = false; b.textContent = 'دخول'; }
    if (msg) $('gate-msg').textContent = msg;
  }
  /* أي نداء ليه سقف زمني: مفيش زرار يفضل «بيدخل…» للأبد */
  const withTimeout = (promise, ms, msg) => Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(msg || 'النت بطيء — جرّب تاني.')), ms))
  ]);
  /* الدخول باسم المستخدم وكلمة المرور */
  const gateErr = $('gate-err');
  const gateSay = (msg) => { if (!gateErr) return; gateErr.textContent = msg || ''; gateErr.hidden = !msg; };
  const gateBusy = (on) => { const b = $('gate-login'); if (b) { b.disabled = !!on; b.textContent = on ? 'بيدخل…' : 'دخول'; } };
  /* نسيت كلمة المرور: لينك على إيميل المالك */
  const forgotBtn = $('gate-forgot');
  if (forgotBtn) forgotBtn.addEventListener('click', async () => {
    if (!ERP._auth) return gateSay('الخدمة لسه بتحمّل — استنى ثانية وجرّب تاني.');
    const last = Number((() => { try { return localStorage.getItem('rz.resetAt') || 0; } catch (e) { return 0; } })());
    if (last && Date.now() - last < 10 * 60 * 1000) {
      const mins = Math.ceil((10 * 60 * 1000 - (Date.now() - last)) / 60000);
      return gateSay('بعتنالك لينك قبل كده — استنى ' + mins + ' دقيقة، أو بص على إيميلك (ومجلد السبام).');
    }
    forgotBtn.disabled = true; forgotBtn.textContent = 'بيبعت…';
    try {
      const email = await withTimeout(ERP._auth.resetPassword(), 20000);
      try { localStorage.setItem('rz.resetAt', String(Date.now())); } catch (e) { /* */ }
      gateSay('بعتنا لينك على ' + email + ' — افتحه وحدّد كلمة المرور، وبعدها ادخل بها هنا.');
    } catch (e) {
      gateSay(ERP._auth.errorText ? ERP._auth.errorText(e) : 'مش قادر أبعت اللينك دلوقتي — جرّب تاني.');
    }
    forgotBtn.disabled = false; forgotBtn.textContent = 'نسيت كلمة المرور؟';
  });
  $('gate-form').addEventListener('submit', async e => {
    e.preventDefault();
    gateSay('');
    const user = ($('gate-user').value || '').trim(), pass = $('gate-pass').value || '';
    if (!user || !pass) return gateSay('اكتب اسم المستخدم وكلمة المرور.');
    if ($('gate-login') && $('gate-login').disabled) return;   /* ضغطة مكررة = محاولة واحدة */
    if (!ERP._auth) return gateSay('الخدمة لسه بتحمّل — استنى ثانية وجرّب تاني.');
    gateBusy(true);
    let u = null;
    try { await withTimeout(ERP._auth.signInPassword(user, pass), 25000); }
    catch (err) { gateSay(ERP._auth && ERP._auth.errorText ? ERP._auth.errorText(err) : 'الدخول مش ماشي دلوقتي — جرّب تاني.'); gateBusy(false); return; }
    /* الدخول نجح: بنفتكر الاسم على الجهاز، وبندخل من غير ريفريش */
    try { localStorage.setItem('rz.lastuser', user); } catch (e) { /* */ }
    try { u = await ERP._auth.resolveUser(); } catch (e) { u = null; }
    gateBusy(false);
    if (!u) return gateSay(ERP.deniedEmail ? 'الحساب ' + ERP.deniedEmail + ' مش مضاف كموظف.' : 'الدخول فشل، جرّب تاني.');
    /* صلاحيات بيفتحها المالك من الإعدادات (الكاشير يقفل اليومية؟) */
    try {
      const pf = ERP.api.settings ? await ERP.api.settings.get('perms') : null;
      ERP.permFlags = { dayclose: !!(pf && pf.daycloseCashier) };
    } catch (e) { ERP.permFlags = {}; }
    enterApp(u);
  });
  try { const lu = localStorage.getItem('rz.lastuser'); if (lu && $('gate-user') && !$('gate-user').value) $('gate-user').value = lu; } catch (e) { /* */ }

  function enterApp(u) {
    ERP.user = u || ERP.user;
    $('gate').hidden = true; $('erp-app').hidden = false;
    buildChrome();
    try { sideInit(); } catch (e) { console.error('side init', e); }
    try { drawerSwipe(); } catch (e) { console.error('drawer swipe', e); }
    try { installKeys(); } catch (e) { console.error('keys init', e); }
    const want = new URLSearchParams(location.search).get('m');
    try { ERP.open(want && ERP.modules[want] ? want : 'dashboard'); }
    catch (e) { console.error(e); ERP.ui.toast('الشاشة مش راضية تفتح — اعمل تحديث للصفحة.'); }
    setTimeout(() => { if (ERP.catalog) ERP.catalog.syncIfStale(); }, 8000);
  }
  (async function start() {
    let u = null;
    try { u = await ERP._boot(); } catch (e) { console.error(e); return showGate('مش قادر يتصل بالسيرفر، راجع النت.'); }
    if (!u) {
      showGate(ERP.deniedEmail ? 'الحساب ' + ERP.deniedEmail + ' مش مضاف كموظف. اطلب من صاحب المتجر يضيفه من «الموظفين».' : null);
      if (ERP.bootAuthError) gateSay(ERP.bootAuthError);
      return;
    }
    enterApp(u);
  })();
  ERP.events.on('auth:changed', () => location.reload());

  /* ---------- التحديثات الفورية (تطبيق سطح المكتب بس) ---------- */
  /* الشريط ده مش بيبان في المتصفح: بيشتغل بس جوّه تطبيق Electron اللي
     فيه جسر التحديثات. بيقول إن فيه نسخة جديدة وهي بتتنزّل، ولما تجهز
     بيدّي زرار واحد يقفل التطبيق ويثبّت ويفتح تاني. */
  (function updatesBar() {
    const api = window.RAZMERA_DESKTOP_API;
    if (!api || !api.updates) return;
    let el = null;
    const box = () => {
      if (el && el.isConnected) return el;
      el = document.createElement('div');
      el.className = 'upd-bar';
      el.hidden = true;
      document.body.appendChild(el);
      return el;
    };
    const draw = st => {
      const b = box();
      if (!st || !st.state) return;
      if (st.state === 'available' || st.state === 'downloading') {
        const pct = st.state === 'downloading' ? ' — ' + (st.percent || 0) + '%' : '';
        b.innerHTML = '<span>بتنزّل نسخة جديدة' + (st.latest ? ' (' + ERP.ui.esc(st.latest) + ')' : '') + pct + '</span>';
        b.hidden = false;
        return;
      }
      if (st.state === 'ready') {
        const deb = st.flavor === 'deb';
        b.innerHTML = '<span>نسخة جديدة جاهزة' + (st.latest ? ' (' + ERP.ui.esc(st.latest) + ')' : '') + '</span>' +
          '<button type="button" class="upd-go">' + (deb ? 'تحديث الآن' : 'إعادة التشغيل والتحديث') + '</button>';
        b.hidden = false;
        const btn = b.querySelector('.upd-go');
        if (btn) btn.onclick = () => {
          btn.disabled = true;
          btn.textContent = deb ? 'بيثبّت…' : 'بيحدّث…';
          api.updates.install();
        };
        return;
      }
      /* نسخة deb: التثبيت بيمر على كلمة سر النظام */
      if (st.state === 'installing') {
        b.innerHTML = '<span>بيثبّت النسخة الجديدة — هتظهرلك نافذة كلمة السر مرة واحدة</span>';
        b.hidden = false;
        return;
      }
      if (st.state === 'installed') {
        b.innerHTML = '<span>اتثبّتت' + (st.latest ? ' (' + ERP.ui.esc(st.latest) + ')' : '') + ' — التطبيق بيفتح من جديد</span>';
        b.hidden = false;
        return;
      }
      if (st.state === 'manual') {
        b.innerHTML = '<span>التحديث اتنزّل بس محتاج تثبيت يدوي</span>' +
          '<button type="button" class="upd-go">افتح ملف التثبيت</button>';
        b.hidden = false;
        const btn = b.querySelector('.upd-go');
        if (btn) btn.onclick = () => { btn.disabled = true; api.updates.openFile(); };
        return;
      }
      /* التحقق من توقيع التحديث قبل التثبيت */
      if (st.state === 'verifying') {
        b.innerHTML = '<span>بتتأكد من توقيع التحديث…</span>';
        b.hidden = false;
        return;
      }
      if (st.state === 'rejected') {
        b.innerHTML = '<span>' + ERP.ui.esc(st.message || 'التحديث اترفض') + '</span>';
        b.hidden = false;
        return;
      }
      if (st.state === 'error') { b.hidden = true; return; }
      b.hidden = true;
    };
    api.updates.onStatus(draw);
    api.updates.status().then(draw).catch(() => {});
  })();

  /* ---------- زر «تحقق من التحديثات» ---------- */
  /* بيسأل جسر التطبيق بدل ما يسيب المستخدم يخمّن: يقول نسخة جديدة
     موجودة أو انت على أحدث نسخة، وبعد ٢٠ ثانية بيسيب الانتظار ويقول
     إن الفحص خد وقت — مفيش لفة ما بتخلصش. */
  (function updateCheck() {
    const btn = document.getElementById('sb-upd');
    if (!btn) return;
    const msg = document.getElementById('sb-upd-msg');
    const api = window.RAZMERA_DESKTOP_API;
    const desk = !!(api && api.updates && api.updates.check);
    let waiting = false, timer = null;
    const say = (t, kind) => {
      if (msg) msg.textContent = t;
      btn.dataset.st = kind || '';
      btn.disabled = false;
      if (timer) { clearTimeout(timer); timer = null; }
    };
    const TERM = { current: 1, available: 1, downloading: 1, ready: 1, rejected: 1, error: 1 };
    const apply = st => {
      if (!st || !waiting || !TERM[st.state]) return;
      waiting = false;
      if (st.state === 'current') say('انت على أحدث نسخة', 'ok');
      else if (st.state === 'available' || st.state === 'downloading') say('فيه نسخة جديدة — بتتنزّل', 'new');
      else if (st.state === 'ready') say('نسخة جديدة جاهزة — بتركب من الشريط تحت', 'new');
      else if (st.state === 'rejected') say('التحديث اترفض — مش هيتركب', 'err');
      else say('معرفناش نتحقق — جرّب تاني', 'err');
    };
    if (api && api.updates && api.updates.onStatus) api.updates.onStatus(apply);
    btn.onclick = async () => {
      if (!desk) { say('انت على أحدث نسخة من الويب — التحديثات التلقائية في تطبيق سطح المكتب', 'ok'); return; }
      if (waiting) return;
      waiting = true;
      btn.disabled = true;
      btn.dataset.st = 'wait';
      if (msg) msg.textContent = 'بيفحص…';
      timer = setTimeout(() => {
        if (!waiting) return;
        waiting = false;
        say('الفحص خد وقت — جرّب تاني', 'err');
      }, 20000);
      try {
        const st = await api.updates.check();
        apply(st);
      } catch (e) {
        waiting = false;
        say('معرفناش نتحقق — جرّب تاني', 'err');
      }
    };
    if (!desk) { if (msg) msg.textContent = 'في تطبيق سطح المكتب بس'; return; }
    api.updates.status().then(st => {
      if (!st) return;
      if (st.state === 'ready') say('نسخة جديدة جاهزة — بتركب من الشريط تحت', 'new');
      else if (st.state === 'downloading') say('بتنزّل نسخة جديدة…', 'new');
    }).catch(() => {});
  })();
})();
