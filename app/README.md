# RAZMERA — التطبيق الحقيقي (Tauri)

تطبيق سطح المكتب لإدارة متجر RAZMERA. الواجهة جوّاه: نفس ملفات الـ ERP
(`erp.html` + `css` + `js` + `assets`) بتتحزم في الملف التنفيذي وقت البناء،
فالتطبيق بيفتح ويشتغل من غير أي اتصال بالموقع أو بالإنترنت.

## إيه اللي جوه

- **الواجهة**: `prepare-ui.mjs` بينسخ ملفات الـ ERP من جذر الريبو لمجلد `ui/`
  (مش بيتعدّل في الأصل)، وينزّل Firebase SDK والخطوط محليًا، ويحوّل كل رابط
  gstatic لمسار جوّه التطبيق، ويحقن `bridge/desktop-bridge.js`.
- **الجسر**: `window.RAZMERA_DESKTOP_API` — نفس الواجهة اللي شل الـ ERP بيعرفها
  (الإصدار، الطباعة، التحديثات، أوامر القوائم).
- **قوائم native**: ملف / تعديل / عرض / مساعدة (فاتورة جديدة، طباعة، تكبير، شاشة كاملة…).
- **البيانات أوفلاين**: الـ ERP بيستخدم Firestore بـ persistentLocalCache (40MB في
  المتصفح جوّه التطبيق): القراءة من الكاش، والكتابة بتتسجل محليًا وبتترفع لما النت يرجع.
- **التحديثات**: `src-tauri/src/updater.rs` — بيقرأ بيان تحديث موقّع (ed25519) من
  إصدارات GitHub `app-v*`، بيتحقق من التوقيع والبصمة، بينزّل الـ deb ويثبّته بـ dpkg
  (`pkexec` بيسأل كلمة السر مرة واحدة). نفس المسار بيشتغل من غير واجهة: `razmera --update-now`.

## البناء

```bash
cd app
npm install
node prepare-ui.mjs
npx tauri build --bundles deb      # يطلع app/src-tauri/target/release/bundle/deb/*.deb
```

البناء الحقيقي في GitHub Actions: `.github/workflows/app.yml` — بيبني، بيختبر
(تثبيت + تشغيل من غير شبكة + تحديث ذاتي)، وبينشر إصدار `app-v<version>`.

## زيادة الإصدار

`src-tauri/tauri.conf.json` و`src-tauri/Cargo.toml` و`package.json` لازم يكونوا نفس الرقم.
