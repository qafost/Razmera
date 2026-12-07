/* ============================================================
   RAZMERA ERP — core.js  (الأساس المشترك: مفيش وحدة تعدّل الملف ده)
   بيوفّر: ERP.register / ERP.open / ERP.can / ERP.data / ERP.stats / ERP.ui / ERP.events
   كل وحدة (module) في ملف لوحدها js/erp/modules/<id>.js وبتتسجّل بـ ERP.register.
   الوضع التجريبي (?demo): كل البيانات في الذاكرة، مفيش اتصال بـ Firestore.
   ============================================================ */
(function () {
  const FB = window.RAZMERA_SDK_BASE || 'https://www.gstatic.com/firebasejs/10.12.2/';
  const IS_DESKTOP = !!window.__RAZMERA_DESKTOP__;
  /* تشخيص تطبيق سطح المكتب: لو التشغيل وقف أكتر من 6 ثواني بنعرض خطوات البوت على الشاشة */
  const DBG = [];
  const dbg = m => { DBG.push(((performance.now() / 1000) | 0) + 's ' + m); };
  if (IS_DESKTOP) {
    window.addEventListener('error', e => dbg('ERR ' + e.message));
    window.addEventListener('unhandledrejection', e => dbg('REJ ' + ((e.reason && e.reason.message) || e.reason)));
    window.__ERP_BOOTED = false;
    setTimeout(() => {
      if (window.__ERP_BOOTED) return;
      const d = document.createElement('pre');
      d.style.cssText = 'position:fixed;inset:auto 0 0 0;max-height:60vh;overflow:auto;background:#111;color:#7CFC9A;font:12px monospace;z-index:99999;margin:0;padding:10px;direction:ltr;white-space:pre-wrap';
      d.textContent = 'BOOT STALLED (desktop)\n' + DBG.join('\n');
      document.body.appendChild(d);
    }, 6000);
  }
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
  /* ---------- سحب الصفوف لإعادة الترتيب (ماوس ولمس) ----------
     ERP.ui.dragSort(tbody, { attr: 'data-row', onMove(from, to) })
     بيسحب من أي حتة في الصف ما عدا الخانات والأزرار، وبيسيب خط مكان الهبوط. */
  ERP.ui.dragSort = function (tbody, opts) {
    if (!tbody) return;
    const attr = (opts && opts.attr) || 'data-row';
    const rows = () => Array.from(tbody.querySelectorAll('[' + attr + ']'));
    let from = -1, to = -1, y0 = 0, moved = false, src = null;
    const clear = () => { rows().forEach(r => r.classList.remove('drag-src', 'drag-over')); };
    rows().forEach(tr => {
      tr.addEventListener('pointerdown', e => {
        if (e.button != null && e.button !== 0) return;
        if (e.target.closest('input,button,select,textarea,a,[data-ra]')) return;
        from = Number(tr.getAttribute(attr)); y0 = e.clientY; moved = false; src = tr;
        try { tr.setPointerCapture(e.pointerId); } catch (err) { /* */ }
      });
      tr.addEventListener('pointermove', e => {
        if (from < 0 || !src) return;
        if (!moved) {
          if (Math.abs(e.clientY - y0) < 6) return;
          moved = true; src.classList.add('drag-src'); document.body.classList.add('drag-on');
        }
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const over = el && el.closest && el.closest('[' + attr + ']');
        clear(); src.classList.add('drag-src');
        if (over && over !== src) { over.classList.add('drag-over'); to = Number(over.getAttribute(attr)); }
        else to = -1;
      });
      const end = () => {
        const f = from, t = to;
        from = -1; to = -1;
        document.body.classList.remove('drag-on');
        if (src) src.classList.remove('drag-src');
        clear(); src = null;
        if (moved && f >= 0 && t >= 0 && f !== t && opts && opts.onMove) opts.onMove(f, t);
        moved = false;
      };
      tr.addEventListener('pointerup', end);
      tr.addEventListener('pointercancel', end);
    });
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
  /* ============================================================
     تقليل القراءات (الحصة المجانية ٥٠ ألف قراءة في اليوم)
     ١) كاش Firestore دائم: initializeFirestore + persistentLocalCache،
        فالمستندات بتتخزن في المتصفح وقراءتها من الكاش = صفر قراءة.
     ٢) كاش المتصفح مع وقت صلاحية لكل مجموعة (localStorage): إعادة فتح الشاشة
        بقت من الكاش، والنسخة القديمة بتتعرض فورًا وبتتحدّث في الخلفية.
     ٣) مزامنة بالفرق: المجموعات اللي كل كتابتها بتعدي على ERP.data بنجيب
        منها بس اللي updatedAt بتاعه أحدث من آخر مرة (مش المجموعة كلها).
     ?nocache في اللينك بيطفي كل ده (للمقارنة والقياس بس).
     ============================================================ */
  const NOCACHE = new URLSearchParams(location.search).has('nocache');
  const CACHE_TTL = {                 // مدة الصلاحية بالميلي ثانية
    cashboxes: 30000, stockMoves: 30000, dailyStats: 30000,
    orders: 120000, shifts: 120000, sales: 120000, salesReturns: 120000, vouchers: 120000, cashTx: 120000,
    purchases: 180000, purchaseOrders: 180000, users: 120000,
    customers: 300000, products: 300000, costs: 300000, coupons: 300000, offers: 300000,
    suppliers: 600000, categories: 600000, staff: 600000, salaries: 600000, monthCloses: 600000,
    settings: 600000, erpSettings: 600000, counters: 0
  };
  const TTL_DEFAULT = 120000;
  /* المجموعات اللي مفيش حد بيكتب فيها غير ERP.data أو الأدمن (والأدمن بيحط updatedAt).
     دي بس اللي بتتزامن بالفرق؛ أي مجموعة بيحط فيها كود تاني (زي orders من المتجر)
     بتفضل قراءة عادية عشان ما نضيّعش مستندات جديدة. */
  const MIRROR = new Set(['products', 'categories', 'customers', 'suppliers', 'staff', 'coupons', 'offers',
    'costs', 'cashboxes', 'salaries', 'monthCloses', 'purchases', 'purchaseOrders', 'sales',
    'salesReturns', 'vouchers', 'stockMoves', 'shifts', 'dailyStats']);
  const FULL_SYNC_MS = 6 * 3600 * 1000;   // كل ٦ ساعات قراءة كاملة (بتمسك أي حذف من جهاز تاني)
  const PAGE_MAX = 500;

  /* ---------- عدّاد القراءات (للقياس: مستند = قراءة) ---------- */
  const meter = { reads: 0, cached: 0, queries: 0, byCol: {} };
  const countReads = (n, col) => { if (!n) return; meter.reads += n; meter.byCol[col] = (meter.byCol[col] || 0) + n; };
  ERP.meter = {
    reset() { meter.reads = 0; meter.cached = 0; meter.queries = 0; Object.keys(meter.byCol).forEach(k => delete meter.byCol[k]); },
    summary() { return { reads: meter.reads, cached: meter.cached, queries: meter.queries, byCol: Object.assign({}, meter.byCol) }; }
  };

  let FS = null, db = null, auth = null, AU = null;
  const mem = {};                       // الوضع التجريبي: col -> Map(id -> doc)
  const cache = {};                     // col|key -> {at, rows}
  const gets = {};                      // col/id -> {at, row}
  const MK = key => 'rz.meta.' + key;
  const COLKEY = col => 'rz.col.' + col;
  const LS = {
    get(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* المتصفح رافض */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* */ } },
    keys(prefix) { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(prefix) === 0) out.push(k); } } catch (e) { /* */ } return out; }
  };
  ERP._cacheClear = col => {
    Object.keys(cache).forEach(k => { if (k.startsWith(col + '|')) delete cache[k]; });
    Object.keys(gets).forEach(k => { if (k.startsWith(col + '/')) delete gets[k]; });
    LS.keys('rz.meta.' + col + '|').forEach(k => { const v = LS.get(k) || {}; v.at = 1; LS.set(k, v); });  // نسخة قديمة تتعرض وتتحدث في الخلفية
    LS.del(COLKEY(col));
  };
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

  const rowsOf = s => s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  const queryOf = (col, opt) => {
    const parts = [FS.collection(db, col)];
    if (opt.where) parts.push(FS.where(opt.where[0], opt.where[1], opt.where[2]));
    if (opt.orderBy) { const [f, dir] = [].concat(opt.orderBy); parts.push(FS.orderBy(f, dir || 'asc')); }
    if (opt.max) parts.push(FS.limit(opt.max));
    return parts.length > 1 ? FS.query(...parts) : parts[0];
  };
  const applyLocal = (rows, opt) => {
    let out = rows;
    if (opt.where) {
      const [f, op, v] = opt.where;
      out = out.filter(r => op === '==' ? r[f] === v : op === '>=' ? r[f] >= v : op === '<=' ? r[f] <= v : op === '>' ? r[f] > v : op === '<' ? r[f] < v : true);
    }
    if (opt.orderBy) { const [f, dir] = [].concat(opt.orderBy); out = out.slice().sort((a, b) => (a[f] > b[f] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
    if (opt.max) out = out.slice(0, opt.max);
    return out;
  };
  const cacheDocs = async q => { try { const s = await FS.getDocsFromCache(q); return s; } catch (e) { return null; } };
  const cacheDoc = async ref => { try { const s = await FS.getDocFromCache(ref); return s; } catch (e) { return null; } };

  /* نفس الطلب لو اتطلب مرتين في نفس اللحظة (شاشة بتحمّل + تاب:open) = قراءة واحدة */
  const inflight = {};

  /* لو المستخدم اللي داخل اتغير (مالك ← كاشير مثلًا) نمسح الكاش المحلي
     عشان محدش يشوف مستندات محفوظة من حساب تاني (الكاش مش بيعدي على الرولز). */
  async function identityCheck(who) {
    const prev = LS.get('rz.who');
    if (prev && prev !== who) {
      LS.keys('rz.meta.').forEach(k => LS.del(k));
      LS.keys('rz.col.').forEach(k => LS.del(k));
      LS.keys('rz.adm.').forEach(k => LS.del(k));
      try { await FS.clearIndexedDbPersistence(); } catch (e) { /* تاب تاني مفتوح */ }
    }
    LS.set('rz.who', who);
  }

  function makeDb(app) {
    if (NOCACHE) return FS.getFirestore(app);
    try {
      return FS.initializeFirestore(app, {
        localCache: FS.persistentLocalCache({ tabManager: IS_DESKTOP ? FS.persistentSingleTabManager({}) : FS.persistentMultipleTabManager(), cacheSizeBytes: 40 * 1024 * 1024 })
      });
    } catch (e) { console.warn('كاش دائم مش متاح، كاش الذاكرة', e && e.message); return FS.getFirestore(app); }
  }

  /* قراءة من السيرفر (أو مزامنة بالفرق للمجموعات المِرور) */
  async function refresh(col, opt, key, q) {
    meter.queries++;
    if (!NOCACHE && MIRROR.has(col) && !opt.where && !opt.max) return mirrorSync(col, key, opt);
    const s = await FS.getDocs(q);
    countReads(s.size, col);
    const rows = rowsOf(s);
    const at = Date.now();
    LS.set(MK(key), { at, empty: !rows.length });
    LS.set(COLKEY(col), { at });
    cache[key] = { at, rows };
    return rows.slice();
  }

  async function mirrorSync(col, key, opt) {
    const m = LS.get(MK(key)) || {};
    const now = Date.now();
    let wm = Number(m.watermark) || 0;
    const full = !m.fullAt || now - m.fullAt > FULL_SYNC_MS;
    if (full) {
      const s = await FS.getDocs(FS.collection(db, col));
      countReads(s.size, col);
      s.docs.forEach(d => { const u = Number((d.data() || {}).updatedAt) || 0; if (u > wm) wm = u; });
      m.fullAt = now;
    } else {
      for (let i = 0; i < 20; i++) {
        const s = await FS.getDocs(FS.query(FS.collection(db, col), FS.where('updatedAt', '>', wm), FS.orderBy('updatedAt'), FS.limit(PAGE_MAX)));
        countReads(s.size, col);
        s.docs.forEach(d => { const u = Number((d.data() || {}).updatedAt) || 0; if (u > wm) wm = u; });
        if (s.size < PAGE_MAX) break;
      }
    }
    m.watermark = wm; m.at = now;
    LS.set(MK(key), m); LS.set(COLKEY(col), { at: now });
    let rows = [];
    const c = await cacheDocs(FS.collection(db, col));
    if (c) rows = rowsOf(c);
    /* لو كاش المتصفح ناقص (اتمسح أو اتحذف منه حاجة) نقرا المجموعة كاملة مرة واحدة */
    if (!rows.length || (m.fullCount && rows.length < m.fullCount * 0.9)) {
      const s = await FS.getDocs(FS.collection(db, col));
      countReads(s.size, col);
      rows = rowsOf(s); m.fullAt = Date.now(); m.fullCount = rows.length; LS.set(MK(key), m);
    } else if (full) { m.fullCount = rows.length; LS.set(MK(key), m); }
    const out = applyLocal(rows, opt);
    cache[key] = { at: now, rows: out };
    return out.slice();
  }

  async function listInner(col, opt, key) {
      const ttl = opt.ttl != null ? opt.ttl : (CACHE_TTL[col] != null ? CACHE_TTL[col] : TTL_DEFAULT);
      const now = Date.now();
      const hit = cache[key];
      if (hit && !opt.force && now - hit.at < ttl) return hit.rows.slice();
      let rows;
      if (ERP.demo) {
        rows = [...(mem[col] || new Map()).values()].map(d => Object.assign({}, d));
        rows = applyLocal(rows, opt);
        cache[key] = { at: now, rows };
        return rows.slice();
      }
      const q = queryOf(col, opt);
      if (!NOCACHE && !opt.force) {
        const m = LS.get(MK(key)) || {};
        if (m.at && now - m.at < ttl) {
          const s = await cacheDocs(q);
          if (s && (s.size || m.empty)) { meter.cached++; const r = rowsOf(s); cache[key] = { at: m.at, rows: r }; return r.slice(); }
        }
        if (m.at) {   // نسخة قديمة: تتعرض فورًا والتحديث في الخلفية (المستخدم مش مستني)
          const s = await cacheDocs(q);
          if (s && (s.size || m.empty)) {
            meter.cached++; const r = rowsOf(s); cache[key] = { at: m.at, rows: r };
            refresh(col, opt, key, q).catch(() => {});
            return r.slice();
          }
        }
      }
      return refresh(col, opt, key, q);
  }

  ERP.data = {
    list(col, opt) {
      opt = opt || {};
      const key = col + '|' + JSON.stringify([opt.where || null, opt.orderBy || null, opt.max || null]);
      if (!NOCACHE && inflight[key]) return inflight[key];
      const p = listInner(col, opt, key);
      inflight[key] = p;
      const done = () => { if (inflight[key] === p) delete inflight[key]; };
      p.then(done, done);
      return p;
    },
    /* قراءة طازة من السيرفر بدون كاش (للقرارات اللي فيها فلوس). بترمي لو القراءة فشلت. */
    async getFresh(col, id) {
      if (ERP.demo) { const d = (mem[col] || new Map()).get(id); return d ? Object.assign({}, d) : null; }
      const sn = await FS.getDoc(FS.doc(db, col, id));
      return sn.exists() ? Object.assign({ id: sn.id }, sn.data()) : null;
    },
    async get(col, id) {
      if (ERP.demo) { const d = (mem[col] || new Map()).get(id); return d ? Object.assign({}, d) : null; }
      const ttl = CACHE_TTL[col] != null ? CACHE_TTL[col] : TTL_DEFAULT;
      const gk = col + '/' + id;
      const h = gets[gk];
      if (h && Date.now() - h.at < ttl) return h.row;
      if (!NOCACHE) {
        const cm = LS.get(COLKEY(col)) || {};
        if (cm.at && Date.now() - cm.at < ttl) {
          const c = await cacheDoc(FS.doc(db, col, id));
          if (c && c.exists()) { meter.cached++; const row = Object.assign({ id: c.id }, c.data()); gets[gk] = { at: Date.now(), row }; return row; }
        }
      }
      const s = await FS.getDoc(FS.doc(db, col, id));
      countReads(1, col);
      const row = s.exists() ? Object.assign({ id: s.id }, s.data()) : null;
      LS.set(COLKEY(col), { at: Date.now() });
      if (row) gets[gk] = { at: Date.now(), row };
      return row;
    },
    async save(col, id, data) {
      const isNew = !id; id = id || rid();
      if (ERP.demo) {
        mem[col] = mem[col] || new Map();
        mem[col].set(id, Object.assign({ id }, applyInc(mem[col].get(id) || {}, stamp(data, isNew))));
      } else {
        await FS.setDoc(FS.doc(db, col, id), toFs(stamp(data, isNew)), { merge: true });
      }
      ERP._cacheClear(col); if (PUB_COLS.has(col)) ERP.catalog.schedule(); return id;
    },
    async remove(col, id) {
      if (ERP.demo) (mem[col] || new Map()).delete(id); else await FS.deleteDoc(FS.doc(db, col, id));
      ERP._cacheClear(col); if (PUB_COLS.has(col)) ERP.catalog.schedule();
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
      if ([...touched].some(c => PUB_COLS.has(c))) ERP.catalog.schedule();
    },
    async nextNo(name) {
      if (ERP.demo) { const c = ((mem.counters = mem.counters || new Map()).get(name) || { n: 0 }); c.n++; mem.counters.set(name, c); return c.n; }
      const ref = FS.doc(db, 'counters', name);
      return FS.runTransaction(db, async tx => { const s = await tx.get(ref); const n = ((s.exists() && s.data().n) || 0) + 1; tx.set(ref, { n }, { merge: true }); return n; });
    },
    /* رقم تسلسلي + كل الكتابات في معاملة واحدة (٢ رحلة للسيرفر بدل ٣): build(n) بترجّع مصفوفة ops ولازم تكون نقية */
    async batchWithNo(name, build) {
      if (ERP.demo) { const n = await ERP.data.nextNo(name); await ERP.data.batch(build(n)); return n; }
      const ref = FS.doc(db, 'counters', name), touched = new Set(['counters']);
      const n = await FS.runTransaction(db, async tx => {
        const s = await tx.get(ref); const n = ((s.exists() && s.data().n) || 0) + 1;
        const ops = build(n); if (ops.length > 400) throw new Error('batch أكبر من 400 عملية');
        tx.set(ref, { n }, { merge: true });
        for (const o of ops) {
          const r = FS.doc(db, o.col, o.id); touched.add(o.col);
          if (o.op === 'delete') tx.delete(r);
          else if (o.op === 'update') tx.set(r, toFs(Object.assign({}, o.data, { updatedAt: Date.now() })), { merge: true });
          else tx.set(r, toFs(stamp(o.data, true)), { merge: true });
        }
        return n;
      });
      touched.forEach(c => ERP._cacheClear(c));
      return n;
    },
    _mem: mem,
    _makeDb: makeDb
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

  /* ---------- الدخول على سطح المكتب: المتصفح العادي بيرجّع التوكن على 127.0.0.1 ---------- */
  async function desktopSignIn() {
    const T = window.__TAURI__;
    if (!T) throw new Error('مفيش جسر مع النظام');
    await T.core.invoke('start_login');
    const tok = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('انتهت مهلة الدخول — جرّب تاني')), 300000);
      T.event.listen('login-token', ev => {
        clearTimeout(timer);
        const p = (ev && ev.payload) || {};
        if (p.id_token) resolve(p);
        else reject(new Error(p.error || 'الدخول اتلغى'));
      });
    });
    const cred = AU.GoogleAuthProvider.credential(tok.id_token, tok.access_token || null);
    await AU.signInWithCredential(auth, cred);
  }


  /* ---------- نشر باقة المتجر بعد أي تعديل في المنتجات/الأقسام ----------
     المتجر بيقرا باقة مجمّعة (settings/catalog_N). بعد أي كتابة على products/categories
     بننشرها لوحدنا (debounce)، لكن من جلسة المالك بس لأن الكتابة على settings للمالك. */
  const PUB_COLS = new Set(['products', 'categories', 'offers']);
  let pubTimer = null, pubLast = 0, pubBusy = false;
  const canPublish = () => !ERP.demo && ERP.user && ERP.user.role === 'owner' && window.RZ_CATALOG && db && FS;
  ERP.catalog = {
    onSchedule: null,
    schedule() {
      if (ERP.catalog.onSchedule) ERP.catalog.onSchedule();
      if (!canPublish()) return;
      clearTimeout(pubTimer);
      pubTimer = setTimeout(() => ERP.catalog.publishNow(), Math.max(15000, 60000 - (Date.now() - pubLast)));
    },
    async publishNow(confirmed) {
      if (!canPublish() || pubBusy) return false;
      pubBusy = true;
      try {
        const res = await window.RZ_CATALOG.publish(db, FS, { confirmed: !!confirmed });
        if (res && res.needConfirm) {
          /* مش بننشر لوحدنا لو النشر هيفضّي المتجر أو هيخلي منتجات كتير تظهر ناقصة */
          pubBusy = false;
          const ok = await ERP.ui.confirm(res.message, 'قبل نشر المتجر');
          if (ok) return ERP.catalog.publishNow(true);
          ERP.ui.toast('النشر اتوقف — المتجر زي ما هو');
          return false;
        }
        pubLast = Date.now(); return true;
      }
      catch (e) { dbg('catalog publish failed: ' + (e && e.message)); return false; }
      finally { pubBusy = false; }
    },
    /* عند فتح المالك للـ ERP: لو في منتج اتعدل بعد آخر نشر (مثلًا من كاشير) ننشر */
    async syncIfStale() {
      if (!canPublish()) return;
      try {
        const cv = await FS.getDoc(FS.doc(db, 'settings', 'catalog_v'));
        const v = cv.exists() ? Number(cv.data().v) || 0 : 0;
        const rows = await ERP.data.list('products');
        const last = rows.reduce((m, r) => Math.max(m, Number(r.updatedAt) || 0), 0);
        if (last > v) await ERP.catalog.publishNow();
      } catch (e) { /* نحاول بعدين */ }
    }
  };

  /* ---------- كليك يمين: قايمة سياق ----------
     ERP.ui.contextMenu(x, y, [{label, onClick, danger, sep}]) */
  let ctxEl = null;
  function closeCtx() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
  ERP.ui.contextMenu = function (x, y, items) {
    closeCtx();
    if (!items || !items.length) return;
    const el = document.createElement('div');
    el.className = 'rz-ctx';
    el.innerHTML = items.map((it, i) => it.sep
      ? '<i class="rz-ctx-sep"></i>'
      : '<button class="rz-ctx-item' + (it.danger ? ' danger' : '') + '" data-i="' + i + '">' + (it.icon || '') + '<span>' + ERP.ui.esc(it.label) + '</span>' + (it.kbd ? '<kbd>' + ERP.ui.esc(it.kbd) + '</kbd>' : '') + '</button>').join('');
    document.body.appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(6, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
    el.style.top = Math.max(6, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const it = items[Number(b.dataset.i)]; closeCtx(); try { it.onClick && it.onClick(); } catch (e) { console.error(e); } });
    ctxEl = el;
    setTimeout(() => {
      document.addEventListener('pointerdown', function off(ev) { if (ctxEl && !ctxEl.contains(ev.target)) { closeCtx(); document.removeEventListener('pointerdown', off); } });
    }, 0);
    return el;
  };
  ERP.ui.closeContextMenu = closeCtx;

  /* ---------- الدخول باسم المستخدم وكلمة المرور ----------
     الحساب هو نفسه حساب المالك (نفس الإيميل)، فاسم المستخدم مجرد اسم مختصر:
     بنقرا settings/login (فيه username + email) وبندخل بالإيميل ده وكلمة المرور.
     كلمة المرور بتتضاف لنفس الحساب (link) فجوجل بيفضل شغال زي ما هو. */
  async function loginMap() {
    const d = await FS.getDoc(FS.doc(db, 'settings', 'login')); countReads(1, 'settings');
    return d.exists() ? d.data() : null;
  }
  async function loginMapSafe() { try { return await loginMap(); } catch (e) { dbg('loginMap: ' + ((e && e.code) || e)); return null; } }
  /* كل خطأ Firebase بيتحول لعربي — ممنوع أي نص إنجليزي خام يوصل للمستخدم */
  const AUTH_ERR = {
    'auth/argument-error': 'بيانات الدخول مش مكتملة — اتأكد من اسم المستخدم وكلمة المرور.',
    'auth/invalid-email': 'اسم المستخدم أو الإيميل مش مظبوط.',
    'auth/missing-password': 'اكتب كلمة المرور.',
    'auth/missing-email': 'اكتب اسم المستخدم.',
    'auth/wrong-password': 'كلمة المرور مش صح.',
    'auth/invalid-credential': 'اسم المستخدم أو كلمة المرور مش صح.',
    'auth/invalid-login-credentials': 'اسم المستخدم أو كلمة المرور مش صح.',
    'auth/user-not-found': 'مفيش حساب بالاسم ده.',
    'auth/user-disabled': 'الحساب ده متوقف — كلم المالك.',
    'auth/too-many-requests': 'محاولات كتير — استنى شوية وجرّب تاني.',
    'auth/network-request-failed': 'النت قطع — جرّب تاني.',
    'auth/timeout': 'النت بطيء — جرّب تاني.',
    'auth/operation-not-allowed': 'الدخول بكلمة المرور لسه مقفول في إعدادات Firebase (Email/Password).',
    'auth/admin-restricted-operation': 'الدخول بكلمة المرور لسه مقفول في إعدادات Firebase (Email/Password).',
    'auth/configuration-not-found': 'إعدادات الدخول في Firebase ناقصة.',
    'auth/api-key-not-valid': 'إعدادات Firebase فيها مفتاح غلط.',
    'auth/invalid-api-key': 'إعدادات Firebase فيها مفتاح غلط.',
    'auth/unauthorized-domain': 'الدومين ده مش مسجّل في إعدادات الدخول — لازم يتضاف من لوحة Firebase.',
    'auth/popup-closed-by-user': 'قفلت نافذة جوجل قبل ما تخلص — جرّب تاني.',
    'auth/cancelled-popup-request': 'الدخول اتلغى — جرّب تاني.',
    'auth/popup-blocked': 'المتصفح منع نافذة جوجل — اسمح بالنوافذ المنبثقة وجرّب تاني.',
    'auth/account-exists-with-different-credential': 'الإيميل ده مسجل بطريقة تانية — ادخل بجوجل.',
    'auth/requires-recent-login': 'محتاج تدخل تاني قبل التغيير ده.',
    'auth/weak-password': 'كلمة المرور قصيرة — ٦ حروف على الأقل.',
    'auth/email-already-in-use': 'الحساب ده فيه كلمة مرور بالفعل.',
    'auth/provider-already-linked': 'الحساب ده مربوط بالفعل.',
    'auth/internal-error': 'حصلت مشكلة مؤقتة — جرّب تاني.',
    'auth/web-storage-unsupported': 'المتصفح مانع التخزين — اسمح بالكوكيز وجرّب تاني.'
  };
  function authErrorText(e) {
    const c = String((e && e.code) || '');
    if (AUTH_ERR[c]) return AUTH_ERR[c];
    const m = String((e && e.message) || '');
    /* رسايلنا العربي بنسيبها زي ما هي، وأي حاجة تانية بتتحول لرسالة عامة */
    if (!c && /[\u0600-\u06FF]/.test(m)) return m;
    dbg('auth error raw: ' + c + ' / ' + m);
    return 'الدخول مش ماشي دلوقتي — جرّب تاني.';
  }
  /* دخول بالإيميل مباشرة — نفس الحساب، من غير ما نقرا settings/login */
  async function signInWithEmail(email, pw) {
    try { await AU.setPersistence(auth, AU.browserLocalPersistence); } catch (e) { dbg('setPersistence: ' + e.message); }
    try { await AU.signInWithEmailAndPassword(auth, email, pw); }
    catch (e) { throw new Error(authErrorText(e)); }
    return true;
  }
  /* لينك تعيين/تغيير كلمة المرور على إيميل المالك — من غير جوجل */
  async function sendOwnerReset() {
    const email = String(ERP.ownerEmail || '').trim();
    if (!email || email.indexOf('@') < 1) throw new Error('مفيش إيميل مالك مظبوط في إعدادات الموقع.');
    try { await AU.sendPasswordResetEmail(auth, email); }
    catch (e) { throw new Error(authErrorText(e)); }
    return email;
  }
  async function signInWithUsername(username, password) {
    const u = String(username || '').trim().toLowerCase();
    const pw = String(password || '');
    /* فحص محلي قبل أي نداء لفايربيز */
    if (!u && !pw) throw new Error('اكتب اسم المستخدم وكلمة المرور.');
    if (!u) throw new Error('اكتب اسم المستخدم.');
    if (!pw) throw new Error('اكتب كلمة المرور.');
    /* إيميل صريح = دخول مباشر (أول مرة، أو قبل ما اسم المستخدم يتظبط) */
    if (u.indexOf('@') > 0) return await signInWithEmail(u, pw);
    /* حساب اللوحة المحلي: الاسم + @razmera.local — بيشتغل من غير
       ما نقرا settings/login خالص (يعني بعد ما القواعد تتشدد،
       الدخول بيفضل شغال). */
    const localEmail = u + '@razmera.local';
    let map = null;
    try { map = await loginMap(); }
    catch (e) {
      /* settings/login بقى مقفول على الأدمن — قبل الدخول مفيش قراءة للخريطة.
         الإيميل الرسمي للمالك موجود في firebase-config.js، فبنجرب بيه الأول،
         وبعدها حساب اللوحة المحلي username@razmera.local. */
      dbg('loginMap failed: ' + ((e && e.code) || e));
      const tries = [];
      const owner = String(ERP.ownerEmail || '').trim();
      if (owner.indexOf('@') > 0) tries.push(owner);
      if (tries.indexOf(localEmail) < 0) tries.push(localEmail);
      let last = null;
      for (let i = 0; i < tries.length; i++) {
        try { return await signInWithEmail(tries[i], pw); }
        catch (err) { last = err; }
      }
      throw last || new Error('مش قادر أقرا إعدادات الدخول — اكتب إيميلك كامل في خانة الاسم وجرّب تاني.');
    }
    if (!map || !map.username) {
      try { return await signInWithEmail(localEmail, pw); }
      catch (e3) { throw new Error('لسه مفيش اسم مستخدم متظبط. اكتب إيميلك في خانة الاسم + كلمة المرور، أو اضغط «نسيت كلمة المرور» تحت.'); }
    }
    if (u !== String(map.username).trim().toLowerCase()) throw new Error('اسم المستخدم أو كلمة المرور مش صح.');
    const email = String(map.email || ERP.ownerEmail || '').trim();
    if (!email || email.indexOf('@') < 1) throw new Error('الإعداد ناقص: مفيش إيميل مربوط باسم المستخدم. ادخل بجوجل مرة واحدة، واحفظ الاسم تاني من «الدخول والأمان».');
    try { await AU.setPersistence(auth, AU.browserLocalPersistence); } catch (e) { dbg('setPersistence: ' + e.message); }
    try { await AU.signInWithEmailAndPassword(auth, email, pw); }
    catch (e) {
      const c = String((e && e.code) || '');
      /* كلمة مرور غلط أو الحساب مالوش كلمة مرور خالص — بنفرّق بينهم لو الإصدار بيدعم */
      if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/invalid-login-credentials') {
        if (typeof AU.fetchSignInMethodsForEmail === 'function') {
          try {
            const methods = await AU.fetchSignInMethodsForEmail(auth, email);
            if (Array.isArray(methods) && methods.length && methods.indexOf('password') < 0) {
              throw new Error('مفيش كلمة مرور متظبطة للحساب ده. ادخل بجوجل مرة واحدة، وظبطها من «الدخول والأمان».');
            }
          } catch (e2) { if (e2 && e2.message && /[\u0600-\u06FF]/.test(e2.message)) throw e2; }
        }
      }
      throw new Error(authErrorText(e));
    }
  }
  /* أول مرة: بنضيف كلمة مرور للحساب الحالي (link). بعد كده: بنغيّرها.
     لو فايربيز طلب دخول حديث، بنعيد التحقق بكلمة المرور الحالية ونحاول تاني. */
  async function setOwnPassword(currentPw, nextPw) {
    const user = auth && auth.currentUser;
    if (!user || !user.email) throw new Error('مفيش حساب مسجّل دخول.');
    if (String(nextPw || '').length < 6) throw new Error('كلمة المرور قصيرة — ٦ حروف على الأقل.');
    const linked = (user.providerData || []).some(p => p.providerId === 'password');
    if (!linked) {
      try { await AU.linkWithCredential(user, AU.EmailAuthProvider.credential(user.email, nextPw)); }
      catch (e) {
        if (e && e.code === 'auth/provider-already-linked') return true;
        throw new Error(authErrorText(e));
      }
      return true;
    }
    try { await AU.updatePassword(user, nextPw); return true; }
    catch (e) {
      if (!e || e.code !== 'auth/requires-recent-login') throw new Error(authErrorText(e));
      if (!currentPw) throw new Error('اكتب كلمة المرور الحالية عشان نأكد إنك إنت.');
      await AU.reauthenticateWithCredential(user, AU.EmailAuthProvider.credential(user.email, currentPw));
      await AU.updatePassword(user, nextPw);
      return true;
    }
  }

  /* ---------- الدخول بجوجل ----------
     نفس اللي في المتجر: بنفتح اختيار الحساب (prompt=select_account)،
     ولو المتصفح منع النافذة بنكمّل بالتحويل الكامل (redirect) بدل ما نفشل. */
  /* ---------- الدخول بجوجل ----------
     الموبايل: تحويل كامل (redirect) من أول ضغطة — popup مش مدعوم على Chrome أندرويد.
     الديسكتوب: popup باختيار الحساب، ولو اتمنع بنكمّل تحويل. */
  function prefersRedirect() {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    try { return window.matchMedia('(max-width: 820px)').matches; } catch (e) { return false; }
  }
  async function googleSignIn() {
    const S = (window.__RZ_GOOGLE_STEPS = window.__RZ_GOOGLE_STEPS || []);
    const provider = new AU.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const goRedirect = async () => {
      S.push('redirect-start');
      try { sessionStorage.setItem('rz.redirecting', '1'); } catch (e) { /* */ }
      try { await AU.signInWithRedirect(auth, provider); }
      catch (e2) {
        S.push('redirect-fail:' + ((e2 && e2.code) || '') + '|' + ((e2 && e2.message) || e2));
        throw new Error('الدخول بجوجل مش راضي يفتح في المتصفح ده — جرّب تحديث الصفحة، أو افتح اللينك في تاب جديد، أو استخدم الإيميل وكلمة المرور.');
      }
      S.push('redirect-ok');
      return new Promise(() => {});   /* الصفحة بتتنقل لجوجل وترجع */
    };
    if (prefersRedirect()) return goRedirect();
    S.push('popup-start');
    try { const r = await AU.signInWithPopup(auth, provider); S.push('popup-ok'); return r; }
    catch (e) {
      const c = String((e && e.code) || '');
      S.push('popup-fail:' + c);
      dbg('google popup failed: ' + c);
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') throw e;
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment'
          || c === 'auth/web-storage-unsupported' || c === 'auth/argument-error') return goRedirect();
      S.push('no-fallback');
      throw e;
    }
  }

  /* ---------- Firebase + الدخول ---------- */
  ERP._boot = async function () {
    if (ERP.demo) { ERP.user = { email: 'demo@razmera', name: 'تجربة', role: new URLSearchParams(location.search).get('role') || 'owner' }; ERP.seedDemo && ERP.seedDemo(); return ERP.user; }
    dbg('boot start, SDK base ' + FB + ', origin ' + location.origin);
    const appMod = await import(FB + 'firebase-app.js'); dbg('app sdk loaded');
    FS = await import(FB + 'firebase-firestore.js'); dbg('firestore sdk loaded');
    AU = await import(FB + 'firebase-auth.js'); dbg('auth sdk loaded');
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG); dbg('app initialised');
    db = makeDb(app); dbg('firestore ready');
    /* الجلسة تفضل محفوظة على الجهاز بعد الريفريش (بابل + ديسكتوب) */
    try { auth = AU.initializeAuth(app, { persistence: AU.browserLocalPersistence, popupRedirectResolver: AU.browserPopupRedirectResolver }); } catch (e) { dbg('initializeAuth failed: ' + e.message); auth = AU.getAuth(app); }
    dbg('auth ready');
    /* رجوع من تحويل جوجل: بنقرا النتيجة بس لو إحنا اللي بدأنا تحويل (مش مع كل تحميل) */
    let redirectUser = null, wasRedirect = false;
    try { wasRedirect = sessionStorage.getItem('rz.redirecting') === '1'; } catch (e) { /* */ }
    try {
      const r = await AU.getRedirectResult(auth);
      if (r && r.user) redirectUser = r.user;
      dbg('redirect result: ' + (redirectUser ? 'user' : (wasRedirect ? 'none' : 'none(no-redirect)')));
    } catch (e) {
      /* تحويل مفيش أصلاً: الخطأ هنا مش مهم ومش بيتعرض للمستخدم */
      dbg('redirect result error: ' + ((e && e.code) || e));
      if (wasRedirect) ERP.bootAuthError = authErrorText(e);
    }
    try { sessionStorage.removeItem('rz.redirecting'); } catch (e) { /* */ }
    ERP._auth = {
      signIn: () => IS_DESKTOP ? desktopSignIn() : googleSignIn(),
      onLateUser: (cb) => { try { AU.onAuthStateChanged(auth, u => { if (u && u.email) { try { cb(u); } catch (e) { /* */ } } }); } catch (e) { /* */ } },
      signInPassword: (u, pw) => signInWithUsername(u, pw),
      signOut: () => AU.signOut(auth),
      desktop: IS_DESKTOP,
      current: () => (auth && auth.currentUser) || null,
      loginInfo: () => loginMapSafe(),
      saveLogin: (data) => ERP.data.save('settings', 'login', data),
      setPassword: (cur, next) => setOwnPassword(cur, next),
      photo: () => LS.get('rz.photo') || '',
      loadPhoto: async () => { try { const d = await ERP.data.get('settings', 'owner_profile'); if (d && d.photo) { LS.set('rz.photo', d.photo); return d.photo; } } catch (e) { /* */ } return LS.get('rz.photo') || ''; },
      savePhoto: async (dataUrl) => { await ERP.data.save('settings', 'owner_profile', { photo: dataUrl, updatedAt: Date.now() }); LS.set('rz.photo', dataUrl || ''); },
      resetPassword: () => sendOwnerReset(),
      errorText: authErrorText
    };
    /* وضع القياس على المحاكي: محلي بس (127.0.0.1) — مبيأثرش على اللايف */
    if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu')) {
      FS.connectFirestoreEmulator(db, '127.0.0.1', 8181);
      ERP.user = { email: 'emu@razmera', name: 'قياس', role: new URLSearchParams(location.search).get('role') || 'owner' };
      return ERP.user;
    }
    async function resolveUser(u) {
      if (!u || !u.email) return null;
      const email = u.email.toLowerCase();
      if (email === ERP.ownerEmail) { ERP.user = { email, name: u.displayName || 'المالك', role: 'owner' }; await identityCheck(email + '|owner'); return ERP.user; }
      try {
        const s = await FS.getDoc(FS.doc(db, 'staff', email));
        countReads(1, 'staff');
        const d = s.exists() ? s.data() : null;
        if (d && d.active !== false && ROLES[d.role]) { ERP.user = { email, name: d.name || u.displayName || email, role: d.role }; await identityCheck(email + '|' + d.role); return ERP.user; }
      } catch (e) { /* مفيش صلاحية قراءة = مش موظف */ }
      ERP.deniedEmail = email; return null;
    }
    /* بعد الدخول من غير ريفريش: بنقرا المستخدم الحالي ونرجّعه */
    ERP._auth.resolveUser = async () => {
      const u = (auth && auth.currentUser) || null;
      const r = await resolveUser(u);
      if (!r) { try { await AU.signOut(auth); } catch (e) { /* */ } }
      return r;
    };
    return new Promise(resolve => {
      let first = true;
      AU.onAuthStateChanged(auth, async u => {
        window.__ERP_BOOTED = true; dbg('auth state: ' + (u ? 'signed in' : 'signed out'));
        if (!first) return;
        first = false;
        /* رجع من تحويل جوجل: ده دخول جديد، بندخله على طول */
        if (redirectUser) {
          dbg('redirect sign-in: resolving user');
          let r = null; try { r = await resolveUser(redirectUser); } catch (e) { r = null; }
          return resolve(r);
        }
        /* قفل مع كل تحميل: أي جلسة محفوظة من قبل بتتقفل، والباسورد بيتطلب تاني */
        if (u && u.email) { dbg('lock on load: dropping the saved session'); try { await AU.signOut(auth); } catch (e) { /* */ } }
        resolve(null);
      });
    });
  };
})();
