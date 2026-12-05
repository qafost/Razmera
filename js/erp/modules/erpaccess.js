/* ============================================================
   وحدة: erpaccess — الدخول والأمان
   المالك بيظبط هنا اسم مستخدم وكلمة مرور للـ ERP بنفسه.
   الحساب هو نفس حساب المالك (نفس الإيميل) وبنضيف عليه كلمة مرور،
   فالدخول بجوجل بيفضل شغال زي ما هو. مفيش كلمة مرور بتتحفظ عندنا.
   ============================================================ */
(function () {
  const U = ERP.ui, E = ERP.ui.esc;

  ERP.register({
    id: 'erpaccess', title: 'الدخول والأمان', perm: 'settings',
    rail: { label: 'الدخول والأمان', icon: 'lock', order: 28 },
    async render(root) {
      root.innerHTML = '<div class="m-erpaccess erp-page">' +
        '<div class="ac-top"><div class="ac-title"><h2>الدخول والأمان</h2>' +
          '<p class="erp-muted">اسم مستخدم وكلمة مرور تدخل بيهم من غير جوجل. الحساب هو نفسه، فكل حاجة زي ما هي.</p></div></div>' +
        '<div class="ac-grid">' +
          '<section class="ac-card" id="ac-login"></section>' +
          '<section class="ac-card" id="ac-info"></section>' +
        '</div></div>';

      const loginEl = root.querySelector('#ac-login');
      const infoEl = root.querySelector('#ac-info');
      let map = null;

      const user = (ERP._auth && ERP._auth.current && ERP._auth.current()) || null;
      const email = (user && user.email) || (ERP.user && ERP.user.email) || '';
      const hasPw = !!(user && (user.providerData || []).some(p => p.providerId === 'password'));
      try { map = (ERP._auth && ERP._auth.loginInfo) ? await ERP._auth.loginInfo() : null; } catch (e) { map = null; }

      {
        loginEl.innerHTML = '<h3>بيانات الدخول</h3>' +
          '<p class="ac-sub">هي دي اللي هتدخل بيها من شاشة القفل: اسم المستخدم + كلمة المرور.</p>' +
          '<label class="ac-f">اسم المستخدم<input id="ac-user" dir="ltr" autocomplete="off" spellcheck="false" value="' + E((map && map.username) || '') + '" placeholder="مثال: khaled"></label>' +
          '<p class="ac-hint">حروف إنجليزي وأرقام بس، من غير مسافات. ده اللي هتكتبه في خانة «اسم المستخدم».</p>' +
          '<label class="ac-f">كلمة المرور الجديدة<input id="ac-pw" type="password" dir="ltr" autocomplete="new-password" placeholder="' + (hasPw ? 'كلمة مرور جديدة (اتركها فاضية لو مش عايز تغيّرها)' : '٦ حروف على الأقل') + '"></label>' +
          '<label class="ac-f">تأكيد كلمة المرور<input id="ac-pw2" type="password" dir="ltr" autocomplete="new-password"></label>' +
          (hasPw ? '<label class="ac-f">كلمة المرور الحالية <small>(لو فايربيز طلب تأكيد)</small><input id="ac-pw0" type="password" dir="ltr" autocomplete="current-password"></label>' : '') +
          '<div class="ac-acts"><button class="erp-btn primary" id="ac-save">حفظ</button>' +
            '<span class="ac-msg" id="ac-msg"></span></div>';
      }

      infoEl.innerHTML = '<h3>الحساب</h3>' +
        '<ul class="ac-list">' +
          '<li><span>الإيميل</span><b dir="ltr">' + E(email || '—') + '</b></li>' +
          '<li><span>الدور</span><b>' + (ERP.user && ERP.user.role === 'owner' ? 'المالك' : E((ERP.user || {}).role || '—')) + '</b></li>' +
          '<li><span>كلمة المرور</span><b class="' + (hasPw ? 'ok' : 'off') + '">' + (hasPw ? 'مفعّلة' : 'لسه مش متظبطة') + '</b></li>' +
          '<li><span>الدخول بجوجل</span><b class="ok">شغال</b></li>' +
        '</ul>' +
        '<p class="ac-note">الدخول بجوجل بيفضل شغال لحد ما تقرر تشيله. مفيش كلمة مرور بتتخزن عندنا — فايربيز بس هي اللي شايلاها.</p>';

      const msg = root.querySelector('#ac-msg');
      const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'ac-msg' + (bad ? ' bad' : ' ok'); };
      root.querySelector('#ac-save').onclick = async () => {
        const un = (root.querySelector('#ac-user').value || '').trim();
        const pw = root.querySelector('#ac-pw').value || '';
        const pw2 = root.querySelector('#ac-pw2').value || '';
        const pw0El = root.querySelector('#ac-pw0');
        const pw0 = pw0El ? pw0El.value || '' : '';
        if (!/^[a-z0-9._-]{3,24}$/i.test(un)) return say('اسم المستخدم: ٣ حروف على الأقل، إنجليزي وأرقام و . _ - بس.', true);
        if (pw && pw.length < 6) return say('كلمة المرور قصيرة — ٦ حروف على الأقل.', true);
        if (pw && pw !== pw2) return say('كلمة المرور والتأكيد مش زي بعض.', true);
        if (ERP.demo) return say('وضع تجريبي — الحفظ مقفول هنا.', true);
        const btn = root.querySelector('#ac-save');
        btn.disabled = true; btn.textContent = 'بيحفظ…';
        try {
          if (pw) await ERP._auth.setPassword(pw0, pw);
          await ERP._auth.saveLogin({ username: un.toLowerCase(), email });
          say('اتحفظ. جرّب تدخل من شاشة القفل باسم المستخدم «' + un.toLowerCase() + '» وكلمة المرور.');
          setTimeout(() => this.render(root), 1200);
        } catch (e) {
          say((e && e.message) || 'الحفظ فشل', true);
        }
        btn.disabled = false; btn.textContent = 'حفظ';
      };
    }
  });
})();
