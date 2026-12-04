/* ============================================================
   RAZMERA ERP — core.js  (الأساس المشترك: مفيش وحدة تعدّل الملف ده)
   بيوفّر: ERP.register / ERP.open / ERP.can / ERP.data / ERP.stats / ERP.ui / ERP.events
   كل وحدة (module) في ملف لوحدها js/erp/modules/<id>.js وبتتسجّل بـ ERP.register.
   الوضع التجريبي (?demo): كل البيانات في الذاكرة، مفيش اتصال بـ Firestore.
   ============================================================ */
(function () {
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const ERP = (window.ERP = {
    demo: new URLSearchParams(location.search).has('demo'),
    ownerEmail: ((window.RAZMERA_ADMIN || {}).email || '').toLowerCase(),
    user: null,            // { email, name, role }
    modules: {},           // id -> module definition
    api: {},               // ERP.api[moduleId] = دوال تعرضها الوحدة للوحدات التانية
    _h: {}
  });

  /* ---------- الأحداث بين الوحدات ---------- */
  ERP.events = {
    on(name, fn) { (ERP._h[name] = ERP._h[name] || []).push(fn); },
    emit(name, data) { (ERP._h[name] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); }
  };
  /* أحداث متفق عليها: 'sale:saved' {sale}، 'purchase:saved'، 'stock:changed' {productId}،
     'customer:saved'، 'expense:saved'، 'return:saved'، 'tab:open' */

  /* ---------- الأدوار والصلاحيات ----------
     الصلاحية = اسم وحدة أو إجراء. المالك = كل حاجة. */
  const ROLES = {
    owner:      { label: 'المالك',  perms: ['*'] },
    cashier:    { label: 'كاشير',   perms: ['dashboard', 'sales', 'returns', 'customers', 'shifts', 'orders.view'] },
    warehouse:  { label: 'مخزن',    perms: ['dashboard', 'inventory', 'purchases', 'suppliers', 'orders', 'cost.view'] },
    accountant: { label: 'محاسب',   perms: ['dashboard', 'accounts', 'expenses', 'reports', 'purchases', 'suppliers', 'customers', 'cost.view', 'profit.view'] }
  };
  ERP.ROLES = ROLES;
  ERP.can = perm => {
    const r = ERP.user && ROLES[ERP.user.role];
    if (!r) return false;
    return r.perms.includes('*') || r.perms.includes(perm);
  };
  ERP.canSeeCost = () => ERP.can('cost.view');     // التكلفة: المالك والمحاسب والمخزن
  ERP.canSeeProfit = () => ERP.can('profit.view'); // الربح: المالك والمحاسب بس

  /* ---------- تسجيل الوحدات ---------- */
  /* ERP.register({
       id: 'sales', title: 'فاتورة مبيعات', perm: 'sales',
       rail: { label: 'مبيعات', icon: 'cart', order: 10 },      // أيقونة في الشريط الجانبي (اختياري)
       bar:  { label: 'فاتورة مبيعات', order: 10 },              // زرار في الشريط العلوي (اختياري)
       multi: true,                                              // يسمح بأكتر من تاب (الفواتير)
       render(root, ctx) {}                                      // ارسم جوه root. ctx: {params, setTitle, close, tab}
     }) */
  ERP.register = def => { ERP.modules[def.id] = def; return def; };

  /* ---------- أدوات الواجهة ---------- */
  const AR = new Intl.NumberFormat('ar-EG');
  ERP.ui = {
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    num: n => AR.format(Number(n) || 0),
    money: n => AR.format(Math.round((Number(n) || 0) * 100) / 100) + ' ج.م',
    date: (d, withTime) => {
      const x = d instanceof Date ? d : new Date(d && d.toDate ? d.toDate() : d);
      return x.toLocaleString('ar-EG', withTime ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' });
    },
    dayKey: d => { const x = d ? new Date(d) : new Date(); const p = n => String(n).padStart(2, '0'); return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()); },
    toast(msg, ms) { const e = document.getElementById('erp-toast'); if (!e) return; e.textContent = msg; e.hidden = false; clearTimeout(ERP.ui._t); ERP.ui._t = setTimeout(() => e.hidden = true, ms || 2400); },
    /* modal({title, body(HTML أو Element), actions:[{label, primary, onClick}]}) -> {close} */
    modal(o) {
      const wrap = document.createElement('div'); wrap.className = 'erp-modal';
      wrap.innerHTML = '<div class="erp-modal-card"><h3></h3><div class="erp-modal-body"></div><div class="erp-modal-actions"></div></div>';
      wrap.querySelector('h3').textContent = o.title || '';
      const body = wrap.querySelector('.erp-modal-body');
      if (o.body instanceof Element) body.appendChild(o.body); else body.innerHTML = o.body || '';
      const close = () => wrap.remove();
      (o.actions || [{ label: 'تمام', primary: true }]).forEach(a => {
        const b = document.createElement('button'); b.className = a.primary ? 'erp-btn primary' : 'erp-btn'; b.textContent = a.label;
        b.onclick = async () => { if (a.onClick) { const r = await a.onClick(body); if (r === false) return; } close(); };
        wrap.querySelector('.erp-modal-actions').appendChild(b);
      });
      wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
      document.body.appendChild(wrap);
      return { close, body };
    },
    confirm(msg, okLabel) { return new Promise(res => ERP.ui.modal({ title: 'تأكيد', body: '<p>' + ERP.ui.esc(msg) + '</p>', actions: [{ label: 'لأ', onClick: () => res(false) }, { label: okLabel || 'أيوة', primary: true, onClick: () => res(true) }] })); }
  };
  ERP.inc = n => ({ __inc: Number(n) });   // زيادة/نقص ذرّي في batch: ERP.inc(-2)

  /* ============================================================
     ERP.data — طبقة البيانات (قراءة قليلة وكتابة بس عند التغيير)
       list(col, {force, max, orderBy, where:[field,op,val]}) -> [{id,...}]   (مخبّأة 60 ثانية في الذاكرة)
       get(col, id)                    -> {id,...} | null
       save(col, id|null, data)        -> id        (بيضيف createdAt/updatedAt/by وبيمسح الكاش)
       remove(col, id)
       batch([{op:'set'|'update'|'delete', col, id, data}])  لحد 400 عملية ذرّيًا. القيم ممكن تكون ERP.inc(n)
       nextNo(name)                    -> رقم تسلسلي ذرّي من counters/{name}
     الوضع التجريبي: كل ده في الذاكرة.
     ============================================================ */
  const TTL = 60000;
  let FS = null, db = null, auth = null, AU = null;
  const mem = {};                       // الوضع التجريبي: col -> Map(id -> doc)
  const cache = {};                     // col|key -> {at, rows}
  ERP._cacheClear = col => Object.keys(cache).forEach(k => { if (k.startsWith(col + '|')) delete cache[k]; });
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const stamp = (data, isNew) => {
    const o = Object.assign({}, data);
    const by = ERP.user ? ERP.user.email : null;
    if (isNew && o.createdAt === undefined) { o.createdAt = Date.now(); o.by = by; }
    o.updatedAt = Date.now();
    return o;
  };
  const applyInc = (base, data) => {
    const out = Object.assign({}, base);
    for (const k in data) { const v = data[k]; out[k] = v && v.__inc !== undefined ? (Number(out[k]) || 0) + v.__inc : v; }
    return out;
  };
  const toFs = data => { const o = {}; for (const k in data) { const v = data[k]; o[k] = v && v.__inc !== undefined ? FS.increment(v.__inc) : v; } return o; };

  ERP.data = {
    async list(col, opt) {
      opt = opt || {};
      const key = col + '|' + JSON.stringify([opt.where || null, opt.orderBy || null, opt.max || null]);
      const hit = cache[key];
      if (hit && !opt.force && Date.now() - hit.at < TTL) return hit.rows;
      let rows;
      if (ERP.demo) {
        rows = [...(mem[col] || new Map()).values()].map(d => Object.assign({}, d));
        if (opt.where) { const [f, op, v] = opt.where; rows = rows.filter(r => op === '==' ? r[f] === v : op === '>=' ? r[f] >= v : op === '<=' ? r[f] <= v : op === '>' ? r[f] > v : op === '<' ? r[f] < v : true); }
        if (opt.orderBy) { const [f, dir] = [].concat(opt.orderBy); rows.sort((a, b) => (a[f] > b[f] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
        if (opt.max) rows = rows.slice(0, opt.max);
      } else {
        const parts = [FS.collection(db, col)];
        if (opt.where) parts.push(FS.where(opt.where[0], opt.where[1], opt.where[2]));
        if (opt.orderBy) { const [f, dir] = [].concat(opt.orderBy); parts.push(FS.orderBy(f, dir || 'asc')); }
        if (opt.max) parts.push(FS.limit(opt.max));
        const snap = await FS.getDocs(parts.length > 1 ? FS.query(...parts) : parts[0]);
        rows = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
      }
      cache[key] = { at: Date.now(), rows };
      return rows;
    },
    async get(col, id) {
      if (ERP.demo) { const d = (mem[col] || new Map()).get(id); return d ? Object.assign({}, d) : null; }
      const s = await FS.getDoc(FS.doc(db, col, id));
      return s.exists() ? Object.assign({ id: s.id }, s.data()) : null;
    },
    async save(col, id, data) {
      const isNew = !id; id = id || rid();
      if (ERP.demo) {
        mem[col] = mem[col] || new Map();
        mem[col].set(id, Object.assign({ id }, applyInc(mem[col].get(id) || {}, stamp(data, isNew))));
      } else {
        await FS.setDoc(FS.doc(db, col, id), toFs(stamp(data, isNew)), { merge: true });
      }
      ERP._cacheClear(col); return id;
    },
    async remove(col, id) {
      if (ERP.demo) (mem[col] || new Map()).delete(id); else await FS.deleteDoc(FS.doc(db, col, id));
      ERP._cacheClear(col);
    },
    async batch(ops) {
      if (ops.length > 400) throw new Error('batch أكبر من 400 عملية');
      const touched = new Set();
      if (ERP.demo) {
        for (const o of ops) {
          mem[o.col] = mem[o.col] || new Map(); touched.add(o.col);
          if (o.op === 'delete') mem[o.col].delete(o.id);
          else mem[o.col].set(o.id, Object.assign({ id: o.id }, applyInc(mem[o.col].get(o.id) || {}, o.op === 'set' ? stamp(o.data, !mem[o.col].has(o.id)) : o.data)));
        }
      } else {
        const b = FS.writeBatch(db);
        for (const o of ops) {
          const ref = FS.doc(db, o.col, o.id); touched.add(o.col);
          if (o.op === 'delete') b.delete(ref);
          else if (o.op === 'update') b.set(ref, toFs(Object.assign({}, o.data, { updatedAt: Date.now() })), { merge: true });
          else b.set(ref, toFs(stamp(o.data, true)), { merge: true });
        }
        await b.commit();
      }
      touched.forEach(c => ERP._cacheClear(c));
    },
    async nextNo(name) {
      if (ERP.demo) { const c = ((mem.counters = mem.counters || new Map()).get(name) || { n: 0 }); c.n++; mem.counters.set(name, c); return c.n; }
      const ref = FS.doc(db, 'counters', name);
      return FS.runTransaction(db, async tx => { const s = await tx.get(ref); const n = ((s.exists() && s.data().n) || 0) + 1; tx.set(ref, { n }, { merge: true }); return n; });
    },
    _mem: mem
  };

  /* ============================================================
     ERP.stats — ملخصات يومية (dailyStats/YYYY-MM-DD) عشان التقارير تقرا ≤٣١ مستند في الشهر
       add(dayKey, {field: number...})   زيادة ذرّية. الحقول المتفق عليها:
         salesCount, salesTotal, salesDiscount, pay_cash, pay_vodafone, pay_instapay, pay_other,
         returnsTotal, expensesTotal, purchasesTotal, ordersCount, ordersTotal
       addProduct(dayKey, productId, qty, revenue)  بيزوّد units_<id> و rev_<id> (للأكثر مبيعًا والربحية)
       range(fromKey, toKey) -> [{id:'2026-12-04', ...}]
     التكلفة والربح مش بتتخزّن هنا (الكاشير مبيشوفش التكلفة): الربح = الكميات × متوسط التكلفة وقت التقرير.
     ============================================================ */
  ERP.stats = {
    add(day, fields) {
      const d = {}; for (const k in fields) d[k] = ERP.inc(fields[k]);
      return ERP.data.save('dailyStats', day, d);
    },
    addProduct(day, pid, qty, rev) { return ERP.stats.add(day, { ['units_' + pid]: qty, ['rev_' + pid]: rev }); },
    async range(from, to) {
      if (ERP.demo) return (await ERP.data.list('dailyStats')).filter(r => r.id >= from && r.id <= to).sort((a, b) => a.id < b.id ? -1 : 1);
      const out = []; const a = new Date(from), z = new Date(to);
      const ids = []; for (let d = new Date(a); d <= z && ids.length < 400; d.setDate(d.getDate() + 1)) ids.push(ERP.ui.dayKey(d));
      for (const id of ids) { const r = await ERP.data.get('dailyStats', id); if (r) out.push(r); }
      return out;
    }
  };

  /* ---------- Firebase + الدخول ---------- */
  ERP._boot = async function () {
    if (ERP.demo) { ERP.user = { email: 'demo@razmera', name: 'تجربة', role: new URLSearchParams(location.search).get('role') || 'owner' }; ERP.seedDemo && ERP.seedDemo(); return ERP.user; }
    const appMod = await import(FB + 'firebase-app.js');
    FS = await import(FB + 'firebase-firestore.js');
    AU = await import(FB + 'firebase-auth.js');
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
    db = FS.getFirestore(app); auth = AU.getAuth(app);
    ERP._auth = { signIn: () => AU.signInWithPopup(auth, new AU.GoogleAuthProvider()), signOut: () => AU.signOut(auth) };
    return new Promise(resolve => AU.onAuthStateChanged(auth, async u => {
      if (!u || !u.email) return resolve(null);
      const email = u.email.toLowerCase();
      if (email === ERP.ownerEmail) { ERP.user = { email, name: u.displayName || 'المالك', role: 'owner' }; return resolve(ERP.user); }
      try {
        const s = await FS.getDoc(FS.doc(db, 'staff', email));
        const d = s.exists() ? s.data() : null;
        if (d && d.active !== false && ROLES[d.role]) { ERP.user = { email, name: d.name || u.displayName || email, role: d.role }; return resolve(ERP.user); }
      } catch (e) { /* مفيش صلاحية قراءة = مش موظف */ }
      ERP.deniedEmail = email; AU.signOut(auth); resolve(null);
    }));
  };
})();
