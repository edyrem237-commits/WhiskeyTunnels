use std::fs;
use std::io::{Cursor, Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

const BUNDLED_MAP: &str = include_str!("../../ui/versions.json");
const LOCK_JS: &str = include_str!("../../lock.js");
const LOCK_PATH: &str = "/__wt/lock.js";
const LOCK_TAG: &str = r#"<script src="/__wt/lock.js"></script>"#;

struct GameServer {
    server: Arc<tiny_http::Server>,
    port: u16,
}

struct AppState {
    map: Mutex<serde_json::Value>,
    game: Mutex<Option<GameServer>>,
}

#[derive(Clone, Serialize)]
struct Progress {
    stage: String,
    received: u64,
    total: u64,
}

fn skip_rel(n: &str) -> bool {
    let n = n.replace('\\', "/");
    let n = n.trim_start_matches('/');
    if n.starts_with("roblox/")
        || n.starts_with("tools/")
        || n.starts_with("docs/")
        || n.starts_with(".github/")
        || n.starts_with("node_modules/")
        || n.starts_with("site/")
        || n.starts_with("smoke-shots/")
        || n.starts_with("milestone-shots/")
        || n.starts_with("tools/launcher/")
    {
        return true;
    }
    if n.starts_with('.') || n.contains("/.") {
        return true;
    }
    if n.to_ascii_lowercase().ends_with(".md") {
        return true;
    }
    matches!(
        n,
        "package.json"
            | "package-lock.json"
            | "release.json"
            | "public.json"
            | "versions.json"
            | "eslint.config.js"
            | ".prettierrc.json"
            | ".gitignore"
            | ".prettierignore"
            | "editor.html"
            | "creator.html"
            | "dialogue.html"
            | "export.html"
            | "css/editor.css"
            | "css/creator.css"
            | "css/dialogue.css"
    ) || n.starts_with("tsconfig")
        || n.starts_with("CLAUDE")
        || n.starts_with("HANDOFF")
        || n.starts_with("types/")
        || n.starts_with("js/editor/")
        || n.starts_with("data/dialogue/")
}

fn mime(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "webmanifest" => "application/manifest+json",
        "png" => "image/png",
        "webp" => "image/webp",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "glb" => "model/gltf-binary",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wasm" => "application/wasm",
        _ => "application/octet-stream",
    }
}

fn inject_html(html: &str) -> String {
    if html.contains(LOCK_PATH) {
        return html.to_string();
    }
    let lower = html.to_ascii_lowercase();
    if let Some(i) = lower.find("<head") {
        if let Some(end) = html[i..].find('>') {
            let at = i + end + 1;
            return format!("{}{}{}", &html[..at], LOCK_TAG, &html[at..]);
        }
    }
    format!("{}{}", LOCK_TAG, html)
}

fn stamp_edition(js: &str) -> String {
    js.replace("var WT_EDITION = '__EDITION__';", "var WT_EDITION = 'public';")
        .replace(
            "if (WT_EDITION.startsWith('__')) WT_EDITION = 'local';",
            "if (WT_EDITION.startsWith('__')) WT_EDITION = 'public';",
        )
}

fn safe_join(root: &Path, rel: &str) -> Option<PathBuf> {
    let mut out = root.to_path_buf();
    for part in rel.replace('\\', "/").split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            return None;
        }
        out.push(part);
    }
    Some(out)
}

fn header(name: &[u8], value: &[u8]) -> tiny_http::Header {
    tiny_http::Header::from_bytes(name, value).expect("header")
}

fn respond(request: tiny_http::Request, status: u16, mime_type: &str, body: Vec<u8>) {
    let response = tiny_http::Response::from_data(body)
        .with_status_code(status)
        .with_header(header(b"Content-Type", mime_type.as_bytes()))
        .with_header(header(b"Cache-Control", b"no-store"));
    let _ = request.respond(response);
}

fn handle_request(request: tiny_http::Request, root: &Path) {
    let raw = request.url().split('?').next().unwrap_or("/").to_string();
    let decoded = urlencoding_lite(&raw);
    if decoded == LOCK_PATH {
        return respond(
            request,
            200,
            "text/javascript; charset=utf-8",
            LOCK_JS.as_bytes().to_vec(),
        );
    }
    if decoded == "/sw.js" {
        return respond(request, 404, "text/plain", b"not found".to_vec());
    }
    let rel = if decoded == "/" {
        "index.html"
    } else {
        decoded.trim_start_matches('/')
    };
    let Some(file) = safe_join(root, rel) else {
        return respond(request, 404, "text/plain", b"not found".to_vec());
    };
    if !file.is_file() {
        return respond(request, 404, "text/plain", b"not found".to_vec());
    }
    let mut body = match fs::read(&file) {
        Ok(b) => b,
        Err(_) => return respond(request, 404, "text/plain", b"not found".to_vec()),
    };
    let rel_n = rel.replace('\\', "/");
    if file.extension().and_then(|e| e.to_str()) == Some("html") {
        if let Ok(text) = String::from_utf8(body.clone()) {
            body = inject_html(&text).into_bytes();
        }
    }
    if rel_n == "js/edition.js" {
        if let Ok(text) = String::from_utf8(body.clone()) {
            body = stamp_edition(&text).into_bytes();
        }
    }
    respond(request, 200, mime(&file), body);
}

/// Enough for %20 in request paths; full RFC is unnecessary here.
fn urlencoding_lite(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let hex = &s[i + 1..i + 3];
            if let Ok(v) = u8::from_str_radix(hex, 16) {
                out.push(v as char);
                i += 3;
                continue;
            }
        }
        out.push(b[i] as char);
        i += 1;
    }
    out
}

fn cache_root() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("."));
    exe.parent().unwrap_or(Path::new(".")).join("cache")
}

fn version_dir(sha: &str) -> PathBuf {
    cache_root().join(sha)
}

fn is_ready(sha: &str) -> bool {
    let mark = version_dir(sha).join(".ready");
    fs::read_to_string(mark).ok().as_deref() == Some(sha)
}

async fn fetch_json(url: &str) -> Result<serde_json::Value, String> {
    let client = reqwest::Client::builder()
        .user_agent("WhiskeyTunnels-Launcher")
        .build()
        .map_err(|e| e.to_string())?;
    let text = client
        .get(url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

async fn download_zip(app: &tauri::AppHandle, repo: &str, sha: &str) -> Result<Vec<u8>, String> {
    let url = format!("https://codeload.github.com/{repo}/zip/{sha}");
    let client = reqwest::Client::builder()
        .user_agent("WhiskeyTunnels-Launcher")
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client
        .get(&url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| format!("download {url}: {e}"))?;
    let total = res.content_length().unwrap_or(0);
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&chunk);
        let _ = app.emit(
            "milestone-progress",
            Progress {
                stage: "download".into(),
                received: bytes.len() as u64,
                total,
            },
        );
    }
    Ok(bytes)
}

fn extract_zip(bytes: &[u8], dest: &Path, app: &tauri::AppHandle) -> Result<(), String> {
    if dest.exists() {
        fs::remove_dir_all(dest).map_err(|e| e.to_string())?;
    }
    fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| e.to_string())?;
    let total = archive.len() as u64;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(enclosed) = file.enclosed_name() else {
            continue;
        };
        let mut comps = enclosed.components();
        comps.next(); // WhiskeyTunnels-<sha>/
        let rel = comps.as_path();
        if rel.as_os_str().is_empty() {
            continue;
        }
        let rel_s = rel.to_string_lossy().replace('\\', "/");
        if skip_rel(&rel_s) || skip_rel(&(rel_s.clone() + "/")) {
            continue;
        }
        let out = dest.join(rel);
        if file.is_dir() {
            fs::create_dir_all(&out).map_err(|e| e.to_string())?;
            continue;
        }
        if let Some(parent) = out.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut dest_f = fs::File::create(&out).map_err(|e| e.to_string())?;
        let mut buf = Vec::new();
        file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        dest_f.write_all(&buf).map_err(|e| e.to_string())?;
        if i % 25 == 0 {
            let _ = app.emit(
                "milestone-progress",
                Progress {
                    stage: "extract".into(),
                    received: i as u64,
                    total,
                },
            );
        }
    }
    Ok(())
}

/// Origin is scheme + host + port. Beta N always uses 19000+N so a restart or a
/// shuffle of the version list keeps that build's localStorage and IndexedDB.
fn port_for_beta(beta: u32) -> u16 {
    19000u16.saturating_add(beta as u16)
}

fn bind_beta_port(beta: u32) -> Result<(TcpListener, u16), String> {
    let port = port_for_beta(beta);
    let mut last = None;
    for i in 0..20 {
        match TcpListener::bind(("127.0.0.1", port)) {
            Ok(listener) => return Ok((listener, port)),
            Err(e) => {
                last = Some(e);
                thread::sleep(Duration::from_millis(50 * (i + 1)));
            }
        }
    }
    Err(format!(
        "could not bind 127.0.0.1:{port} for Beta {beta} (that address is how this version keeps its saves): {}",
        last.map(|e| e.to_string()).unwrap_or_default()
    ))
}

fn start_server(root: PathBuf, beta: u32) -> Result<GameServer, String> {
    let (listener, port) = bind_beta_port(beta)?;
    let server = Arc::new(
        tiny_http::Server::from_listener(listener, None).map_err(|e| e.to_string())?,
    );
    let serving = server.clone();
    thread::spawn(move || {
        for request in serving.incoming_requests() {
            handle_request(request, &root);
        }
    });
    Ok(GameServer { server, port })
}

fn repo_from(map: &serde_json::Value) -> String {
    map.get("repo")
        .and_then(|v| v.as_str())
        .unwrap_or("edyrem237-commits/WhiskeyTunnels")
        .to_string()
}

#[tauri::command]
async fn load_versions(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let bundled: serde_json::Value =
        serde_json::from_str(BUNDLED_MAP).map_err(|e| e.to_string())?;
    let url = bundled
        .get("versionsUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let map = if url.is_empty() {
        bundled
    } else {
        match fetch_json(&url).await {
            Ok(live) if live.get("versions").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) => live,
            _ => bundled,
        }
    };
    *state.map.lock().map_err(|e| e.to_string())? = map.clone();
    Ok(map)
}

#[tauri::command]
async fn play_version(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    sha: String,
    beta: u32,
    title: String,
) -> Result<(), String> {
    if sha.len() < 7 {
        return Err("missing commit".into());
    }
    let repo = {
        let map = state.map.lock().map_err(|e| e.to_string())?;
        repo_from(&map)
    };
    if !is_ready(&sha) {
        let bytes = download_zip(&app, &repo, &sha).await?;
        let dest = version_dir(&sha);
        let app2 = app.clone();
        let sha2 = sha.clone();
        tokio::task::spawn_blocking(move || {
            extract_zip(&bytes, &dest, &app2)?;
            fs::write(dest.join(".ready"), sha2).map_err(|e| e.to_string())?;
            Ok::<_, String>(())
        })
        .await
        .map_err(|e| e.to_string())??;
    }
    let _ = app.emit(
        "milestone-progress",
        Progress {
            stage: "done".into(),
            received: 1,
            total: 1,
        },
    );

    if let Ok(mut g) = state.game.lock() {
        if let Some(old) = g.take() {
            old.server.unblock();
        }
    }
    if let Some(w) = app.get_webview_window("game") {
        let _ = w.close();
    }

    let root = version_dir(&sha);
    let game = start_server(root, beta)?;
    let port = game.port;
    *state.game.lock().map_err(|e| e.to_string())? = Some(game);

    let url = format!("http://127.0.0.1:{port}/")
        .parse::<url::Url>()
        .map_err(|e| e.to_string())?;
    let win_title = if title.is_empty() {
        format!("Whiskey Tunnels — Beta {beta}")
    } else {
        format!("Whiskey Tunnels — Beta {beta} · {title}")
    };
    WebviewWindowBuilder::new(&app, "game", WebviewUrl::External(url))
        .title(win_title)
        .inner_size(1280.0, 800.0)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bundled: serde_json::Value =
        serde_json::from_str(BUNDLED_MAP).unwrap_or_else(|_| serde_json::json!({}));
    tauri::Builder::default()
        .manage(AppState {
            map: Mutex::new(bundled),
            game: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![load_versions, play_version])
        .run(tauri::generate_context!())
        .expect("running the launcher");
}
