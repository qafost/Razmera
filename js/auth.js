/* ============================================
   RAZMERA — تسجيل الدخول
   --------------------------------------------
   Firebase Authentication:
   - الدخول بالواتساب (كود من غير SMS)
   - الدخول/التسجيل بالإيميل وكلمة السر
   - بعد الدخول بالإيميل: رقم الموبايل إجباري
   طالما js/firebase-config.js فيه PASTE_HERE،
   الشاشات بتشتغل كواجهة وبتظهر رسالة إن الربط لسه.
   ============================================ */
'use strict';

window.RAZMERA_AUTH = (function () {

  let auth = null;
  let authMod = null;
  let ready = false;
  let currentUser = null;
  let phoneStepOpen = false;

  /* هل الإعدادات اتحطت؟ */
  function configured() {
    const c = window.RAZMERA_FIREBASE_CONFIG;
    return !!(c && c.apiKey && !String(c.apiKey).includes('PASTE_HERE'));
  }

  /* تحميل Firebase من الـ CDN أول مرة بس */
  async function init() {
    if (window.__STAGING__) return false;   /* النسخة التجريبية: مفيش دخول ولا كتابة على الحسابات */
    if (ready) return true;
    if (!configured()) return false;
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      authMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
      const app = appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
      auth = authMod.getAuth(app);
      auth.languageCode = 'ar';
      authMod.onAuthStateChanged(auth, async user => {
        currentUser = user;
        updateAccountView();
        if (!user) return;
        saveProfileToAccount();
        if (userPhone(user)) { finishSignIn(); return; }
        /* يمكن الرقم متسجل على الحساب نفسه من جهاز تاني */
        const remote = await loadPhoneFromAccount(user.uid);
        if (remote) {
          try { localStorage.setItem(phoneKey(user.uid), remote); } catch (e) {}
          updateAccountView();
          finishSignIn();
          return;
        }
        openPhoneStep();
      });
      ready = true;
      handleRedirectReturn();
      return true;
    } catch (e) {
      console.error('Firebase init failed', e);
      return false;
    }
  }

  /* ---------- رقم الموبايل: تنسيق +20 ---------- */
  function normalizePhone(raw) {
    let d = String(raw).replace(/[^0-9]/g, '');
    if (d.startsWith('0020')) d = d.slice(4);
    if (d.startsWith('20') && d.length > 11) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    return (d.length === 10 && d.charAt(0) === '1') ? '+20' + d : null;
  }

  function prettyPhone(e164) {
    return String(e164).replace('+20', '+20 ');
  }

  function phoneKey(uid) { return 'razmera_phone_' + uid; }

  function localPhone(uid) {
    try { return localStorage.getItem(phoneKey(uid)) || ''; } catch (e) { return ''; }
  }

  /* رقم جاي من الحساب نفسه (واتساب: الـ uid هو الرقم) */
  function authPhone(u) {
    if (!u) return '';
    if (u.phoneNumber) return u.phoneNumber;
    if (u.uid && u.uid.charAt(0) === '+') return u.uid;
    return '';
  }

  function userPhone(u) {
    if (!u) return '';
    return authPhone(u) || localPhone(u.uid);
  }

  function userLabel(u) {
    if (!u) return '';
    const p = userPhone(u);
    if (p) return prettyPhone(p);
    return u.email || u.displayName || '';
  }

  /* ---------- مزامنة الرقم مع الحساب نفسه (Firestore) ---------- */
  let fsMod = null;
  let fsDb = null;

  async function accountStore() {
    if (fsDb) return { fs: fsMod, db: fsDb };
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      let app = null;
      try { app = appMod.getApp(); } catch (e) { app = appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG); }
      fsDb = fsMod.getFirestore(app);
      return { fs: fsMod, db: fsDb };
    } catch (e) {
      return null;
    }
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
    ]);
  }

  function profileFields() {
    const u = auth && auth.currentUser;
    const out = {};
    if (u) {
      if (u.displayName) out.name = u.displayName;
      if (u.email) out.email = u.email;
      /* طريقة الدخول وتاريخ التسجيل — لصفحة الأعضاء في اللوحة */
      const pd = (u.providerData && u.providerData[0] && u.providerData[0].providerId) || '';
      const wa = authPhone(u);
      out.provider = wa ? 'whatsapp' : (pd === 'google.com' ? 'google' : (pd || 'other'));
      if (wa) out.phone = wa;
      const m = u.metadata || {};
      try { if (m.creationTime) out.joinedAt = new Date(m.creationTime).toISOString(); } catch (e) {}
      try { if (m.lastSignInTime) out.lastLoginAt = new Date(m.lastSignInTime).toISOString(); } catch (e) {}
    }
    return out;
  }

  /* بنسجّل الاسم والإيميل أول ما تدخل — عشان صفحة الأعضاء في اللوحة */
  async function saveProfileToAccount() {
    const u = auth && auth.currentUser;
    if (!u) return;
    const store = await accountStore();
    if (!store) return;
    try {
      await withTimeout(store.fs.setDoc(
        store.fs.doc(store.db, 'users', u.uid),
        Object.assign({ updatedAt: new Date().toISOString() }, profileFields()),
        { merge: true }
      ), 6000);
    } catch (e) { /* لو القواعد منعت، بنكمل عادي */ }
    /* السلة والمفضلة بتتسجل تلقائي — مفيش موافقة بنطلبها.
       (مكتوب في سياسة الخصوصية إن المتجر بيشوفها.) */
    try { localStorage.removeItem('rz_consent_pending'); } catch (e) {}
    await loadConsent();
    scheduleActivity(1500);
  }

  /* ---------- نشاط العضوة (اختياري — بموافقتها بس) ----------
     السلة والمفضلة وآخر زيارة بتتحفظ على حسابها لو وافقت. الموافقة
     بتتسجل في users/{uid}.consent، والبيانات في users/{uid}.activity،
     وبتتمسح فورًا لو سحبت الموافقة. الكتابة متأخرة ١٥ ثانية وبتتجمّع. */
  let consentOn = false, actTimer = null, actDirty = false, actLast = '';
  function readLS(key) { try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; } }
  async function loadConsent() {
    const u = auth && auth.currentUser;
    const store = await accountStore();
    if (!u || !store) return;
    try {
      const snap = await withTimeout(store.fs.getDoc(store.fs.doc(store.db, 'users', u.uid)), 6000);
      const d = snap && snap.exists() ? snap.data() : {};
      consentOn = !!(d.consent && d.consent.activity === true);
    } catch (e) { /* نفترض مفيش موافقة */ }
    updateAccountView();
  }
  async function setConsent(on) {
    const u = auth && auth.currentUser;
    const store = await accountStore();
    if (!u || !store) return false;
    try {
      const data = { consent: { activity: !!on, at: new Date().toISOString() } };
      if (!on) data.activity = store.fs.deleteField();
      await withTimeout(store.fs.setDoc(store.fs.doc(store.db, 'users', u.uid), data, { merge: true }), 6000);
      consentOn = !!on;
      actLast = '';
      if (on) scheduleActivity(500); else { clearTimeout(actTimer); actDirty = false; }
      toast(on ? 'تمام، هنحفظ سلتك ومفضلتك' : 'اتلغى، ومسحنا اللي كان محفوظ');
      return true;
    } catch (e) {
      toast('ما قدرناش نحفظ الاختيار — جرّبي تاني');
      return false;
    }
  }
  function scheduleActivity(ms) {
    actDirty = true;
    clearTimeout(actTimer);
    actTimer = setTimeout(flushActivity, ms == null ? 15000 : ms);
  }
  /* ---------- سلة الزايرة: بتتسجل من غير تسجيل دخول ----------
     كل جهاز بياخد كود عشوائي طويل، والسلة بتتحفظ في carts/{code}.
     الكود ده هو اللي بيحميها (محدش يعرفه غير الجهاز)، ولما العضوة
     تسجّل دخول بنربطها بحسابها. */
  function cartId() {
    let id = '';
    try { id = localStorage.getItem('rz_cart_id') || ''; } catch (e) { /* */ }
    if (!/^[A-Za-z0-9]{16,40}$/.test(id)) {
      const b = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(b);
      id = 'c' + [...b].map(x => ('0' + x.toString(36)).slice(-2)).join('').slice(0, 30);
      try { localStorage.setItem('rz_cart_id', id); } catch (e) { /* */ }
    }
    return id;
  }
  async function flushCart() {
    if (window.__STAGING__) return;         /* مفيش رفع سلة على Firestore من النسخة التجريبية */
    const items = readLS('rz_cart').map(c => ({ id: String(c[0]), qty: Math.max(1, Math.min(99, Number(c[1]) || 1)) })).slice(0, 50);
    const u = auth && auth.currentUser;
    const id = cartId();
    const doc = {
      id, items,
      count: items.reduce((n, i) => n + i.qty, 0),
      updatedAt: Date.now(),
      uid: u ? u.uid : null
    };
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
      const db = fsMod.getFirestore(app);
      await withTimeout(fsMod.setDoc(fsMod.doc(db, 'carts', id), doc, { merge: true }), 6000);
    } catch (e) { /* النت فصل — بنحاول تاني في التغيير اللي بعده */ }
  }
  window.RZ_flushCart = () => flushCart();
  /* أول ما الصفحة تفتح: لو فيه سلة على الجهاز، بنرفعها على طول */
  setTimeout(() => { try { if (readLS('rz_cart').length) flushCart(); } catch (e) { /* */ } }, 2500);
  async function flushActivity() {
    actDirty = false;
    const u = auth && auth.currentUser;
    try { await flushCart(); } catch (e) { /* */ }
    if (!u) return;
    const payload = { cart: readLS('rz_cart').map(c => ({ id: String(c[0]), qty: Number(c[1]) || 1 })), wishlist: readLS('rz_wishlist').map(String) };   // Firestore ما بيقبلش مصفوفة جوه مصفوفة
    const sig = JSON.stringify(payload);
    let visited = false;
    try { visited = !!sessionStorage.getItem('rz_act_visit'); } catch (e) {}
    if (sig === actLast && visited) return;
    const store = await accountStore();
    if (!store) return;
    try {
      await withTimeout(store.fs.setDoc(store.fs.doc(store.db, 'users', u.uid),
        { activity: Object.assign({ lastVisit: new Date().toISOString() }, payload) }, { merge: true }), 6000);
      actLast = sig;
      try { sessionStorage.setItem('rz_act_visit', '1'); } catch (e) {}
    } catch (e) { /* مش مشكلة */ }
  }
  window.RZ_activityChanged = () => scheduleActivity(3000);
  window.addEventListener('pagehide', () => { if (actDirty) flushActivity(); });

  /* بنحفظ الرقم على الحساب — لو القواعد منعت، بنكمل بالجهاز عادي */
  async function savePhoneToAccount(uid, phone) {
    const store = await accountStore();
    if (!store) return;
    try {
      await withTimeout(store.fs.setDoc(
        store.fs.doc(store.db, 'users', uid),
        Object.assign(
          { phone: phone, phoneUpdatedAt: new Date().toISOString() },
          profileFields()
        ),
        { merge: true }
      ), 6000);
    } catch (e) { /* مش مشكلة — الرقم محفوظ على الجهاز */ }
  }

  async function loadPhoneFromAccount(uid) {
    const store = await accountStore();
    if (!store) return '';
    try {
      const snap = await withTimeout(store.fs.getDoc(store.fs.doc(store.db, 'users', uid)), 6000);
      const data = snap && snap.exists ? snap.data() : null;
      return (data && data.phone) || '';
    } catch (e) {
      return '';
    }
  }

  function finishSignIn() {
    phoneStepOpen = false;
    closeAuthViews();
    if (window.RAZMERA_AUTH_STANDALONE) showWelcome();
  }

  /* ---------- Google ---------- */
  /* الموبايل بيمنع النوافذ المنبثقة كتير، فبنستخدم التحويل الكامل (redirect) */
  function prefersRedirect() {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    return window.matchMedia('(max-width: 820px)').matches;
  }

  async function googleRedirect(provider) {
    try {
      toast('بنسجّل دخولك…');
      await authMod.signInWithRedirect(auth, provider);
    } catch (e) {
      console.error('google redirect', e);
      toast('الدخول بجوجل ما كملش — جرّبي تاني');
    }
  }

  async function signInWithGoogle() {
    if (!ready) {
      const ok = await init();
      if (!ok) {
        toast('تسجيل الدخول هيشتغل أول ما يتربط Firebase — جاهز من ناحيتنا');
        return;
      }
    }
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (prefersRedirect()) { await googleRedirect(provider); return; }
    try {
      await authMod.signInWithPopup(auth, provider);
      /* onAuthStateChanged هياخدها من هنا: شاشة الرقم أو الترحيب */
    } catch (e) {
      const code = (e && e.code) || '';
      if (code.indexOf('popup-closed-by-user') > -1 || code.indexOf('cancelled-popup-request') > -1) return;
      if (code.indexOf('popup-blocked') > -1 || code.indexOf('operation-not-supported') > -1
          || code.indexOf('web-storage-unsupported') > -1 || code.indexOf('unauthorized-domain') > -1) {
        await googleRedirect(provider);
        return;
      }
      console.error('google popup', e);
      toast('الدخول بجوجل ما كملش — جرّبي تاني');
    }
  }

  /* رجوع من تحويل جوجل: نكمّل اللي بدأ قبل ما الصفحة تتغيّر */
  async function handleRedirectReturn() {
    try {
      const res = await authMod.getRedirectResult(auth);
      if (res && res.user) {
        currentUser = res.user;
        updateAccountView();
      }
    } catch (e) {
      console.error('redirect result', e);
      toast('الدخول بجوجل ما كملش — جرّبي تاني');
    }
  }

  /* ---------- خطوة رقم الموبايل (إجبارية) ---------- */
  function openPhoneStep() {
    phoneStepOpen = true;
    const el = document.getElementById('profile-phone');
    const known = currentUser ? localPhone(currentUser.uid) : '';
    if (el && known) el.value = String(known).replace('+20', '');
    closeViews();
    openView('view-phone');
  }

  function savePhone() {
    const el = document.getElementById('profile-phone');
    const phone = normalizePhone(el ? el.value : '');
    if (!phone) { toast('اكتبي رقم موبايل مصري صحيح (١١ رقم يبدأ بـ 01)'); return; }
    if (!currentUser) { toast('سجّلي الدخول الأول'); return; }
    try { localStorage.setItem(phoneKey(currentUser.uid), phone); } catch (e) {}
    savePhoneToAccount(currentUser.uid, phone);
    phoneStepOpen = false;
    updateAccountView();
    toast('تم حفظ رقمك ✓');
    showWelcome();
  }

  /* ---------- الخروج ---------- */
  async function signOut() {
    if (ready && auth) {
      try { await authMod.signOut(auth); } catch {}
    }
    currentUser = null;
    phoneStepOpen = false;
    updateAccountView();
    toast('سجّلتي الخروج');
  }

  /* ---------- الدخول بالواتساب ---------- */
  let waPollTimer = null;
  let waCode = null;

  function waConfigured() {
    const w = window.RAZMERA_WHATSAPP;
    return !!(w && w.storeNumber && !String(w.storeNumber).includes('PASTE_HERE')
      && w.functionsUrl && !String(w.functionsUrl).includes('PASTE_HERE'));
  }

  function waDeepLink(code) {
    const num = window.RAZMERA_WHATSAPP.storeNumber;
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent('RAZMERA-' + code);
  }

  function stopWaPolling() {
    clearInterval(waPollTimer);
    waPollTimer = null;
    waClaimNow = null;
  }

  function setWaStatus(html, spin) {
    const el = document.getElementById('wa-status');
    if (!el) return;
    el.innerHTML = (spin ? '<span class="spinner"></span> ' : '') + html;
  }

  function fetchWithTimeout(url, opts, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { ...opts, signal: ctl.signal }).finally(() => clearTimeout(t));
  }

  /* بنطلب الكود لحد ٤ محاولات، كل محاولة ٦ ثواني بالكتير */
  async function fetchWaCode() {
    const base = window.RAZMERA_WHATSAPP.functionsUrl;
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetchWithTimeout(base + '/startWhatsAppLogin', { method: 'POST' }, 6000);
        const data = await r.json();
        if (data && data.code) return data.code;
      } catch (e) { /* نجرّب تاني */ }
      if (i < 3) await new Promise(res => setTimeout(res, 700));
    }
    return null;
  }

  /* كود جاهز من بدري (بيتجدد لو عدّى ٤ دقايق) */
  let waPre = null;
  function prewarmWaCode() {
    if (!waConfigured()) return;
    if (waPre && Date.now() - waPre.t < 4 * 60 * 1000) return;
    const entry = { t: Date.now(), code: null, p: null };
    entry.p = fetchWaCode().then(c => { entry.code = c; if (!c && waPre === entry) waPre = null; return c; });
    waPre = entry;
  }

  function beginWaWait(code) {
    waCode = code;
    const el = document.getElementById('wa-code');
    if (el) el.textContent = code;
    setWaStatus('مستنيين رسالتك…', true);
    pollWhatsAppLogin();
  }

  async function startWhatsAppLogin() {
    if (!ready) {
      const ok = await init();
      if (!ok) {
        toast('تسجيل الدخول هيشتغل أول ما يتربط Firebase — جاهز من ناحيتنا');
        return;
      }
    }
    if (!waConfigured()) {
      toast('الدخول بالواتساب لسه بيتظبط — جرّبي الإيميل دلوقتي');
      return;
    }
    openView('view-wa-wait');
    if (waPre && waPre.code && Date.now() - waPre.t < 4 * 60 * 1000) {
      const code = waPre.code;
      waPre = null;
      window.open(waDeepLink(code), '_blank');
      beginWaWait(code);
      return;
    }
    setWaStatus('بنجهّز الكود…', true);
    let code = null;
    if (waPre && Date.now() - waPre.t < 4 * 60 * 1000 && !waPre.code) {
      code = await waPre.p;
      waPre = null;
    }
    if (!code) code = await fetchWaCode();
    if (!code) {
      setWaStatus('حصلت مشكلة — <button type="button" class="cta" id="wa-retry" style="margin-top:10px;">جرّبي تاني</button>', false);
      return;
    }
    beginWaWait(code);
    try { window.open(waDeepLink(code), '_blank'); } catch (e) {}
  }

  let waClaimNow = null;
  function pollWhatsAppLogin() {
    stopWaPolling();
    const base = window.RAZMERA_WHATSAPP.functionsUrl;
    let tries = 0;
    let busy = false;
    const claim = async () => {
      if (busy || !waPollTimer) return;
      busy = true;
      try {
        const r = await fetchWithTimeout(base + '/claimWhatsAppLogin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: waCode })
        }, 5000);
        const data = await r.json();
        if (data.status === 'verified' && data.token) {
          stopWaPolling();
          setWaStatus('تم التأكيد ✓ بنسجّل دخولك…', false);
          await authMod.signInWithCustomToken(auth, data.token);
          showWelcome();
        } else if (data.status === 'expired') {
          stopWaPolling();
          setWaStatus('الكود انتهى — اطلبي كود جديد', false);
        }
      } catch (e) {
        /* مشكلة نت لحظية — نكمل محاولات */
      } finally {
        busy = false;
      }
    };
    waClaimNow = claim;
    waPollTimer = setInterval(() => {
      tries++;
      if (tries > 300) {
        stopWaPolling();
        setWaStatus('الكود انتهى — اطلبي كود جديد', false);
        return;
      }
      claim();
    }, 1000);
    claim();
  }

  /* أول ما العميلة ترجع من واتساب للتاب نعمل محاولة فورًا */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && waClaimNow && waPollTimer) waClaimNow();
  });

  /* ---------- الشاشات ---------- */
  function showWelcome() {
    const user = currentUser;
    stopWaPolling();
    const el = document.getElementById('welcome-id');
    if (el) el.textContent = userLabel(user);
    closeViews();
    openView('view-welcome');
  }

  function closeAuthViews() {
    ['view-auth', 'view-phone'].forEach(id => {
      const v = document.getElementById(id);
      if (v && v.classList.contains('open') && currentUser) {
        v.classList.remove('open');
        v.setAttribute('aria-hidden', 'true');
      }
    });
  }

  /* ---------- تحديث شاشة حسابي ---------- */
  function updateAccountView() {
    const guest = document.getElementById('account-guest');
    const signed = document.getElementById('account-signed');
    if (!guest || !signed) return;
    if (currentUser) {
      guest.hidden = true;
      signed.hidden = false;
      const u = currentUser;
      const waUid = !!(u.uid && u.uid.charAt(0) === '+');
      const idEl = document.getElementById('account-id');
      if (idEl) idEl.textContent = userLabel(u);
      const nameEl = document.getElementById('profile-name');
      if (nameEl) nameEl.textContent = u.displayName || 'عميلة رازميرا';
      const methodEl = document.getElementById('profile-method');
      if (methodEl) methodEl.textContent = waUid ? 'مسجلة بالواتساب' : 'مسجلة بحساب Google';
      const ct = document.getElementById('consent-toggle');
      if (ct) { const w = ct.closest('.acc-consent') || ct.parentElement; if (w) w.hidden = true; }
      const photo = document.getElementById('profile-photo');
      if (photo && u.photoURL) {
        photo.innerHTML = '';
        const img = document.createElement('img');
        img.src = u.photoURL;
        img.alt = 'الصورة الشخصية';
        img.referrerPolicy = 'no-referrer';
        photo.appendChild(img);
      }
    } else {
      guest.hidden = false;
      signed.hidden = true;
    }
  }

  /* ---------- ربط الأحداث ---------- */
  function bind() {
    document.addEventListener('change', e => {
      const t = e.target;
      if (t && t.id === 'consent-activity') {
        try { t.checked ? localStorage.setItem('rz_consent_pending', '1') : localStorage.removeItem('rz_consent_pending'); } catch (err) {}
      }
      if (t && t.id === 'consent-toggle') {
        const want = t.checked;
        setConsent(want).then(ok => { if (!ok) t.checked = !want; });
      }
    });
    document.addEventListener('click', e => {
      const t = e.target;

      if (t.closest('[data-auth-open]')) {
        if (window.RAZMERA_AUTH_STANDALONE) { openView('view-auth'); return; }
        location.href = 'login.html';
        return;
      }

      if (t.closest('#google-btn')) { signInWithGoogle(); return; }
      if (t.closest('#save-phone-btn')) { savePhone(); return; }

      if (t.closest('#wa-login-btn') || t.closest('#wa-retry')) { startWhatsAppLogin(); return; }

      if (t.closest('#wa-open-btn')) {
        if (waCode) window.open(waDeepLink(waCode), '_blank');
        return;
      }

      if (t.closest('[data-close-view]')) { stopWaPolling(); }

      if (t.closest('#welcome-continue')) {
        if (window.RAZMERA_AUTH_STANDALONE) { location.href = 'index.html'; return; }
        closeViews();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (t.closest('#signout-btn')) { signOut(); return; }
    });

    /* خانة الرقم: أرقام بس */
    const phoneInput = document.getElementById('profile-phone');
    if (phoneInput) {
      phoneInput.addEventListener('input', () => {
        phoneInput.value = phoneInput.value.replace(/[^0-9 ]/g, '');
      });
      phoneInput.addEventListener('keydown', ev => { if (ev.key === 'Enter') savePhone(); });
    }
  }

  /* تسجيل الدخول مطلوب عشان تكملي الطلب */
  function isSignedIn() { return !!currentUser; }

  bind();
  init();
  if (window.RAZMERA_AUTH_STANDALONE) {
    /* لينك الرجوع من واتساب: login.html?wa=الكود */
    const deep = (new URLSearchParams(location.search).get('wa') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (deep && deep.length >= 6 && waConfigured()) {
      init().then(ok => {
        if (!ok) return;
        openView('view-wa-wait');
        beginWaWait(deep);
        setWaStatus('بنأكّد رسالتك…', true);
      });
    } else {
      prewarmWaCode();
    }
  }
  updateAccountView();

  return { isSignedIn, signInWithGoogle, signOut };
})();
