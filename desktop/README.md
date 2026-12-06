# RAZMERA — تطبيق لينكس (Electron)

نسخة سطح المكتب من نظام إدارة المتجر. نفس الواجهة بالحرف، بس بتشتغل كتطبيق على الجهاز.

## إيه اللي بيعمله

| الحاجة | إزاي |
|---|---|
| يفتح من غير نت | كل الملفات جوّه التطبيق: `dist/` فيها erp.html + css + js + الخطوط + Firebase SDK محلي |
| الكتابة وقت انقطاع النت | Firestore بيحفظ الكتابة في كاش المتصفح الداخلي ويرفعها أول ما النت يرجع |
| قوائم native | ملف / تعديل / عرض / مساعدة (طباعة، حفظ PDF، تصدير، تكبير، شاشة كاملة) |
| طباعة | `Ctrl+P` من القائمة → طابعة الجهاز مباشرة، من غير نافذة متصفح |
| PDF | `Ctrl+Shift+P` → بيحفظ PDF على الجهاز |
| Excel/CSV | `Ctrl+E` → بيحفظ CSV بترميز يفتح عربي صح |
| حجم ومكان النافذة | بيتحفظوا في `~/.config/razmera-desktop/window-state.json` |
| تحديث تلقائي | من GitHub Releases (`electron-updater`)، بيسأل قبل ما يحدّث |

## الملفات

```
desktop/
├── main.js            عملية Electron: النافذة، القوائم، الطباعة، التصدير، التحديث
├── preload.js         الجسر الآمن (window.RAZMERA_DESKTOP_API)
├── prepare-dist.mjs   بيجهّز dist/: نسخ الملفات + تنزيل الخطوط وSDK محليًا
├── package.json       التبعيات + إعدادات البناء (deb + AppImage)
├── build/icon.png     أيقونة التطبيق
└── dist/              ناتج prepare-dist (مش بيتحفظ في الريبو)
```

## أوامر

```bash
cd desktop
npm install
npm start        # تجربة محلية
npm run build    # يطلع deb + AppImage في desktop/release/
npm run release  # يبني ويرفع على GitHub Releases
```

## ملاحظات

- **أول نسخة unsigned**: لينكس مش هيقفله زي ويندوز، بس بعض التوزيعات هتطلع تحذير «من مصدر غير موثوق» لما تفتح الـAppImage. الحل: `chmod +x Razmera-*.AppImage` ثم التشغيل، أو تثبيت الـdeb بـ`sudo dpkg -i` — التحذير بيختفي بعد أول تثبيت.
- مفيش أي خدمة مدفوعة. البناء والتحديث من GitHub مجانًا.
- نفس الأصول اللي على الموقع، فالتحديث هنا بيتم من إصدار GitHub مش من الصفحة.
