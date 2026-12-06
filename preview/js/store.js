/* ============================================================
   السلة: محلية بالكامل (localStorage) — النموذج مش بيكتب في Firestore
   ============================================================ */
window.RZ = window.RZ || {};

RZ.KEY = 'rz.preview.cart.v1';

RZ.readCart = function(){
  try { return JSON.parse(localStorage.getItem(RZ.KEY) || '[]'); }
  catch(e){ return []; }
};
RZ.writeCart = function(items){
  localStorage.setItem(RZ.KEY, JSON.stringify(items));
  document.dispatchEvent(new CustomEvent('cart:change'));
};
RZ.cartCount = function(){
  return RZ.readCart().reduce(function(n,i){ return n + i.qty; }, 0);
};
RZ.addToCart = function(id, qty, variant){
  var items = RZ.readCart();
  var v = variant || '';
  var hit = items.find(function(i){ return i.id === id && i.variant === v; });
  if (hit) hit.qty += (qty || 1);
  else items.push({ id:id, qty:qty || 1, variant:v });
  RZ.writeCart(items);
};
RZ.setQty = function(id, variant, qty){
  var items = RZ.readCart();
  var i = items.find(function(x){ return x.id === id && x.variant === (variant||''); });
  if (!i) return;
  i.qty = Math.max(1, Math.min(50, qty));
  RZ.writeCart(items);
};
RZ.removeItem = function(id, variant){
  RZ.writeCart(RZ.readCart().filter(function(x){ return !(x.id === id && x.variant === (variant||'')); }));
};
RZ.clearCart = function(){ RZ.writeCart([]); };

/* المجموع: لو أي سعر مش متسجل، الإجمالي بيظهر «٠٠٠» مش رقم مخترع */
RZ.totals = function(){
  var items = RZ.readCart();
  var known = items.every(function(i){ var p = RZ.getProduct(i.id); return p && p.price !== null; });
  var sub = known ? items.reduce(function(n,i){ return n + RZ.getProduct(i.id).price * i.qty; }, 0) : null;
  return { items: items, count: items.reduce(function(n,i){ return n + i.qty; }, 0), subtotal: sub, known: known };
};

/* ?demo=1 : بيملا السلة بقطعتين عشان تشوف شكل السلة والدفع
   من غير ما تضيفي حاجة بإيدك. مفيش أي كتابة على المتجر. */
(function(){
  if (!/[?&]demo=1/.test(location.search)) return;
  if (RZ.readCart().length) return;
  RZ.writeCart([
    { id:'p1', qty:1, variant:'M / كريمي' },
    { id:'p2', qty:2, variant:'L / ذهبي' }
  ]);
})();
