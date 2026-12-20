#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    /* رقم الإصدار من غير واجهة — بيستخدمه اختبار البناء والتحقق من التحديث */
    if args.iter().any(|a| a == "--version" || a == "-V") {
        println!(
            "RAZMERA {} ({}/{})",
            env!("CARGO_PKG_VERSION"),
            std::env::consts::OS,
            std::env::consts::ARCH
        );
        return;
    }
    /* تحديث من غير واجهة: بيدوّر وينزّل ويثبّت ويرجع بكود حالة */
    if args.iter().any(|a| a == "--update-now") {
        std::process::exit(razmera_lib::updater::run_cli());
    }
    razmera_lib::run()
}
