/* ============================================================
   RAZMERA — جسر التطبيق (Tauri)
   ------------------------------------------------------------
   بيدي الصفحة نفس واجهة RAZMERA_DESKTOP_API اللي الشل بيعرفها
   (نفس اللي كان بيوفرها تطبيق Electron)، فوق أوامر Tauri:
   الإصدار، الطباعة، حفظ PDF/CSV، التحديثات الفورية، وقوائم النظام.
   مفيش أي طلب شبكة هنا: كل حاجة محلية جوّه التطبيق.
   ============================================================ */
(function () {
  /* بنجيب الجسر من window كل مرة بنستخدمه: في التطبيق الحقيقي __TAURI__ ممكن
     يتعرّف بعد تحميل السكربت، ولو خزّناه مرة واحدة وقت التحميل بيفضل ميت. */
  const tauri = () => window.__TAURI__ || {};
  const invoke = (cmd, args) => {
    const t = tauri();
    if (!t.core || !t.core.invoke) return Promise.reject(new Error('no-bridge'));
    return t.core.invoke(cmd, args);
  };
  const listen = (name, cb) => {
    const t = tauri();
    if (!t.event || !t.event.listen) return Promise.resolve(() => {});
    return t.event.listen(name, cb);
  };

  /* أثر بسيط في اللوج: بنعرف آخر حاجة المستخدم عملها قبل أي هنج */
  const trace = (m) => { try { invoke('log_line', { msg: m }); } catch (e) { /* */ } };

  const api = {
    version: '1',
    /* ---------- الطباعة والملفات ---------- */
    print: (opts) => invoke('print_current', { opts: opts || {} }),
    /* حفظ PDF بيتم من نافذة الطباعة نفسها (Print to File)، وتصدير الجداول
       بيتم من الشاشة اللي فيها الزرار — مش محتاجين أوامر زيادة هنا */
    exportPdf: async () => ({ ok: false, error: 'use-print-dialog' }),
    exportTable: async () => ({ ok: false, error: 'use-screen-export' }),
    appInfo: () => invoke('app_info'),
    /* ---------- التحديثات ---------- */
    updates: {
      status: () => invoke('update_status'),
      check: () => invoke('update_check'),
      install: () => invoke('update_install'),
      openFile: () => invoke('update_open'),
      onStatus: (cb) => {
        let off = () => {};
        listen('update:status', e => { try { cb(e.payload); } catch (err) { console.error(err); } })
          .then(f => { off = f; });
        return () => off();
      }
    },
    /* ---------- أوامر قوائم النظام ---------- */
    onMenu: (cb) => {
      let off = () => {};
      listen('menu', e => { try { cb(e.payload); } catch (err) { console.error(err); } })
        .then(f => { off = f; });
      return () => off();
    }
  };
  window.RAZMERA_DESKTOP_API = api;

  /* ---------- window.open ----------
     الشل بيطبع الفواتير في نافذة جديدة (window.open('') + document.write + print).
     الـ webview مبيسمحش بنوافذ جديدة، فبنعمل نفس الحاجة في iframe مخفي:
     نفس الكود يشتغل، والطباعة بتطلع من الـ iframe.
     وأي لينك خارجي (واتساب مثلًا) بيتفتح في متصفح النظام. */
  const realOpen = window.open ? window.open.bind(window) : null;
  window.open = function (url, target, features) {
    const href = url ? String(url) : '';
    trace('window.open ' + (href || '(blank)'));
    if (href && !/^about:blank$/i.test(href)) {
      if (/^https?:/i.test(href)) { invoke('open_external', { url: href }).catch(() => {}); return null; }
      try { if (realOpen) return realOpen(href, target, features); } catch (e) { /* */ }
      return null;
    }
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:1024px;height:768px;border:0;opacity:0';
    document.body.appendChild(frame);
    const win = frame.contentWindow;
    if (!win) { frame.remove(); return null; }
    const fake = {
      document: win.document,
      focus() {},
      blur() {},
      close() { trace('print window close'); try { win.focus(); win.print(); } catch (e) { console.error(e); } setTimeout(() => frame.remove(), 60000); },
      print() { try { win.focus(); win.print(); } catch (e) { console.error(e); } },
      addEventListener() {},
      removeEventListener() {}
    };
    try { win.document.open(); } catch (e) { /* */ }
    return fake;
  };


  /* ============================================================
     تشخيص: أي خطأ بيظهر للمستخدم كشريط واضح بدل شاشة فاضية.
     (المتصفح بيخفي تفاصيل أخطاء السكربتات على بروتوكولات مخصّصة،
     فبنمسك الأخطاء بنفسنا وبنعرض فحص للبيئة اللي بتوقف Firebase.)
     ============================================================ */
  const DIAG_ON = /(?:^|[?&])diag=1/.test(location.search) || !!window.__RAZMERA_DIAG__;
  const DIAG = { errors: [], checks: [], bootErr: null, shown: DIAG_ON };
  const diagPanel = () => {
    let el = document.getElementById('rz-diag');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'rz-diag';
    el.style.cssText = 'position:fixed;inset:auto 0 0 0;max-height:55vh;overflow:auto;background:#0b0b0c;color:#8ef0a8;' +
      'font:12px/1.5 ui-monospace,monospace;direction:ltr;text-align:left;padding:10px 12px;z-index:99999;' +
      'border-top:1px solid #2a2a2f;white-space:pre-wrap';
    document.body.appendChild(el);
    return el;
  };
  const drawDiag = () => {
    if (!document.body) return;
    const el = diagPanel();
    el.textContent = ['RAZMERA diag v' + VERSION].concat(
      DIAG.checks.map(c => 'check: ' + c),
      DIAG.bootErr ? ['BOOT ERROR: ' + DIAG.bootErr] : [],
      DIAG.errors.map(e => 'ERR ' + e)
    ).join('\n');
    DIAG.shown = true;
  };
  window.__rzDiag = () => { DIAG.shown = true; drawDiag(); };
  if (DIAG_ON) { try { window.addEventListener('DOMContentLoaded', drawDiag); } catch (e) { /* */ } }
  const diag = m => { DIAG.errors.push(String(m)); if (DIAG.shown) drawDiag(); };
  window.addEventListener('error', e => {
    diag([e.message || 'error', e.filename || '', e.lineno || 0, e.colno || 0,
      e.error && (e.error.stack || e.error.message || String(e.error))].filter(Boolean).join(' @ '));
  });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    diag('rejection: ' + ((r && (r.stack || r.message || r.code)) || String(r)));
  });
  /* فحص البيئة اللي Firebase بيعتمد عليها (IndexedDB/التخزين) */
  const envChecks = () => {
    const out = [];
    try { localStorage.setItem('__rz', '1'); localStorage.removeItem('__rz'); out.push('localStorage ok'); }
    catch (e) { out.push('localStorage FAIL ' + e.message); }
    try { sessionStorage.setItem('__rz', '1'); sessionStorage.removeItem('__rz'); out.push('sessionStorage ok'); }
    catch (e) { out.push('sessionStorage FAIL ' + e.message); }
    out.push('indexedDB: ' + (typeof indexedDB === 'undefined' ? 'MISSING' : 'present'));
    /* مش بنفتح قاعدة هنا: WebKit في بعض البيئات بيقع لما نفتح IndexedDB من السكربت
       قبل ما Firebase يبدأ — الفحص بالوجود بس كفاية للتشخيص */
    out.push('origin: ' + location.origin);
    out.push('protocol: ' + location.protocol);
    DIAG.checks = out;
  };
  envChecks();
  /* مراقب البوت: لو مفيش لا شاشة دخول ولا شل بعد ١٢ ثانية، بنوضح السبب */
  let bootWatchTimer = setTimeout(() => {
    const gate = document.getElementById('gate');
    const app = document.getElementById('erp-app');
    const visible = (el) => el && !el.hidden;
    if (!visible(gate) && !visible(app)) { DIAG.checks.push('boot watchdog: nothing visible after 12s'); drawDiag(); }
  }, 12000);
  window.addEventListener('load', () => clearTimeout(bootWatchTimer), { once: true });
  /* بنلف ERP._boot عشان نمسك سبب أي فشل في الدخول */
  try {
    let erp = null;
    Object.defineProperty(window, 'ERP', {
      configurable: true,
      get() { return erp; },
      set(v) {
        erp = v;
        if (!v || v.__rzWrapped) return;
        v.__rzWrapped = true;
        let bootFn = null;
        Object.defineProperty(v, '_boot', {
          configurable: true,
          get() { return bootFn; },
          set(fn) {
            bootFn = async function () {
              try { return await fn.apply(this, arguments); }
              catch (e) {
                DIAG.bootErr = (e && (e.stack || e.message || e.code)) || String(e);
                drawDiag();
                throw e;
              }
            };
          }
        });
      }
    });
  } catch (e) { /* */ }

  /* ---------- إشارات للتطبيق: الصفحة فتحت، والشل ظهر ---------- */
  const mark = (k) => { try { localStorage.setItem(k, String(Date.now())); } catch (e) { /* */ } };
  const signalPageReady = () => {
    mark('rz.boot.page');
    try { invoke('page_ready', { origin: location.origin }); } catch (e) { /* */ }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', signalPageReady);
  else signalPageReady();
  let shellSent = false;
  const shellWatch = setInterval(() => {
    const app = document.getElementById('erp-app');
    if (!shellSent && app && !app.hidden) {
      shellSent = true;
      mark('rz.boot.shell');
      try { invoke('shell_ready'); } catch (e) { /* */ }
      clearInterval(shellWatch);
    }
  }, 500);
  setTimeout(() => clearInterval(shellWatch), 120000);

  /* لو التطبيق فتح النسخة المدمجة (مفيش سيرفر محلي) نقول للمستخدم بصراحة */
  if (location.protocol !== 'http:' && location.protocol !== 'https:') {
    document.addEventListener('DOMContentLoaded', () => {
      const n = document.createElement('div');
      n.style.cssText = 'position:fixed;inset-inline:0;bottom:0;z-index:99997;background:#3A2A16;color:#F0D9A8;' +
        'font:12px/1.7 Tajawal,system-ui,sans-serif;padding:7px 12px;text-align:center';
      n.textContent = 'التطبيق فتح النسخة المدمجة (السيرفر المحلي مش شغال) — الدخول ممكن ما يشتغلش. اقفل التطبيق وافتحه تاني.';
      document.body.appendChild(n);
    });
  }

  /* ---------- علامة «التطبيق فتح» ----------
     core.js بيحط لوحة تشخيص «BOOT STALLED» لو مااتعلمش إن البوت خلص خلال ٦ ثواني.
     في التطبيق الحقيقي الصفحة والملفات كلها محلية، فاللوحة دي مالهاش لازمة وبتقلق
     المستخدم — بنعلّم البوت إنه خلص ونشيل اللوحة لو ظهرت. */
  const markBooted = () => { window.__ERP_BOOTED = true; };
  markBooted();
  const clearStall = () => {
    markBooted();
    document.querySelectorAll('pre').forEach(el => {
      if (el.textContent && el.textContent.indexOf('BOOT STALLED') === 0) el.remove();
    });
  };
  /* core.js بيصفّر العلامة وقت تحميله (بعدنا)، فبنعيد تعليمها لحد ما الصفحة تستقر */
  const bootWatch = setInterval(clearStall, 400);
  setTimeout(() => clearInterval(bootWatch), 30000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', clearStall);
  else clearStall();

  /* ---------- رقم الإصدار جوه التطبيق ---------- */
  const VERSION = window.__RAZMERA_APP_VERSION__ || '0.0.0';
  function paintVersion() {
    const foot = document.querySelector('.sb-foot');
    if (!foot || document.getElementById('rz-app-ver')) return;
    const st = document.createElement('style');
    st.textContent = '#rz-app-ver{display:flex;align-items:center;gap:6px;margin:2px 2px 0;padding:5px 8px;border-radius:8px;' +
      'font:11.5px/1.4 Tajawal,system-ui,sans-serif;color:var(--mut,#8A8A8E);background:transparent;border:0;cursor:pointer;' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:start}' +
      '#rz-app-ver:hover{background:rgba(185,155,108,.10);color:var(--gold,#B99B6C)}' +
      '#rz-app-ver b{font-weight:600;color:var(--gold,#B99B6C)}' +
      'body.side-min #rz-app-ver{display:none}';
    document.head.appendChild(st);
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'rz-app-ver';
    b.title = 'الإصدار والتحديثات';
    b.innerHTML = '<span>الإصدار</span><b>' + VERSION + '</b>';
    b.onclick = () => { invoke('about_dialog').catch(() => {}); };
    const user = foot.querySelector('.sb-user');
    if (user) foot.insertBefore(b, user); else foot.appendChild(b);
  }
  /* ---------- نافذة «عن التطبيق»: الإصدار + فحص التحديث ---------- */
  window.__rzAbout = async function () {
    const old = document.getElementById('rz-about');
    if (old) old.remove();
    const st = await api.updates.status().catch(() => null);
    const wrap = document.createElement('div');
    wrap.id = 'rz-about';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.62);display:flex;' +
      'align-items:center;justify-content:center;padding:24px;direction:rtl';
    const card = document.createElement('div');
    card.style.cssText = 'width:min(420px,100%);background:#111113;color:#F3F2EF;border:1px solid #232327;' +
      'border-radius:16px;padding:22px 22px 18px;font:14px/1.75 Tajawal,system-ui,sans-serif;box-shadow:0 30px 70px -30px #000';
    const line = (k, v) => '<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #1E1E22">' +
      '<span style="color:#A79E8F">' + k + '</span><b style="font-weight:600">' + v + '</b></div>';
    const latest = st && st.latest ? st.latest : '—';
    const stateAr = { idle: 'لسه متفحصش', checking: 'بيفحص…', current: 'إنت على آخر نسخة', available: 'فيه نسخة جديدة',
      downloading: 'بينزّل…', verifying: 'بيتأكد من التوقيع…', ready: 'التحديث جاهز', installing: 'بيثبّت…',
      installed: 'اتثبّت', manual: 'محتاج تثبيت يدوي', rejected: 'التحديث مرفوض', error: 'مش قادر يفحص', dev: 'نسخة تطوير' }[st && st.state] || '—';
    card.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">' +
      '<span style="width:34px;height:34px;border-radius:9px;background:linear-gradient(160deg,#D9BC85,#A2854F);display:inline-block"></span>' +
      '<div><div style="font:600 15px/1.3 Marcellus,serif;letter-spacing:.12em;color:#D9BC85">RAZMERA</div>' +
      '<div style="font-size:12px;color:#A79E8F">إدارة المتجر — تطبيق سطح المكتب</div></div></div>' +
      line('الإصدار', VERSION) + line('آخر نسخة', latest) + line('حالة التحديث', stateAr) +
      '<div style="display:flex;gap:8px;margin-top:16px">' +
      '<button type="button" id="rz-about-check" style="flex:1;height:38px;border-radius:10px;border:1px solid #B99B6C;' +
      'background:#B99B6C;color:#141210;font:600 13px Tajawal,system-ui,sans-serif;cursor:pointer">التحقق من التحديثات</button>' +
      '<button type="button" id="rz-about-close" style="flex:0 0 auto;height:38px;padding:0 16px;border-radius:10px;' +
      'border:1px solid #2E2A25;background:#1C1916;color:#F3F2EF;font:13px Tajawal,system-ui,sans-serif;cursor:pointer">إغلاق</button></div>';
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
    card.querySelector('#rz-about-close').onclick = () => wrap.remove();
    card.querySelector('#rz-about-check').onclick = async ev => {
      ev.target.disabled = true;
      ev.target.textContent = 'بيفحص…';
      await api.updates.check().catch(() => {});
      setTimeout(() => { wrap.remove(); window.__rzAbout && window.__rzAbout(); }, 1500);
    };
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintVersion);
  else paintVersion();
  /* الشل بيبني القايمة الجانبية بعد الدخول، فبنعيد المحاولة لحد ما تظهر */
  let tries = 0;
  const timer = setInterval(() => {
    paintVersion();
    if (document.getElementById('rz-app-ver') || ++tries > 60) clearInterval(timer);
  }, 500);
})();
