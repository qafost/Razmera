/* ============================================================
   RAZMERA ERP — shell.js: الشريط الجانبي + الشريط العلوي + التابات + الدخول.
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
  const tabs = [];       // {key, mod, params, title, btn, pane}
  let active = null, seq = 0;

  function allowed(m) { return !m.perm || ERP.can(m.perm); }

  function buildChrome() {
    const mods = Object.values(ERP.modules).filter(allowed);
    $('rail-items').innerHTML = mods.filter(m => m.rail).sort((a, b) => a.rail.order - b.rail.order).map(m =>
      `<button class="ri" data-mod="${m.id}" title="${m.rail.label}"><svg viewBox="0 0 24 24">${ICONS[m.rail.icon] || ICONS.box}</svg><span>${m.rail.label}</span></button>`).join('');
    const bars = [];
    mods.forEach(m => [].concat(m.bar || []).forEach(b => bars.push({ m, b })));
    $('actions').innerHTML = bars.sort((x, y) => x.b.order - y.b.order).map(({ m, b }) =>
      `<button class="act${b.end ? ' end' : ''}" data-mod="${m.id}"${b.params ? " data-params='" + JSON.stringify(b.params) + "'" : ''}>${b.label}</button>`).join('');
    $('who').textContent = ERP.user.name + ' · ' + ERP.ROLES[ERP.user.role].label + (ERP.demo ? ' (تجربة)' : '');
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
    document.querySelectorAll('.ri,.act').forEach(b => b.classList.toggle('on', !!t && b.dataset.mod === t.mod));
    renderTabs();
  }
  function closeTab(key) {
    const i = tabs.findIndex(t => t.key === key); if (i < 0) return;
    tabs[i].pane.remove(); tabs.splice(i, 1);
    if (active === key) { if (tabs.length) activate(tabs[Math.max(0, i - 1)].key); else ERP.open('dashboard'); } else renderTabs();
  }
  function renderTabs() {
    $('tabs').innerHTML = tabs.map(t => `<div class="tab${t.key === active ? ' on' : ''}" data-tab="${t.key}">${ERP.ui.esc(t.title)}${tabs.length > 1 && t.mod !== 'dashboard' ? `<i data-close="${t.key}">×</i>` : ''}</div>`).join('') +
      (ERP.modules.sales && allowed(ERP.modules.sales) ? '<button class="tab add" data-newsale>+ فاتورة جديدة</button>' : '');
  }

  document.addEventListener('click', e => {
    const t = e.target;
    const c = t.closest('[data-close]'); if (c) { closeTab(c.dataset.close); return; }
    const tb = t.closest('[data-tab]'); if (tb) { activate(tb.dataset.tab); return; }
    if (t.closest('[data-newsale]')) { ERP.open('sales', null, true); return; }
    const m = t.closest('[data-mod]'); if (m) { ERP.open(m.dataset.mod, m.dataset.params ? JSON.parse(m.dataset.params) : undefined); return; }
    if (t.closest('#signout')) { if (ERP._auth) ERP._auth.signOut().then(() => location.reload()); else location.reload(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'F11') { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
  });

  function showGate(msg) {
    $('gate').hidden = false; $('erp-app').hidden = true;
    if (msg) $('gate-msg').textContent = msg;
  }
  $('gate-signin').addEventListener('click', () => ERP._auth && ERP._auth.signIn().catch(() => ERP.ui.toast('الدخول فشل، جرّبي تاني')));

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
