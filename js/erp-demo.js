/* نموذج تجريبي لشاشة الفاتورة — بيانات وهمية، مفيش حفظ حقيقي */
const AR = n => Number(n).toLocaleString('ar-EG');
const PRODUCTS = [
  { id: '1001', name: 'طقم ساتان كلاسيك', price: 850, stock: 8, unit: 'طقم' },
  { id: '1002', name: 'روب حرير بحزام', price: 960, stock: 3, unit: 'قطعة' },
  { id: '1003', name: 'قميص نوم قطن', price: 650, stock: 12, unit: 'قطعة' },
  { id: '1005', name: 'طقم سرير قطن مصري', price: 1450, stock: 0, unit: 'طقم' }
];
const WHOLE = 0.85; // خصم الجملة التجريبي
let invoices = [], cur = 0, seq = 0;
const $ = id => document.getElementById(id);
const nowStr = () => new Date().toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });

function newInvoice() { seq++; invoices.push({ no: seq, lines: [], cust: '', pay: 'كاش', list: 'retail', box: 0, notes: '' }); cur = invoices.length - 1; renderAll(); }
const inv = () => invoices[cur];
const unitPrice = p => inv().list === 'whole' ? Math.round(p.price * WHOLE) : p.price;

function renderTabs() {
  $('tabs').innerHTML = invoices.map((v, i) =>
    `<div class="tab${i === cur ? ' on' : ''}" data-tab="${i}">فاتورة ${AR(v.no)}${v.lines.length ? ' (' + AR(v.lines.length) + ' صنف)' : ''}${invoices.length > 1 ? '<i data-close="' + i + '">×</i>' : ''}</div>`
  ).join('') + '<button class="tab add" id="addTab">+ فاتورة جديدة</button>';
}
function renderRows() {
  const v = inv();
  $('empty').hidden = v.lines.length > 0;
  $('rows').innerHTML = v.lines.map((l, i) => {
    const p = PRODUCTS.find(x => x.id === l.id), pr = unitPrice(p), tot = Math.round(pr * l.qty * (1 - l.disc / 100));
    const over = l.qty > p.stock;
    return `<tr><td>${p.name}</td>
      <td><span class="qty"><button data-m="${i}">−</button><b>${AR(l.qty)}</b><button data-p="${i}">+</button></span></td>
      <td class="hm">${p.unit}</td><td>${AR(pr)}</td>
      <td><input type="number" min="0" max="100" value="${l.disc}" data-d="${i}"></td>
      <td><b>${AR(tot)}</b></td>
      <td class="hm"><input class="nt" value="${l.note || ''}" data-n="${i}" placeholder="ملاحظة"></td>
      <td class="hm">${AR(p.stock)}</td><td class="hm"><div class="th" style="margin:auto"></div></td>
      <td class="hm">${over ? '<span class="warn">أكتر من المخزون</span>' : p.stock <= 3 ? '<span class="warn">مخزون قليل</span>' : ''}</td>
      <td><button class="del" data-x="${i}" aria-label="حذف">×</button></td></tr>`;
  }).join('');
  let n = 0, sub = 0, net = 0;
  v.lines.forEach(l => { const p = PRODUCTS.find(x => x.id === l.id); n += l.qty; sub += unitPrice(p) * l.qty; net += Math.round(unitPrice(p) * l.qty * (1 - l.disc / 100)); });
  $('t-n').textContent = AR(n); $('t-sub').textContent = AR(sub); $('t-disc').textContent = AR(sub - net);
  $('t-pts').textContent = AR(Math.floor(net / 100)); $('t-net').textContent = AR(net) + ' ج.م';
}
function renderSide() {
  const v = inv();
  $('f-date').value = nowStr(); $('cust').value = v.cust; $('f-pay').value = v.pay; $('f-list').value = v.list; $('f-notes').value = v.notes; $('f-box').selectedIndex = v.box;
}
function renderGrid() {
  $('grid').innerHTML = PRODUCTS.map(p => `<button class="card" data-add="${p.id}"><div class="th"></div><b>${p.name}</b><span>${AR(unitPrice(p))} ج.م</span></button>`).join('');
}
function renderAll() { renderTabs(); renderSide(); renderRows(); renderGrid(); }

function addLine(id) {
  const v = inv(), l = v.lines.find(x => x.id === id);
  if (l) l.qty++; else v.lines.push({ id, qty: 1, disc: 0, note: '' });
  renderTabs(); renderRows();
}
function search(q) {
  const box = $('res'); q = q.trim();
  if (!q) { box.hidden = true; return; }
  const list = PRODUCTS.filter(p => p.name.includes(q) || p.id.includes(q));
  box.hidden = false;
  box.innerHTML = list.length ? list.map(p => `<button class="res" data-add="${p.id}"><div class="th"></div><b>${p.name}</b><span>${p.id} · مخزون ${AR(p.stock)}</span><span>${AR(unitPrice(p))} ج.م</span></button>`).join('') : '<div class="res"><span>مفيش منتج بالاسم ده</span></div>';
}
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2200); }
function save() {
  if (!inv().lines.length) { toast('الفاتورة فاضية'); return; }
  toast('نموذج تجريبي: في النسخة الحقيقية هنا بيتحفظ وبيتطبع الإيصال');
}

document.addEventListener('click', e => {
  const t = e.target;
  const add = t.closest('[data-add]'); if (add) { addLine(add.dataset.add); $('res').hidden = true; $('q').value = ''; return; }
  if (t.closest('#addTab')) { newInvoice(); return; }
  const cl = t.dataset.close; if (cl !== undefined) { invoices.splice(+cl, 1); cur = Math.min(cur, invoices.length - 1); renderAll(); e.stopPropagation(); return; }
  const tab = t.closest('[data-tab]'); if (tab) { cur = +tab.dataset.tab; renderAll(); return; }
  const m = t.dataset.m, p = t.dataset.p, x = t.dataset.x;
  if (m !== undefined) { const l = inv().lines[+m]; if (--l.qty <= 0) inv().lines.splice(+m, 1); renderTabs(); renderRows(); }
  if (p !== undefined) { inv().lines[+p].qty++; renderRows(); }
  if (x !== undefined) { inv().lines.splice(+x, 1); renderTabs(); renderRows(); }
  if (t.closest('#touchBtn')) { $('grid').hidden = !$('grid').hidden; $('touchBtn').classList.toggle('on', !$('grid').hidden); }
  if (t.closest('#save')) save();
  if (t.closest('.act') || t.closest('.ri')) toast('نموذج تجريبي: الشاشة دي لسه ما اتبنتش');
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') search(t.value);
  if (t.dataset.d !== undefined) { inv().lines[+t.dataset.d].disc = Math.max(0, Math.min(100, +t.value || 0)); renderRowsKeep(t); }
  if (t.dataset.n !== undefined) inv().lines[+t.dataset.n].note = t.value;
  if (t.id === 'cust') inv().cust = t.value;
  if (t.id === 'f-notes') inv().notes = t.value;
});
function renderRowsKeep(t) { const i = t.dataset.d; renderRows(); const n = document.querySelector('[data-d="' + i + '"]'); if (n) { n.focus(); n.setSelectionRange?.(99, 99); } }
document.addEventListener('change', e => {
  if (e.target.id === 'f-pay') inv().pay = e.target.value;
  if (e.target.id === 'f-box') inv().box = e.target.selectedIndex;
  if (e.target.id === 'f-list') { inv().list = e.target.value; renderRows(); renderGrid(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'F9') { e.preventDefault(); $('q').focus(); }
  if (e.key === 'F2') { e.preventDefault(); save(); }
  if (e.key === 'F11') { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
  if (e.key === 'Enter' && e.target.id === 'q') { const f = document.querySelector('#res [data-add]'); if (f) f.click(); }
});
newInvoice();
