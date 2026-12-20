/* ============================================================
   RAZMERA — تطبيق سطح المكتب (Tauri)
   ------------------------------------------------------------
   - الواجهة جوّه التطبيق: ملفات erp.html/css/js/assets محزومة في الملف التنفيذي
     (مفيش أي طلب للموقع على الإنترنت)
   - قوائم native + نافذة نظام حقيقية + رقم إصدار وتحديث من جوه التطبيق
   - نفس واجهة RAZMERA_DESKTOP_API اللي شل الـ ERP بيعرفها
   ============================================================ */
pub mod updater;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

/* الصفحة خلصت تحميل (بيتيجي من حدث تحميل الصفحة في Tauri نفسه، مش من الجسر) */
static PAGE_READY: AtomicBool = AtomicBool::new(false);

/* سجل بسيط على الجهاز: ~/.local/share/Razmera/app.log — عشان أي مشكلة تبقى
   قابلة للتشخيص من غير ما المستخدم يفتح ترمنال */
fn logline(msg: &str) {
    println!("{msg}");
    let home = match std::env::var("HOME") {
        Ok(h) => h,
        Err(_) => return,
    };
    let dir = std::path::PathBuf::from(home).join(".local/share/Razmera");
    let _ = std::fs::create_dir_all(&dir);
    let file = dir.join("app.log");
    if let Ok(md) = std::fs::metadata(&file) {
        if md.len() > 512 * 1024 {
            let _ = std::fs::remove_file(&file);
        }
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&file) {
        use std::io::Write as _;
        let secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let _ = writeln!(f, "{secs} {msg}");
    }
}
/* قفل نسخة واحدة: مجلد ذري + PID. لو النسخة اللي مكتوبة حية، بنقفل النسخة الجديدة
   وبنكتب في اللوج. لو العملية ماتت (قفل قديم) بناخده. */
fn instance_lock() -> bool {
    let home = match std::env::var("HOME") {
        Ok(h) => h,
        Err(_) => return true,
    };
    let dir = std::path::PathBuf::from(home).join(".local/share/Razmera");
    let _ = std::fs::create_dir_all(&dir);
    let lock = dir.join("instance.lock");
    let pid = std::process::id();
    if std::fs::create_dir(&lock).is_ok() {
        let _ = std::fs::write(lock.join("pid"), pid.to_string());
        return true;
    }
    /* القفل موجود: نشوف صاحبه لسه حي؟ */
    let old = std::fs::read_to_string(lock.join("pid")).unwrap_or_default();
    let alive = old
        .trim()
        .parse::<u32>()
        .map(|p| std::path::Path::new(&format!("/proc/{p}")).exists())
        .unwrap_or(false);
    if alive {
        return false;
    }
    let _ = std::fs::remove_dir_all(&lock);
    if std::fs::create_dir(&lock).is_ok() {
        let _ = std::fs::write(lock.join("pid"), pid.to_string());
        return true;
    }
    true
}

fn release_lock() {
    if let Ok(home) = std::env::var("HOME") {
        let lock = std::path::PathBuf::from(home)
            .join(".local/share/Razmera")
            .join("instance.lock");
        let _ = std::fs::remove_dir_all(lock);
    }
}

use tauri::menu::{MenuBuilder, MenuItem, PredefinedMenuItem, SubmenuBuilder};
use tauri::ipc::CapabilityBuilder;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

/* مستوى التكبير الحالي (Tauri مبيديش getter، فبنحتفظ بيه هنا) */
static ZOOM: Mutex<f64> = Mutex::new(1.0);

const APP_TITLE: &str = "RAZMERA — إدارة المتجر";

#[tauri::command]
fn page_ready(origin: Option<String>) {
    PAGE_READY.store(true, Ordering::SeqCst);
    logline(&format!("[page] ready origin={}", origin.unwrap_or_default()));
}

#[tauri::command]
fn log_line(msg: String) {
    /* بنقص بالنص مش بالبايت عشان العربي مايتقطعش (قص بايت غلط = panic) */
    let m: String = msg.chars().take(300).collect();
    logline(&format!("[ui] {m}"));
}

#[tauri::command]
fn shell_ready() {
    logline("[shell] ready");
}

#[tauri::command]
fn app_info() -> serde_json::Value {
    serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "runtime": "tauri",
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "flavor": "deb",
        "offline": true
    })
}

#[tauri::command]
fn print_current(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window("main") {
        Some(w) => w.eval("window.print()").map_err(|e| e.to_string()),
        None => Err("no-window".into()),
    }
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("scheme مرفوض".into());
    }
    std::process::Command::new("xdg-open")
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn about_dialog(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window("main") {
        Some(w) => w
            .eval("window.__rzAbout && window.__rzAbout()")
            .map_err(|e| e.to_string()),
        None => Err("no-window".into()),
    }
}

#[tauri::command]
fn update_status() -> updater::Status {
    updater::current()
}

#[tauri::command]
fn update_check(app: AppHandle) -> updater::Status {
    let a = app.clone();
    std::thread::spawn(move || {
        updater::check_and_download(Some(a));
    });
    updater::current()
}

#[tauri::command]
fn update_install(app: AppHandle) -> updater::Status {
    let a = app.clone();
    std::thread::spawn(move || {
        let st = updater::install(Some(a.clone()));
        if st.state == "installed" {
            /* dpkg استبدل الملف التنفيذي — نفتح التطبيق من جديد على النسخة الجديدة */
            std::thread::sleep(std::time::Duration::from_millis(1400));
            a.restart();
        }
    });
    updater::current()
}

#[tauri::command]
fn update_open(app: AppHandle) -> Result<(), String> {
    let st = updater::current();
    let _ = st;
    let path = std::env::temp_dir();
    let deb = std::fs::read_dir(&path)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "deb").unwrap_or(false))
        .max_by_key(|p| std::fs::metadata(p).and_then(|m| m.modified()).ok());
    match deb {
        Some(p) => {
            std::process::Command::new("xdg-open")
                .arg(&p)
                .spawn()
                .map(|_| ())
                .map_err(|e| e.to_string())?;
            let _ = app.emit("update:status", updater::current());
            Ok(())
        }
        None => Err("مفيش ملف تثبيت متنزّل".into()),
    }
}

fn build_menu(app: &AppHandle) -> tauri::Result<()> {
    let file = SubmenuBuilder::new(app, "ملف")
        .item(&MenuItem::with_id(app, "new-sale", "فاتورة جديدة", true, Some("CmdOrCtrl+N"))?)
        .item(&MenuItem::with_id(app, "new-purchase", "فاتورة مشتريات", true, Some("CmdOrCtrl+Shift+N"))?)
        .separator()
        .item(&MenuItem::with_id(app, "print", "طباعة / حفظ PDF…", true, Some("CmdOrCtrl+P"))?)
        .separator()
        .item(&MenuItem::with_id(app, "quit", "خروج", true, Some("CmdOrCtrl+Q"))?)
        .build()?;

    let edit = SubmenuBuilder::new(app, "تعديل")
        .item(&PredefinedMenuItem::undo(app, Some("تراجع"))?)
        .item(&PredefinedMenuItem::redo(app, Some("إعادة"))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, Some("قص"))?)
        .item(&PredefinedMenuItem::copy(app, Some("نسخ"))?)
        .item(&PredefinedMenuItem::paste(app, Some("لصق"))?)
        .item(&PredefinedMenuItem::select_all(app, Some("تحديد الكل"))?)
        .build()?;

    let view = SubmenuBuilder::new(app, "عرض")
        .item(&MenuItem::with_id(app, "zoom-in", "تكبير", true, None::<&str>)?)
        .item(&MenuItem::with_id(app, "zoom-out", "تصغير", true, None::<&str>)?)
        .item(&MenuItem::with_id(app, "zoom-reset", "الحجم الطبيعي", true, None::<&str>)?)
        .separator()
        .item(&MenuItem::with_id(app, "fullscreen", "شاشة كاملة", true, Some("F11"))?)
        .item(&MenuItem::with_id(app, "reload", "إعادة تحميل", true, Some("CmdOrCtrl+R"))?)
        .build()?;

    let help = SubmenuBuilder::new(app, "مساعدة")
        .item(&MenuItem::with_id(app, "shortcuts", "اختصارات الكيبورد (F1)", true, Some("F1"))?)
        .item(&MenuItem::with_id(app, "update", "التحقق من التحديثات…", true, None::<&str>)?)
        .separator()
        .item(&MenuItem::with_id(app, "about", format!("عن التطبيق — الإصدار {}", env!("CARGO_PKG_VERSION")), true, None::<&str>)?)
        .build()?;

    let menu = MenuBuilder::new(app)
        .item(&file)
        .item(&edit)
        .item(&view)
        .item(&help)
        .build()?;
    app.set_menu(menu)?;

    app.on_menu_event(move |handle: &AppHandle, event| {
        let id = event.id().0.as_str().to_string();
        let win = handle.get_webview_window("main");
        match id.as_str() {
            "new-sale" | "new-purchase" => {
                let _ = handle.emit("menu", id);
            }
            "shortcuts" => {
                let _ = handle.emit("menu", "shortcuts");
            }
            "print" => {
                if let Some(w) = win {
                    let _ = w.eval("window.print()");
                }
            }
            "about" => {
                if let Some(w) = win {
                    let _ = w.eval("window.__rzAbout && window.__rzAbout()");
                }
            }
            "update" => {
                let _ = handle.emit("update:status", updater::current());
                let a = handle.clone();
                std::thread::spawn(move || {
                    updater::check_and_download(Some(a));
                });
            }
            "reload" => {
                if let Some(w) = win {
                    let _ = w.eval("location.reload()");
                }
            }
            "zoom-in" | "zoom-out" | "zoom-reset" => {
                if let Some(w) = win {
                    let mut cur = *ZOOM.lock().unwrap_or_else(|e| e.into_inner());
                    cur = match id.as_str() {
                        "zoom-in" => (cur + 0.1).min(2.0),
                        "zoom-out" => (cur - 0.1).max(0.6),
                        _ => 1.0,
                    };
                    *ZOOM.lock().unwrap_or_else(|e| e.into_inner()) = cur;
                    let _ = w.set_zoom(cur);
                }
            }
            "fullscreen" => {
                if let Some(w) = win {
                    let fs = w.is_fullscreen().unwrap_or(false);
                    let _ = w.set_fullscreen(!fs);
                }
            }
            "quit" => {
                handle.exit(0);
            }
            _ => {}
        }
    });

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    /* أي panic في أي خيط بيتسجل وبيوقف الخيط بس — التطبيق بيفضل شغال.
       (قبل كده كان panic = abort، فأي خطأ في خيط التحديث كان بيقفل التطبيق فجأة) */
    std::panic::set_hook(Box::new(|info| {
        logline(&format!("[panic] {info}"));
    }));

    /* WebKit على لينكس بيقع مع كارت الشاشة في بعض الأجهزة (خصوصًا NVIDIA) بسبب
       مسار DMA-BUF. القاعدة دي بتشيل أشهر سبب لانهيار نافذة التطبيق. تقدر تلغيها
       بمتغير بيئة لو الجهاز بيشتغل تمام بدونها. */
    if std::env::var("WEBKIT_DISABLE_DMABUF_RENDERER").is_err() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        logline("[app] WEBKIT_DISABLE_DMABUF_RENDERER=1 (استقرار الرسم على لينكس)");
    }

    if !instance_lock() {
        logline("[app] another instance is already running — exiting");
        return;
    }

    /* الواجهة بتتقدّم من سيرفر محلي جوّه التطبيق (127.0.0.1) بدل بروتوكول مخصّص:
       كده الصفحة ليها origin عادي (http)، وFirebase Auth وFirestore بيشتغلوا
       عادي (IndexedDB متاح) — والملفات نفسها محزومة في التطبيق ومفيش أي نت مطلوب. */
    let mut port = 0u16;
    for _ in 0..6 {
        let p = portpicker::pick_unused_port().unwrap_or(0);
        if p != 0 && std::net::TcpListener::bind(("127.0.0.1", p)).is_ok() {
            port = p;
            break;
        }
    }
    let server_ok = port != 0;
    if !server_ok {
        port = 1420;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_localhost::Builder::new(port).host("127.0.0.1").build())
        .setup(move |app| {
            let (url, using_server) = if server_ok {
                let u: Url = format!("http://127.0.0.1:{port}/erp.html").parse()?;
                app.add_capability(
                    CapabilityBuilder::new("localhost")
                        .remote(format!("http://127.0.0.1:{port}"))
                        .window("main")
                        .permission("core:default"),
                )?;
                (WebviewUrl::External(u), true)
            } else {
                logline("[app] local server unavailable — opening the bundled copy");
                (WebviewUrl::App("erp.html".into()), false)
            };

            let _win = WebviewWindowBuilder::new(app, "main", url)
                .title(APP_TITLE)
                .inner_size(1366.0, 820.0)
                .min_inner_size(900.0, 600.0)
                .center()
                .on_page_load(|_w, payload| match payload.event() {
                    PageLoadEvent::Started => logline(&format!("[page] load started {}", payload.url())),
                    PageLoadEvent::Finished => {
                        PAGE_READY.store(true, Ordering::SeqCst);
                        logline(&format!("[page] load finished {}", payload.url()));
                    }
                })
                .build()?;

            /* لو الصفحة نفسها مفتحتش خلال ٣٠ ثانية (السيرفر المحلي فشل مثلًا)
               بنوّديها لصفحة خطأ عربية مدمجة، وفيها المنفذ وإعادة محاولة حقيقية.
               العلامة دي بتيجي من Tauri نفسه (انتهاء تحميل الصفحة) مش من الجسر،
               فصفحة فتحت فعلًا ماينفعش تتستبدل بالغلط. */
            if using_server {
                let h = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(30));
                    if !PAGE_READY.load(Ordering::SeqCst) {
                        logline("[app] page never finished loading — showing the bundled error page");
                        /* أي لمسة للنافذة لازم تكون على الخيط الرئيسي (GTK) */
                        let target = format!(
                            "tauri://localhost/error.html?port={port}&ver={}",
                            env!("CARGO_PKG_VERSION")
                        );
                        let h2 = h.clone();
                        let _ = h.run_on_main_thread(move || {
                            if let Some(w) = h2.get_webview_window("main") {
                                if let Ok(u) = target.parse::<Url>() {
                                    let _ = w.navigate(u);
                                }
                            }
                        });
                    }
                });
            }

            let handle = app.handle().clone();
            let _ = build_menu(&handle);
            logline(&format!(
                "[app] start {} port={} server={} page={:?} manifest={:?}",
                env!("CARGO_PKG_VERSION"),
                port,
                server_ok,
                std::env::var("RAZMERA_START_PAGE").ok(),
                std::env::var("RAZMERA_UPDATE_MANIFEST").ok()
            ));
            /* فحص التحديثات: بعد ٨ ثواني من الفتح وبعدها كل نص ساعة */
            {
                let a = handle.clone();
                let delay = std::env::var("RAZMERA_UPDATE_DELAY_SECS")
                    .ok()
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(8);
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(delay));
                    loop {
                        updater::check_and_download(Some(a.clone()));
                        std::thread::sleep(std::time::Duration::from_secs(30 * 60));
                    }
                });
            }
            if let Some(w) = app.get_webview_window("main") {
                /* صفحة بداية مخصّصة (اختبار/عرض تجريبي): RAZMERA_START_PAGE=erp.html?demo */
                if let Ok(page) = std::env::var("RAZMERA_START_PAGE") {
                    if !page.trim().is_empty() {
                        let _ = w.eval(format!("location.replace({})", serde_json::to_string(&page)?));
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            print_current,
            open_external,
            about_dialog,
            update_status,
            update_check,
            update_install,
            update_open,
            page_ready,
            shell_ready,
            log_line
        ])
        .run(tauri::generate_context!())
        .expect("error while running RAZMERA");
    release_lock();
}
