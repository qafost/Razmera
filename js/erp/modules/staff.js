/* وحدة: staff (الموظفين والأدوار). المالك بس. staff/{email-lowercase} = {name, role, active}. */
ERP.register({
  id: 'staff', title: 'الموظفين', perm: 'staff', rail: { label: 'موظفين', icon: 'users', order: 80 },
  render(root) {
    const U = ERP.ui;
    root.innerHTML = '<div class="m-staff erp-page"><h2 class="erp-h">الموظفين والصلاحيات</h2>' +
      '<div class="erp-card"><h3>إضافة موظف</h3><div class="erp-row">' +
      '<label>الاسم<input id="s-name"></label><label>إيميله<input id="s-email" type="email" dir="ltr"></label>' +
      '<label>الدور<select id="s-role">' + Object.entries(ERP.ROLES).filter(([k]) => k !== 'owner').map(([k, v]) => '<option value="' + k + '">' + v.label + '</option>').join('') + '</select></label>' +
      '<button class="erp-btn primary" id="s-add">إضافة</button></div>' +
      '<p class="erp-muted">الموظف يدخل بنفس الإيميل وكلمة مرور من شاشة الدخول. الكاشير يبيع بس. المخزن يشوف المخزون والمشتريات. المحاسب يشوف الحسابات والتقارير والتكلفة. التكلفة والربح للمالك والمحاسب بس.</p></div>' +
      '<div class="erp-card"><h3>الفريق</h3><table class="erp-table"><thead><tr><th>الاسم</th><th>الإيميل</th><th>الدور</th><th>الحالة</th><th></th></tr></thead><tbody id="s-rows"></tbody></table></div></div>';
    const load = async () => {
      const rows = await ERP.data.list('staff', { force: true });
      root.querySelector('#s-rows').innerHTML = rows.length ? rows.map(r => '<tr><td>' + U.esc(r.name) + '</td><td dir="ltr">' + U.esc(r.id) + '</td><td>' + (ERP.ROLES[r.role] ? ERP.ROLES[r.role].label : U.esc(r.role)) + '</td><td>' + '<span class="stf-st ' + (r.active === false ? 'off' : 'on') + '">' + (r.active === false ? 'موقوف' : 'شغال') + '</span>' + '</td><td><button class="erp-btn" data-t="' + U.esc(r.id) + '" data-a="' + (r.active === false ? 1 : 0) + '">' + (r.active === false ? 'تفعيل' : 'إيقاف') + '</button></td></tr>').join('') : '<tr><td colspan="5" class="erp-muted">لسه مفيش موظفين.</td></tr>';
    };
    root.querySelector('#s-add').onclick = async () => {
      const email = root.querySelector('#s-email').value.trim().toLowerCase(), name = root.querySelector('#s-name').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email) || !name) return U.toast('اكتب الاسم وإيميل صحيح');
      await ERP.data.save('staff', email, { name, role: root.querySelector('#s-role').value, active: true });
      root.querySelector('#s-email').value = ''; root.querySelector('#s-name').value = ''; U.toast('اتضاف'); load();
    };
    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      await ERP.data.save('staff', b.dataset.t, { active: b.dataset.a === '1' }); load();
    });
    load();
  }
});
