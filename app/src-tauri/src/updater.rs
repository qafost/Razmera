/* ============================================================
   RAZMERA — التحديثات الفورية (Tauri)
   ------------------------------------------------------------
   - بيسأل GitHub Releases عن آخر إصدار موسوم app-v*
   - بينزّل update-manifest.json و update-manifest.sig
   - بيتأكد من توقيع ed25519 (المفتاح العام جوّه التطبيق)
   - بينزّل ملف .deb ويتحقق من sha256 قبل التثبيت
   - بيثبّت بـ dpkg (pkexec بيسأل كلمة السر مرة واحدة على سطح المكتب)
   - نفس المنطق بيشتغل من غير واجهة: razmera --update-now
   ============================================================ */
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

/* المفتاح العام اللي بيوقّع بيه بيان التحديث (نفس مفتاح نسخة سطح المكتب السابقة).
   المفتاح الخاص مش في الريبو: بيتحفظ في GitHub Actions secret. */
pub const PUBKEY_B64: &str = "MCowBQYDK2VwAyEAXD9VfVKcNtE1DnN+qJq1lhCFrE79Wt/5tvDG4lv/BHs=";
const OWNER: &str = "qafost";
const REPO: &str = "Razmera";
const TAG_PREFIX: &str = "app-v";

#[derive(Clone, Serialize)]
pub struct Status {
    pub state: String,
    pub version: String,
    pub latest: Option<String>,
    pub percent: u8,
    pub flavor: String,
    pub message: Option<String>,
}

impl Status {
    fn new() -> Self {
        Status {
            state: "idle".into(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            latest: None,
            percent: 0,
            flavor: "deb".into(),
            message: None,
        }
    }
}

static STATE: OnceLock<Mutex<Status>> = OnceLock::new();
static READY_FILE: OnceLock<Mutex<Option<PathBuf>>> = OnceLock::new();
static BUSY: OnceLock<Mutex<bool>> = OnceLock::new();

fn state() -> &'static Mutex<Status> {
    STATE.get_or_init(|| Mutex::new(Status::new()))
}
fn ready_file() -> &'static Mutex<Option<PathBuf>> {
    READY_FILE.get_or_init(|| Mutex::new(None))
}
fn busy() -> &'static Mutex<bool> {
    BUSY.get_or_init(|| Mutex::new(false))
}

pub fn current() -> Status {
    state().lock().map(|s| s.clone()).unwrap_or_else(|_| Status::new())
}

fn set(app: &Option<AppHandle>, st: Status) {
    println!("[update] {} {:?} {}", st.state, st.latest, st.message.clone().unwrap_or_default());
    if let Ok(mut g) = state().lock() {
        *g = st.clone();
    }
    if let Some(a) = app {
        let _ = a.emit("update:status", &st);
    }
}

/* ---------- بيان التحديث ---------- */
#[derive(Deserialize)]
struct Manifest {
    version: String,
    files: Vec<ManifestFile>,
}
#[derive(Deserialize)]
struct ManifestFile {
    name: String,
    sha256: String,
    size: u64,
}

enum Source {
    Url(String),
    Path(PathBuf),
    GitHub,
}

fn source() -> Source {
    match std::env::var("RAZMERA_UPDATE_MANIFEST") {
        Ok(v) if v.starts_with("http://") || v.starts_with("https://") => Source::Url(v),
        Ok(v) if !v.trim().is_empty() => Source::Path(PathBuf::from(v)),
        _ => Source::GitHub,
    }
}

fn client() -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .user_agent(format!("RAZMERA-App/{}", env!("CARGO_PKG_VERSION")))
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("http: {e}"))
}

fn get_bytes(url: &str) -> Result<Vec<u8>, String> {
    let res = client()?
        .get(url)
        .header("Accept", "application/vnd.github+json, application/octet-stream")
        .send()
        .map_err(|e| format!("net: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("http {}", res.status()));
    }
    Ok(res.bytes().map_err(|e| format!("read: {e}"))?.to_vec())
}

/* آخر إصدار موسوم app-v* على GitHub + روابط ملفات البيان */
fn github_manifest() -> Result<(Vec<u8>, String), String> {
    let body = get_bytes(&format!(
        "https://api.github.com/repos/{OWNER}/{REPO}/releases?per_page=40"
    ))?;
    let arr: Vec<serde_json::Value> = serde_json::from_slice(&body).map_err(|e| format!("json: {e}"))?;
    let mut best: Option<(Vec<u32>, String, &serde_json::Value)> = None;
    for r in &arr {
        let tag = match r["tag_name"].as_str() {
            Some(t) => t,
            None => continue,
        };
        if !tag.starts_with(TAG_PREFIX) || r["draft"].as_bool().unwrap_or(false) {
            continue;
        }
        let v = tag[TAG_PREFIX.len()..].to_string();
        let key = parse_ver(&v);
        let better = match &best {
            None => true,
            Some((k, _, _)) => key > *k,
        };
        if better {
            best = Some((key, v, r));
        }
    }
    let (_, ver, rel) = best.ok_or_else(|| "مفيش إصدار تطبيق منشور".to_string())?;
    let assets = rel["assets"].as_array().cloned().unwrap_or_default();
    let find = |name: &str| {
        assets
            .iter()
            .find(|a| a["name"].as_str() == Some(name))
            .and_then(|a| a["browser_download_url"].as_str().map(|s| s.to_string()))
    };
    let m_url = find("update-manifest.json").ok_or_else(|| format!("إصدار {ver} من غير بيان تحديث"))?;
    let s_url = find("update-manifest.sig").ok_or_else(|| format!("إصدار {ver} من غير توقيع"))?;
    Ok((get_bytes(&m_url)?, String::from_utf8_lossy(&get_bytes(&s_url)?).to_string()))
}

fn read_manifest() -> Result<(Vec<u8>, String), String> {
    match source() {
        Source::Url(u) => {
            let m = get_bytes(&u)?;
            let sig_url = if u.ends_with("update-manifest.json") {
                u.replace("update-manifest.json", "update-manifest.sig")
            } else {
                format!("{u}.sig")
            };
            Ok((m, String::from_utf8_lossy(&get_bytes(&sig_url)?).to_string()))
        }
        Source::Path(p) => {
            let m = std::fs::read(&p).map_err(|e| format!("manifest: {e}"))?;
            let mut sp = p.clone();
            sp.set_file_name("update-manifest.sig");
            let sig = std::fs::read_to_string(&sp).map_err(|e| format!("signature: {e}"))?;
            Ok((m, sig))
        }
        Source::GitHub => github_manifest(),
    }
}

/* ---------- التحقق من التوقيع ---------- */
fn verify(manifest: &[u8], sig_b64: &str) -> Result<(), String> {
    use base64::Engine;
    use ed25519_dalek::{Signature, Verifier, VerifyingKey};
    let eng = base64::engine::general_purpose::STANDARD;
    let der = eng.decode(PUBKEY_B64.trim()).map_err(|e| format!("pubkey: {e}"))?;
    if der.len() < 32 {
        return Err("pubkey قصير".into());
    }
    let mut kb = [0u8; 32];
    kb.copy_from_slice(&der[der.len() - 32..]);
    let vk = VerifyingKey::from_bytes(&kb).map_err(|e| format!("pubkey: {e}"))?;
    let sb = eng.decode(sig_b64.trim()).map_err(|e| format!("sig: {e}"))?;
    let sig = Signature::from_slice(&sb).map_err(|e| format!("sig: {e}"))?;
    vk.verify(manifest, &sig).map_err(|_| "التوقيع مش مطابق — التحديث مرفوض".to_string())
}

fn parse_ver(v: &str) -> Vec<u32> {
    let mut out = Vec::new();
    for p in v.trim().trim_start_matches('v').split(['.', '-', '+']).take(3) {
        out.push(p.parse::<u32>().unwrap_or(0));
    }
    while out.len() < 3 {
        out.push(0);
    }
    out
}

/* ---------- التنزيل ---------- */
fn download(url: &str, dest: &Path, app: &Option<AppHandle>, latest: &str) -> Result<String, String> {
    let mut res = client()?
        .get(url)
        .header("Accept", "application/octet-stream")
        .send()
        .map_err(|e| format!("net: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("http {}", res.status()));
    }
    let total = res.content_length().unwrap_or(0);
    let mut f = std::fs::File::create(dest).map_err(|e| format!("file: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    let mut done: u64 = 0;
    let mut last_pct = 255u8;
    loop {
        let n = res.read(&mut buf).map_err(|e| format!("read: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        f.write_all(&buf[..n]).map_err(|e| format!("write: {e}"))?;
        done += n as u64;
        if total > 0 {
            let pct = ((done * 100) / total).min(100) as u8;
            if pct / 5 != last_pct / 5 {
                last_pct = pct;
                let mut st = current();
                st.state = "downloading".into();
                st.latest = Some(latest.to_string());
                st.percent = pct;
                set(app, st);
            }
        }
    }
    f.flush().ok();
    Ok(format!("{:x}", hasher.finalize()))
}

/* ---------- التثبيت ---------- */
fn run_elevated(args: &[&str]) -> Result<(), String> {
    let mut last = String::from("مفيش أداة تثبيت متاحة");
    let tries: Vec<(&str, Vec<&str>)> = vec![
        ("sudo", {
            let mut v = vec!["-n"];
            v.extend_from_slice(args);
            v
        }),
        ("pkexec", args.to_vec()),
        (args[0], args[1..].to_vec()),
    ];
    for (prog, a) in tries {
        match Command::new(prog).args(&a).status() {
            Ok(st) if st.success() => return Ok(()),
            Ok(st) => last = format!("{prog}: كود {}", st.code().unwrap_or(-1)),
            Err(e) => last = format!("{prog}: {e}"),
        }
    }
    Err(last)
}

fn install_deb(path: &Path) -> Result<(), String> {
    let p = path.to_string_lossy().to_string();
    if let Err(first) = run_elevated(&["dpkg", "-i", p.as_str()]) {
        /* لو فيه اعتماديات ناقصة، apt-get بيجيبها */
        run_elevated(&["apt-get", "install", "-y", "--allow-downgrades", p.as_str()])
            .map_err(|e| format!("{first} / {e}"))?;
    }
    Ok(())
}

/* ---------- الخطوات ---------- */
pub fn check_and_download(app: Option<AppHandle>) -> Status {
    {
        let mut b = match busy().lock() {
            Ok(b) => b,
            Err(_) => return current(),
        };
        if *b {
            return current();
        }
        *b = true;
    }
    let result = check_inner(&app);
    if let Ok(mut b) = busy().lock() {
        *b = false;
    }
    result
}

fn check_inner(app: &Option<AppHandle>) -> Status {
    let mut st = current();
    st.state = "checking".into();
    st.percent = 0;
    st.message = None;
    set(app, st);

    let (mbytes, sig) = match read_manifest() {
        Ok(x) => x,
        Err(e) => {
            let mut s = current();
            s.state = "error".into();
            s.message = Some(e);
            set(app, s.clone());
            return s;
        }
    };

    let mut s = current();
    s.state = "verifying".into();
    set(app, s);

    if let Err(e) = verify(&mbytes, &sig) {
        let mut s = current();
        s.state = "rejected".into();
        s.message = Some(e);
        set(app, s.clone());
        return s;
    }

    let man: Manifest = match serde_json::from_slice(&mbytes) {
        Ok(m) => m,
        Err(e) => {
            let mut s = current();
            s.state = "rejected".into();
            s.message = Some(format!("بيان مش مقروء: {e}"));
            set(app, s.clone());
            return s;
        }
    };

    let cur = env!("CARGO_PKG_VERSION");
    if parse_ver(&man.version) <= parse_ver(cur) {
        let mut s = current();
        s.state = "current".into();
        s.latest = Some(man.version);
        set(app, s.clone());
        return s;
    }

    let file = match man.files.iter().find(|f| f.name.to_lowercase().ends_with(".deb")) {
        Some(f) => f,
        None => {
            let mut s = current();
            s.state = "error".into();
            s.message = Some("البيان مفيهوش ملف deb".into());
            set(app, s.clone());
            return s;
        }
    };

    let mut s = current();
    s.state = "available".into();
    s.latest = Some(man.version.clone());
    s.percent = 0;
    set(app, s);

    let url = match source() {
        Source::Url(u) => {
            let base = u.rsplit_once('/').map(|(b, _)| b.to_string()).unwrap_or(u);
            format!("{base}/{}", file.name)
        }
        Source::Path(p) => {
            let d = p.parent().map(|x| x.to_path_buf()).unwrap_or_default();
            d.join(&file.name).to_string_lossy().to_string()
        }
        Source::GitHub => {
            match github_asset_url(&man.version, &file.name) {
                Ok(u) => u,
                Err(e) => {
                    let mut s = current();
                    s.state = "error".into();
                    s.message = Some(e);
                    set(app, s.clone());
                    return s;
                }
            }
        }
    };

    let dest = std::env::temp_dir().join(&file.name);
    if url.starts_with("http") {
        match download(&url, &dest, app, &man.version) {
            Ok(sha) => {
                if !file.sha256.is_empty() && sha != file.sha256.to_lowercase() {
                    let mut s = current();
                    s.state = "rejected".into();
                    s.message = Some("بصمة الملف مش مطابقة — التحديث مرفوض".into());
                    set(app, s.clone());
                    return s;
                }
            }
            Err(e) => {
                let mut s = current();
                s.state = "error".into();
                s.message = Some(e);
                set(app, s.clone());
                return s;
            }
        }
    } else {
        /* مصدر محلي (اختبار): ننسخ الملف ونحسب البصمة */
        if let Err(e) = std::fs::copy(&url, &dest) {
            let mut s = current();
            s.state = "error".into();
            s.message = Some(format!("copy: {e}"));
            set(app, s.clone());
            return s;
        }
        let data = std::fs::read(&dest).unwrap_or_default();
        let sha = format!("{:x}", Sha256::digest(&data));
        if !file.sha256.is_empty() && sha != file.sha256.to_lowercase() {
            let mut s = current();
            s.state = "rejected".into();
            s.message = Some("بصمة الملف مش مطابقة — التحديث مرفوض".into());
            set(app, s.clone());
            return s;
        }
        if file.size > 0 && data.len() as u64 != file.size {
            let mut s = current();
            s.state = "rejected".into();
            s.message = Some("حجم الملف مش مطابق".into());
            set(app, s.clone());
            return s;
        }
    }

    if let Ok(mut r) = ready_file().lock() {
        *r = Some(dest);
    }
    let mut s = current();
    s.state = "ready".into();
    s.latest = Some(man.version);
    s.percent = 100;
    set(app, s.clone());
    s
}

fn github_asset_url(version: &str, name: &str) -> Result<String, String> {
    Ok(format!(
        "https://github.com/{OWNER}/{REPO}/releases/download/{TAG_PREFIX}{version}/{name}"
    ))
}

pub fn install(app: Option<AppHandle>) -> Status {
    let path = ready_file().lock().ok().and_then(|g| g.clone());
    let path = match path {
        Some(p) => p,
        None => {
            let mut s = current();
            s.state = "error".into();
            s.message = Some("مفيش تحديث متنزّل".into());
            set(&app, s.clone());
            return s;
        }
    };
    let mut s = current();
    s.state = "installing".into();
    set(&app, s);

    match install_deb(&path) {
        Ok(()) => {
            let mut s = current();
            s.state = "installed".into();
            s.percent = 100;
            set(&app, s.clone());
            s
        }
        Err(e) => {
            let mut s = current();
            s.state = "manual".into();
            s.message = Some(e);
            set(&app, s.clone());
            s
        }
    }
}

/* ---------- التشغيل من غير واجهة: razmera --update-now ---------- */
pub fn run_cli() -> i32 {
    println!("RAZMERA {} — بيدوّر على تحديث", env!("CARGO_PKG_VERSION"));
    let st = check_and_download(None);
    println!("state={} latest={:?}", st.state, st.latest);
    match st.state.as_str() {
        "current" => {
            println!("إنت على آخر نسخة");
            0
        }
        "ready" => {
            let st2 = install(None);
            println!("install={} {}", st2.state, st2.message.unwrap_or_default());
            if st2.state == "installed" {
                0
            } else {
                3
            }
        }
        _ => {
            println!("failed: {}", st.message.unwrap_or_default());
            1
        }
    }
}
