/* ============================================================
   وحدة: expenses  (سندات)
   الملف ده بتاع الوحدة لوحدها. متعدّلش حاجة برّاه (core.js / shell.js / erp.css مشتركين).
   بتملك collections: vouchers
   العقد: سندات مصروفات (بتصنيف) ومقبوضات، كل سند يحرّك خزنة عبر ERP.api.accounts.cashOp.
   المصروفات بتزوّد dailyStats.expensesTotal. يطلق "expense:saved".
   ============================================================ */
(function () {
  const U = ERP.ui;
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const DEF_EXP = ['إيجار', 'كهرباء ومياه', 'مرتبات', 'شحن وتوصيل', 'تغليف وخامات', 'صيانة', 'تسويق', 'أخرى'];
  const DEF_REC = ['تحصيل دفعة', 'إيداع نقدي', 'أخرى'];

  ERP.register({
    id: 'expenses', title: 'سندات', perm: 'expenses',
    bar: [{ label: 'سند مصروفات', order: 60, params: { kind: 'expense' } }, { label: 'سند مقبوضات', order: 65, params: { kind: 'receipt' } }],
    multi: true,
    async render(root, ctx) {
      try { await draw(root, ctx); } catch (e) { console.error(e); root.innerHTML = '<div class="erp-empty"><h2>سندات</h2><p>حصل خطأ في تحميل الشاشة.</p></div>'; }
    }
  });

  async function draw(root, ctx) {
    const kind = (ctx.params && ctx.params.kind) === 'receipt' ? 'receipt' : 'expense';
    const isExp = kind === 'expense';
    ctx.setTitle(isExp ? 'سند مصروفات' : 'سند مقبوضات');

    /* التصنيفات من الإعدادات لو موجودة، وإلا الافتراضية */
    let cats = isExp ? DEF_EXP : DEF_REC;
    try {
      if (ERP.api.settings && ERP.api.settings.get) {
        const s = await ERP.api.settings.get(isExp ? 'expenseCategories' : 'receiptCategories');
        if (Array.isArray(s) && s.length) cats = s;
      }
    } catch (e) {}

    let boxes = [];
    try { boxes = ERP.api.accounts && ERP.api.accounts.boxes ? await ERP.api.accounts.boxes() : []; } catch (e) {}
    if (!boxes.length) boxes = [{ id: 'cash', name: 'الخزنة (كاش)' }];

    root.innerHTML = '<div class="m-expenses erp-page">' +
      '<h2 class="erp-h">' + (isExp ? 'سند مصروفات' : 'سند مقبوضات') + '</h2>' +
      '<div class="erp-card"><div class="erp-row">' +
      '<label>المبلغ<input id="v-amt" type="number" min="0" inputmode="decimal"></label>' +
      '<label>' + (isExp ? 'التصنيف' : 'البيان') + '<select id="v-cat">' + cats.map(c => '<option>' + U.esc(c) + '</option>').join('') + '</select></label>' +
      '<label>الخزنة<select id="v-box">' + boxes.map(b => '<option value="' + U.esc(b.id) + '">' + U.esc(b.name || b.id) + '</option>').join('') + '</select></label>' +
      '<label>التاريخ<input id="v-date" type="date" value="' + U.dayKey() + '"></label>' +
      '</div>' +
      '<label class="m-expenses-notes">ملاحظات<input id="v-notes"></label>' +
      '<div class="erp-row"><button class="erp-btn primary m-expenses-save" id="v-save">' + (isExp ? 'حفظ سند المصروفات' : 'حفظ سند المقبوضات') + '</button></div></div>' +
      '<div class="erp-card"><h3>آخر ' + (isExp ? 'المصروفات' : 'المقبوضات') + '</h3>' +
      '<table class="erp-table"><thead><tr><th>التاريخ</th><th>' + (isExp ? 'التصنيف' : 'البيان') + '</th><th>الخزنة</th><th>المبلغ</th><th>ملاحظات</th><th>بواسطة</th><th></th></tr></thead><tbody id="v-rows"></tbody></table></div>' +
      '</div>';
    const $ = s => root.querySelector(s);
    const boxLabel = id => { const b = boxes.find(x => x.id === id); return b ? (b.name || b.id) : id; };

    async function refresh() {
      const rows = (await ERP.data.list('vouchers', { orderBy: ['createdAt', 'desc'], max: 60, force: true })).filter(v => v.kind === kind);
      $('#v-rows').innerHTML = rows.length ? rows.map(v =>
        '<tr><td>' + U.esc(v.date || U.date(v.createdAt)) + '</td><td>' + U.esc(v.category) + '</td><td>' + U.esc(boxLabel(v.box)) + '</td>' +
        '<td class="' + (isExp ? 'm-expenses-neg' : 'm-expenses-pos') + '">' + U.money(v.amount) + '</td>' +
        '<td>' + U.esc(v.notes || '') + '</td><td>' + U.esc(v.by || '') + '</td>' +
        '<td><button class="erp-btn" data-del="' + U.esc(v.id) + '" data-amt="' + (Number(v.amount) || 0) + '" data-box="' + U.esc(v.box) + '" data-day="' + U.esc(v.date || U.dayKey(v.createdAt)) + '">حذف</button></td></tr>').join('')
        : '<tr><td colspan="7" class="erp-muted">لسه مفيش سندات.</td></tr>';
    }

    $('#v-save').onclick = async () => {
      const amt = Math.abs(Number($('#v-amt').value) || 0);
      if (!amt) return U.toast('اكتبي مبلغ صحيح');
      const date = $('#v-date').value || U.dayKey();
      const v = { kind, amount: amt, category: $('#v-cat').value, box: $('#v-box').value, date, notes: $('#v-notes').value.trim() };
      const vid = newId();
      const ops = [{ op: 'set', col: 'vouchers', id: vid, data: v }];
      if (ERP.api.accounts && ERP.api.accounts.cashOp) {
        ops.push.apply(ops, ERP.api.accounts.cashOp({ box: v.box, amount: isExp ? -amt : amt, type: kind, ref: (isExp ? 'مصروف: ' : 'مقبوض: ') + v.category }));
      }
      await ERP.data.batch(ops);
      if (isExp) await ERP.stats.add(date, { expensesTotal: amt });
      ERP.events.emit('expense:saved', { voucher: Object.assign({ id: vid }, v) });
      $('#v-amt').value = ''; $('#v-notes').value = '';
      U.toast(isExp ? 'سند المصروفات اتحفظ' : 'سند المقبوضات اتحفظ');
      refresh();
    };

    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-del]'); if (!b) return;
      if (!(await U.confirm('حذف السند؟ الرصيد هيرجع للخزنة والمبلغ هيتشال من الإحصائيات.', 'احذفي'))) return;
      const amt = Number(b.dataset.amt) || 0;
      const ops = [{ op: 'delete', col: 'vouchers', id: b.dataset.del }];
      if (ERP.api.accounts && ERP.api.accounts.cashOp) {
        ops.push.apply(ops, ERP.api.accounts.cashOp({ box: b.dataset.box, amount: isExp ? amt : -amt, type: 'adjust', ref: 'إلغاء سند ' + (isExp ? 'مصروفات' : 'مقبوضات') }));
      }
      await ERP.data.batch(ops);
      if (isExp) await ERP.stats.add(b.dataset.day || U.dayKey(), { expensesTotal: -amt });
      U.toast('اتحذف'); refresh();
    });

    await refresh();
  }
})();
