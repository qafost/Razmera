/* ============================================================
   حالة النموذج — السلة محفوظة في المتصفح بس.
   مفيش أي كتابة على Firestore، ومفيش طلب بيتحفظ في أي مكان.
   ============================================================ */
window.RZ = window.RZ || {};

RZ.store = (function () {
  'use strict';
  const KEY = 'rz_proto_cart';

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; }
    catch (e) { return []; }
  }
  function write(rows) {
    try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) {}
    document.dispatchEvent(new CustomEvent('cart:change'));
  }

  /* سطر السلة: { id, variant, qty } */
  function add(id, variant, qty) {
    const rows = read();
    const key = id + '|' + (variant || '');
    const hit = rows.find(r => r.id + '|' + (r.variant || '') === key);
    if (hit) hit.qty += (qty || 1);
    else rows.push({ id: id, variant: variant || '', qty: qty || 1 });
    write(rows);
  }
  function setQty(id, variant, qty) {
    const rows = read();
    const key = id + '|' + (variant || '');
    const hit = rows.find(r => r.id + '|' + (r.variant || '') === key);
    if (!hit) return;
    hit.qty = Math.max(0, qty);
    write(rows.filter(r => r.qty > 0));
  }
  function remove(id, variant) {
    const key = id + '|' + (variant || '');
    write(read().filter(r => r.id + '|' + (r.variant || '') !== key));
  }
  function clear() { write([]); }
  function count() { return read().reduce((n, r) => n + r.qty, 0); }

  /* بيرجّع السلة مع بيانات المنتج من الكتالوج */
  async function detailed() {
    const all = await RZ.catalog.list();
    return read().map(r => {
      const p = all.find(x => String(x.id) === String(r.id));
      if (!p) return null;
      return { key: r.id + '|' + r.variant, id: p.id, name: p.name, image: p.image, price: p.price, variant: r.variant, qty: r.qty };
    }).filter(Boolean);
  }

  return { read, add, setQty, remove, clear, count, detailed };
})();
