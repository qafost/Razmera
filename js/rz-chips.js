/* RAZMERA — شريط الأقسام: مكوّن واحد للرئيسية ولصفحة المتجر.
   المصدر هو مجموعة categories، والقسم اللي مفيش فيه منتجات مش بيظهر خالص. */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function list() {
    const D = window.RAZMERA_DATA;
    let cats = [], counts = {};
    try { cats = await D.getCategories(); } catch (e) { cats = []; }
    try {
      const all = await D.getProducts('all');
      (all || []).forEach(p => { const c = p && p.category; if (c) counts[c] = (counts[c] || 0) + 1; });
    } catch (e) { counts = {}; }
    const live = (cats || []).filter(c => counts[c.id] > 0);
    return [{ key: 'all', label: 'الكل' }].concat(live.map(c => ({ key: c.id, label: c.name })));
  }

  async function render(el, opts) {
    if (!el) return [];
    const o = opts || {};
    const items = await list();
    const active = o.active || 'all';
    if (!items.some(i => i.key === active)) {
      /* القسم المطلوب ملهوش منتجات: منعلّمش عليه، ومنسيبش المستخدم على شبكة فاضية */
      if (active !== 'all' && o.onEmpty) o.onEmpty();
    }
    el.innerHTML = items.map(i =>
      `<button class="chip${i.key === active ? ' active' : ''}" data-cat="${esc(i.key)}">${esc(i.label)}</button>`).join('');
    el.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const key = chip.getAttribute('data-cat');
      Array.prototype.forEach.call(el.querySelectorAll('.chip'), c => c.classList.toggle('active', c === chip));
      if (o.onPick) o.onPick(key);
    });
    return items;
  }

  window.RZ_CHIPS = { list, render };
})();
