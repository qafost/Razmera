// ============================================================
// RAZMERA desktop shell (Tauri 2)
// - التطبيق بيفتح erp.html من الملفات المحلية (dist) فبيشتغل من غير نت
// - الدخول بحساب Google بيتم في المتصفح العادي (جوجل بتمنع الـ OAuth جوه webview)
//   الصفحة desktop-login.html بترجع التوكن على 127.0.0.1:PORT والتطبيق بيستقبله
// ============================================================
use std::io::{Read, Write};
use std::net::TcpListener;
use tauri::Emitter;

const LOGIN_PAGE: &str = "https://qafost.github.io/Razmera/desktop-login.html";

#[derive(serde::Serialize, Clone)]
struct LoginTokens {
    id_token: String,
    access_token: String,
    error: String,
}

fn url_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        if b[i] == b'+' {
            out.push(b' ');
        } else {
            out.push(b[i]);
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn param(query: &str, key: &str) -> Option<String> {
    for pair in query.split('&') {
        let mut it = pair.splitn(2, '=');
        if it.next() == Some(key) {
            return Some(url_decode(it.next().unwrap_or("")));
        }
    }
    None
}

const CORS: &str = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nAccess-Control-Allow-Private-Network: true\r\n";

const DONE_HTML: &str = "<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><title>RAZMERA</title><body style=\"font-family:system-ui,sans-serif;text-align:center;padding:48px;background:#f6f3ec;color:#221f1b\"><h2 style=\"font-weight:600\">تم الدخول ✓</h2><p>ارجع لتطبيق رازميرا، هيكمل لوحده.</p></body></html>";

/// بيفتح المتصفح على صفحة الدخول ويرجّع البورت اللي بيستنى عليه
#[tauri::command]
fn start_login(app: tauri::AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let url = format!("{}?port={}", LOGIN_PAGE, port);
    let opened = std::process::Command::new("xdg-open").arg(&url).spawn();
    if opened.is_err() {
        let _ = std::process::Command::new("gio").arg("open").arg(&url).spawn();
    }
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let mut stream = match stream {
                Ok(s) => s,
                Err(_) => break,
            };
            let mut buf = [0u8; 8192];
            let n = match stream.read(&mut buf) {
                Ok(0) => continue,
                Ok(n) => n,
                Err(_) => continue,
            };
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let first = req.lines().next().unwrap_or("");
            if first.starts_with("OPTIONS") {
                let _ = stream.write_all(
                    format!("HTTP/1.1 204 No Content\r\n{}Content-Length: 0\r\nConnection: close\r\n\r\n", CORS)
                        .as_bytes(),
                );
                continue;
            }
            let path = first.split_whitespace().nth(1).unwrap_or("/");
            let query = path.splitn(2, '?').nth(1).unwrap_or("");
            let id_token = param(query, "idToken").unwrap_or_default();
            let access_token = param(query, "accessToken").unwrap_or_default();
            let error = param(query, "error").unwrap_or_default();
            let body = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n{}Content-Length: {}\r\nConnection: close\r\n\r\n{}",
                CORS,
                DONE_HTML.len(),
                DONE_HTML
            );
            let _ = stream.write_all(body.as_bytes());
            let _ = stream.flush();
            let _ = app.emit(
                "login-token",
                LoginTokens {
                    id_token,
                    access_token,
                    error,
                },
            );
            break;
        }
    });
    Ok(port)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![start_login])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
