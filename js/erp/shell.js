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
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6"/>'
  };
  /* مجموعات الشريط الجانبي: كل زرار بيفتح مجموعته (أو الشاشة نفسها لو لوحده) */
  const GROUPS = [
    { id: 'home', label: 'الرئيسية', icon: 'home', mods: ['dashboard'] },
    { id: 'sell', label: 'البيع', icon: 'cart', mods: ['sales'] },
    { id: 'stock', label: 'المخزون', icon: 'box', mods: ['inventory', 'purchases', 'suppliers'] },
    { id: 'orders', label: 'الطلبات', icon: 'receipt', mods: ['orders'] },
    { id: 'people', label: 'العملاء', icon: 'user', mods: ['customers'] },
    { id: 'money', label: 'الحسابات', icon: 'card', mods: ['accounts', 'reports'] },
    { id: 'growth', label: 'التسويق', icon: 'tag', mods: ['marketing'] },
    { id: 'team', label: 'الفريق', icon: 'users', mods: ['staff', 'settings'] }
  ];
  /* ---------- الثيم (فاتح/غامق) ---------- */
  const THEME_KEY = 'razmera-theme';
  const THEME_ICONS = {
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M5.2 18.8L7 17M17 7l1.8-1.8"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'
  };
  function getTheme() { try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } }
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
  let active = null, seq = 0, groups = [];

  function allowed(m) { return !m.perm || ERP.can(m.perm); }

  function buildGroups(mods) {
    const railMods = mods.filter(m => m.rail);
    const byId = {}; railMods.forEach(m => byId[m.id] = m);
    const out = [], used = new Set();
    GROUPS.forEach(g => {
      const list = g.mods.filter(id => byId[id]);
      if (!list.length) return;
      list.forEach(id => used.add(id));
      out.push({ id: g.id, label: g.label, icon: g.icon, mods: list });
    });
    railMods.filter(m => !used.has(m.id)).sort((a, b) => a.rail.order - b.rail.order).forEach(m =>
      out.push({ id: 'x-' + m.id, label: m.rail.label, icon: m.rail.icon, mods: [m.id] }));
    return out;
  }

  function buildChrome() {
    const mods = Object.values(ERP.modules).filter(allowed);
    groups = buildGroups(mods);
    $('rail-items').innerHTML = groups.map(g => {
      const one = g.mods.length === 1;
      return `<button class="ri" data-group="${g.id}" aria-expanded="false" title="${g.label}">` +
        `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[g.icon] || ICONS.box}</svg>` +
        `<span>${g.label}</span>${one ? '' : '<i class="ri-caret" aria-hidden="true"></i>'}</button>`;
    }).join('');
    const bars = [];
    mods.forEach(m => [].concat(m.bar || []).forEach(b => bars.push({ m, b })));
    $('actions').innerHTML = bars.sort((x, y) => x.b.order - y.b.order).map(({ m, b }) =>
      `<button class="act${b.end ? ' end' : ''}" data-mod="${m.id}"${b.params ? " data-params='" + JSON.stringify(b.params) + "'" : ''}>${b.label}</button>`).join('') +
      '<button class="theme-toggle" id="theme-toggle" type="button"></button>';
    applyTheme(getTheme());
    $('who').textContent = ERP.user.name + ' · ' + ERP.ROLES[ERP.user.role].label + (ERP.demo ? ' (تجربة)' : '');
  }

  function activeMod() { const t = tabs.find(x => x.key === active); return t && t.mod; }

  function closeFlyout() {
    const f = document.querySelector('.rail-flyout');
    if (f) f.remove();
    const bd = document.querySelector('.rail-backdrop');
    if (bd) bd.remove();
    document.querySelectorAll('[data-group]').forEach(b => {
      b.setAttribute('aria-expanded', 'false');
      b.classList.remove('open');
    });
  }

  function openFlyout(gid) {
    const g = groups.find(x => x.id === gid);
    if (!g || g.mods.length < 2) return;
    closeFlyout();
    const el = document.createElement('div');
    el.className = 'rail-flyout';
    el.dataset.group = g.id;
    const cur = activeMod();
    el.innerHTML = `<div class="rf-h">${g.label}</div>` + g.mods.map(id => {
      const m = ERP.modules[id];
      return `<button class="rf-item${id === cur ? ' on' : ''}" data-mod="${id}">` +
        `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[(m.rail && m.rail.icon) || g.icon] || ICONS.box}</svg>` +
        `<span>${m.title}</span></button>`;
    }).join('');
    const bd = document.createElement('div');
    bd.className = 'rail-backdrop';
    $('erp-app').appendChild(bd);
    $('erp-app').appendChild(el);
    const btn = document.querySelector(`[data-group="${g.id}"]`);
    if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.classList.add('open'); }
  }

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

  function activate(key) {
    active = key;
    tabs.forEach(t => t.pane.hidden = t.key !== key);
    const t = tabs.find(x => x.key === key);
    document.querySelectorAll('.act').forEach(b => b.classList.toggle('on', !!t && b.dataset.mod === t.mod));
    document.querySelectorAll('[data-group]').forEach(b => {
      const g = groups.find(x => x.id === b.dataset.group);
      b.classList.toggle('on', !!t && !!g && g.mods.includes(t.mod));
    });
    renderTabs();
  }
  function closeTab(key) {
    const i = tabs.findIndex(t => t.key === key); if (i < 0) return;
    tabs[i].pane.remove(); tabs.splice(i, 1);
    if (active === key) { if (tabs.length) activate(tabs[Math.max(0, i - 1)].key); else ERP.open('dashboard'); } else renderTabs();
  }
  function renderTabs() {
    $('tabs').innerHTML = tabs.map(t => `<div class="tab${t.key === active ? ' on' : ''}" data-tab="${t.key}">` +
      `<span class="tab-t">${ERP.ui.esc(t.title)}</span>` +
      (tabs.length > 1 && t.mod !== 'dashboard'
        ? `<button class="tab-x" data-close="${t.key}" title="إغلاق التبويب" aria-label="إغلاق التبويب">` +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
        : '') + '</div>').join('') +
      (ERP.modules.sales && allowed(ERP.modules.sales) ? '<button class="tab add" data-newsale>+ فاتورة جديدة</button>' : '');
  }

  document.addEventListener('click', e => {
    const t = e.target;
    const c = t.closest('[data-close]');
    if (c) { e.stopPropagation(); closeTab(c.dataset.close); return; }
    const grp = t.closest('[data-group]');
    if (grp) {
      const g = groups.find(x => x.id === grp.dataset.group);
      if (!g) return;
      if (g.mods.length === 1) { closeFlyout(); ERP.open(g.mods[0]); return; }
      const open = document.querySelector('.rail-flyout');
      if (open && open.dataset.group === g.id) closeFlyout(); else openFlyout(g.id);
      return;
    }
    const tb = t.closest('[data-tab]');
    if (tb) { activate(tb.dataset.tab); return; }
    if (t.closest('[data-newsale]')) { ERP.open('sales', null, true); return; }
    if (t.closest('#theme-toggle')) { ERP.theme.toggle(); return; }
    const m = t.closest('[data-mod]');
    if (m) { closeFlyout(); ERP.open(m.dataset.mod, m.dataset.params ? JSON.parse(m.dataset.params) : undefined); return; }
    if (t.closest('#signout')) { if (ERP._auth) ERP._auth.signOut().then(() => location.reload()); else location.reload(); return; }
    if (!t.closest('.rail-flyout')) closeFlyout();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeFlyout();
    if (e.key === 'F11') { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
  });

  function showGate(msg) {
    $('gate').hidden = false; $('erp-app').hidden = true;
    if (msg) $('gate-msg').textContent = msg;
  }
  /* الدخول: بعد ما ينجح بنعمل boot تاني على طول عشان يخش المنصة في نفس التشغيل
     (قبل كده كان لازم يقفل التطبيق ويفتحه تاني عشان الحالة تتقرأ من جديد) */
  $('gate-signin').addEventListener('click', async () => {
    if (!ERP._auth) return;
    const b = $('gate-signin');
    b.disabled = true; b.textContent = 'جاري الدخول…';
    let signed = false;
    try {
      await ERP._auth.signIn();
      signed = true;
      const u = await ERP._boot();
      if (!u) { b.disabled = false; b.textContent = 'الدخول بحساب Google'; return showGate(ERP.deniedEmail ? 'الحساب ' + ERP.deniedEmail + ' مش مضاف كموظف. اطلبي من صاحب المتجر يضيفه من «الموظفين».' : 'الدخول تم بس مفيش حساب مرتبط.'); }
      $('gate').hidden = true; $('erp-app').hidden = false;
      buildChrome();
      const want = new URLSearchParams(location.search).get('m');
      ERP.open(want && ERP.modules[want] ? want : 'dashboard');
    } catch (e) {
      console.error(e);
      if (signed) { location.reload(); return; }   /* دخل فعلاً: نعيد التحميل بدل ما نعلّقه على شاشة الدخول */
      b.disabled = false; b.textContent = 'الدخول بحساب Google';
      ERP.ui.toast('الدخول فشل، جرّبي تاني');
    }
  });

  (async function start() {
    let u = null;
    try { u = await ERP._boot(); } catch (e) { console.error(e); return showGate('مش قادر يتصل بالسيرفر، راجعي النت.'); }
    if (!u) return showGate(ERP.deniedEmail ? 'الحساب ' + ERP.deniedEmail + ' مش مضاف كموظف. اطلبي من صاحب المتجر يضيفه من «الموظفين».' : null);
    $('gate').hidden = true; $('erp-app').hidden = false;
    buildChrome();
    const want = new URLSearchParams(location.search).get('m');
    ERP.open(want && ERP.modules[want] ? want : 'dashboard');
  })();
  ERP.events.on('auth:changed', () => location.reload());
})();
