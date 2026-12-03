/* ============================================
   RAZMERA — تسجيل الدخول
   --------------------------------------------
   Firebase Authentication:
   - الدخول الأساسي برقم الموبايل (كود OTP بالـ SMS)
   - زر Google واحد
   طالما js/firebase-config.js فيه PASTE_HERE،
   الشاشات بتشتغل كواجهة وبتظهر رسالة إن الربط لسه.
   ============================================ */
'use strict';

window.RAZMERA_AUTH = (function () {

  let auth = null;
  let authMod = null;
  let ready = false;
  let currentUser = null;
  let confirmationResult = null;
  let recaptchaVerifier = null;
  let pendingPhone = null;
  let resendTimer = null;

  /* هل الإعدادات اتحطت؟ */
  function configured() {
    const c = window.RAZMERA_FIREBASE_CONFIG;
    return !!(c && c.apiKey && !String(c.apiKey).includes('PASTE_HERE'));
  }

  /* تحميل Firebase من الـ CDN أول مرة بس */
  async function init() {
    if (ready) return true;
    if (!configured()) return false;
    try {
      const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
      authMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
      const app = appMod.initializeApp(window.RAZMERA_FIREBASE_CONFIG);
      auth = authMod.getAuth(app);
      auth.languageCode = 'ar';
      authMod.onAuthStateChanged(auth, user => {
        currentUser = user;
        updateAccountView();
        if (user) {
          closeAuthViews();
          /* صفحة الدخول المستقلة: لو مسجّل أصلًا نظهر شاشة الترحيب */
          if (window.RAZMERA_AUTH_STANDALONE) showWelcome();
        }
      });
      ready = true;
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
    if (d.startsWith('20')) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    return d.length >= 9 ? '+20' + d : null;
  }

  function prettyPhone(e164) {
    return e164.replace('+20', '+20 ');
  }

  /* اسم/معرّف المستخدم في أي طريقة دخول */
  function userLabel(u) {
    if (u.phoneNumber) return prettyPhone(u.phoneNumber);
    if (u.uid && u.uid.startsWith('+')) return prettyPhone(u.uid); /* واتساب */
    return u.displayName || u.email || '';
  }

  /* ---------- إرسال الكود ---------- */
  async function sendCode(rawPhone) {
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      toast('اكتبي رقم موبايل صحيح');
      return;
    }
    const ok = await init();
    if (!ok) {
      toast('تسجيل الدخول هيشتغل أول ما يتربط Firebase — جاهز من ناحيتنا');
      return;
    }
    pendingPhone = phone;
    showOtpScreen(phone);
    try {
      if (!recaptchaVerifier) {
        recaptchaVerifier = new authMod.RecaptchaVerifier(auth, 'recaptcha-slot', { size: 'invisible' });
      }
      confirmationResult = await authMod.signInWithPhoneNumber(auth, phone, recaptchaVerifier);
      toast('الكود اتبعت ✓');
      startResendCountdown();
    } catch (e) {
      console.error(e);
      toast('حصلت مشكلة في الإرسال — جرّبي تاني');
      resetRecaptcha();
      closeViews();
      openView('view-auth');
    }
  }

  function resetRecaptcha() {
    try { recaptchaVerifier && recaptchaVerifier.clear(); } catch {}
    recaptchaVerifier = null;
  }

  /* ---------- تأكيد الكود ---------- */
  async function confirmCode(code) {
    if (!/^\d{6}$/.test(code)) {
      toast('الكود ٦ أرقام');
      return;
    }
    if (!confirmationResult) {
      toast('اطلبي الكود الأول');
      return;
    }
    try {
      await confirmationResult.confirm(code);
      /* onAuthStateChanged هياخدها من هنا — نظهر شاشة الترحيب */
      showWelcome();
    } catch (e) {
      console.error(e);
      toast('الكود غلط — جرّبي تاني');
    }
  }

  /* ---------- Google ---------- */
  async function signInWithGoogle() {
    const ok = await init();
    if (!ok) {
      toast('تسجيل الدخول هيشتغل أول ما يتربط Firebase — جاهز من ناحيتنا');
      return;
    }
    try {
      const provider = new authMod.GoogleAuthProvider();
      await authMod.signInWithPopup(auth, provider);
      showWelcome();
    } catch (e) {
      if (e && e.code !== 'auth/popup-closed-by-user') {
        console.error(e);
        toast('حصلت مشكلة — جرّبي تاني');
      }
    }
  }

  /* ---------- الخروج ---------- */
  async function signOut() {
    if (ready && auth) {
      try { await authMod.signOut(auth); } catch {}
    }
    currentUser = null;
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
  let waPre = null; // { t, code, p }
  function prewarmWaCode() {
    if (!waConfigured()) return;
    if (waPre && Date.now() - waPre.t < 4 * 60 * 1000) return;
    const entry = { t: Date.now(), code: null, p: null };
    entry.p = fetchWaCode().then(c => { entry.code = c; if (!c && waPre === entry) waPre = null; return c; });
    waPre = entry;
  }

  function beginWaWait(code) {
    waCode = code;
    document.getElementById('wa-code').textContent = code;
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
      toast('الدخول بالواتساب لسه بيتظبط — جرّبي رقم الموبايل أو جوجل');
      return;
    }
    openView('view-wa-wait');
    /* لو الكود جاهز نفتح واتساب فورًا من غير أي انتظار */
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
      code = await waPre.p; /* الطلب الجاري من بدري */
      waPre = null;
    }
    if (!code) code = await fetchWaCode();
    if (!code) {
      setWaStatus('حصلت مشكلة — <button type="button" class="cta" id="wa-retry" style="margin-top:10px;">جرّبي تاني</button>', false);
      return;
    }
    beginWaWait(code);
    try { window.open(waDeepLink(code), '_blank'); } catch (e) { /* لو اتمنع الفتح */ }
  }

  let waClaimNow = null;
  function pollWhatsAppLogin() {
    stopWaPolling();
    const base = window.RAZMERA_WHATSAPP.functionsUrl;
    let tries = 0;
    let busy = false;
    const claim = async () => {
      if (busy || !waPollTimer) return; /* مفيش طلبين فوق بعض */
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
      if (tries > 300) { /* ٥ دقايق */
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
  function showOtpScreen(phone) {
    document.getElementById('otp-phone').textContent = prettyPhone(phone);
    document.querySelectorAll('.otp-digit').forEach((el, i) => {
      el.value = '';
      el.classList.toggle('active', i === 0);
    });
    closeViews();
    openView('view-otp');
    setTimeout(() => {
      const first = document.querySelector('.otp-digit');
      first && first.focus();
    }, 350);
  }

  function showWelcome() {
    const user = currentUser;
    const label = user ? userLabel(user) : '';
    stopWaPolling();
    document.getElementById('welcome-id').textContent = label;
    closeViews();
    openView('view-welcome');
  }

  function closeAuthViews() {
    /* قفل شاشات الدخول لو المستخدم سجّل فعلًا */
    ['view-auth', 'view-otp'].forEach(id => {
      const v = document.getElementById(id);
      if (v && v.classList.contains('open') && currentUser) {
        v.classList.remove('open');
        v.setAttribute('aria-hidden', 'true');
      }
    });
  }

  /* عداد إعادة الإرسال */
  function startResendCountdown() {
    const el = document.getElementById('resend-line');
    let left = 30;
    clearInterval(resendTimer);
    el.innerHTML = 'موصلكش الكود؟ <b>إعادة الإرسال بعد ' + left.toLocaleString('ar-EG') + ' ثانية</b>';
    resendTimer = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(resendTimer);
        el.innerHTML = 'موصلكش الكود؟ <button class="link-btn" id="resend-btn">إعادة الإرسال</button>';
      } else {
        el.innerHTML = 'موصلكش الكود؟ <b>إعادة الإرسال بعد ' + left.toLocaleString('ar-EG') + ' ثانية</b>';
      }
    }, 1000);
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
      const waUid = u.uid && u.uid.startsWith('+'); /* دخول واتساب: الـ uid هو الرقم */
      const isPhone = !!u.phoneNumber || waUid;
      document.getElementById('account-id').textContent = userLabel(u);
      document.getElementById('profile-name').textContent =
        u.displayName || (isPhone ? 'عميلة رازميرا' : 'حساب Google');
      document.getElementById('profile-method').textContent = waUid
        ? 'مسجلة بالواتساب'
        : (isPhone ? 'مسجلة برقم الموبايل' : 'مسجلة بحساب Google');
      const photo = document.getElementById('profile-photo');
      if (u.photoURL) {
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
    document.addEventListener('click', e => {
      const t = e.target;

      if (t.closest('[data-auth-open]')) {
        /* الدخول بقى صفحة مستقلة */
        if (window.RAZMERA_AUTH_STANDALONE) { openView('view-auth'); return; }
        location.href = 'login.html';
        return;
      }

      if (t.closest('#send-code-btn')) {
        sendCode(document.getElementById('phone-input').value);
        return;
      }

      if (t.closest('#google-btn')) { signInWithGoogle(); return; }

      if (t.closest('#wa-login-btn') || t.closest('#wa-retry')) { startWhatsAppLogin(); return; }

      if (t.closest('#wa-open-btn')) {
        if (waCode) window.open(waDeepLink(waCode), '_blank');
        return;
      }

      if (t.closest('#otp-confirm')) {
        const code = [...document.querySelectorAll('.otp-digit')].map(i => i.value).join('');
        confirmCode(code);
        return;
      }

      if (t.closest('#resend-btn') && pendingPhone) {
        resetRecaptcha();
        sendCode(pendingPhone);
        return;
      }

      if (t.closest('#otp-back')) { closeViews(); openView('view-auth'); return; }

      if (t.closest('[data-close-view]')) { stopWaPolling(); }

      if (t.closest('#welcome-continue')) {
        if (window.RAZMERA_AUTH_STANDALONE) { location.href = 'index.html'; return; }
        closeViews();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (t.closest('#signout-btn')) { signOut(); return; }
    });

    /* خانات الكود: تنقل تلقائي ولصق */
    const digits = document.querySelectorAll('.otp-digit');
    digits.forEach((el, i) => {
      el.addEventListener('input', () => {
        el.value = el.value.replace(/[^0-9٠-٩]/g, '').slice(-1);
        el.classList.add('active');
        if (el.value && digits[i + 1]) digits[i + 1].focus();
      });
      el.addEventListener('keydown', ev => {
        if (ev.key === 'Backspace' && !el.value && digits[i - 1]) digits[i - 1].focus();
      });
      el.addEventListener('paste', ev => {
        const text = (ev.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (text) {
          ev.preventDefault();
          digits.forEach((d, j) => { d.value = text[j] || ''; d.classList.toggle('active', !!text[j]); });
          (digits[Math.min(text.length, 5)]).focus();
        }
      });
    });

    /* إدخال الرقم: أرقام بس */
    const phoneInput = document.getElementById('phone-input');
    if (phoneInput) {
      phoneInput.addEventListener('input', () => {
        phoneInput.value = phoneInput.value.replace(/[^0-9 ]/g, '');
      });
      phoneInput.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') sendCode(phoneInput.value);
      });
    }
  }

  /* تسجيل الدخول مطلوب عشان تكملي الطلب */
  function isSignedIn() { return !!currentUser; }

  bind();
  init(); /* لو الإعدادات موجودة، يجهز من بدري */
  if (window.RAZMERA_AUTH_STANDALONE) {
    /* لينك الرجوع من واتساب: login.html?wa=الكود، يفتح شاشة الانتظار ويكمل التسجيل فورًا */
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

  return { isSignedIn, sendCode, signInWithGoogle, signOut };
})();
