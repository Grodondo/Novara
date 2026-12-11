//! Native side of the extension system: where extensions live on disk, a small MCP (Model Context
//! Protocol) client over stdio, and an HTTP bridge. Extensions themselves run in a sandboxed web worker;
//! the app checks their permissions before calling any of this.

use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State};

const MANIFEST: &str = "extension.json";
const MAX_SOURCE_BYTES: u64 = 2 * 1024 * 1024;
const MAX_FILES: usize = 500;
const MCP_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_HTTP_BYTES: u64 = 20 * 1024 * 1024;

fn extensions_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("extensions");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_' || c == '.')
        && !id.starts_with('.')
}

#[derive(Serialize)]
pub struct InstalledExtension {
    id: String,
    manifest: String,
    source: String,
}

fn read_extension(dir: &Path) -> Result<InstalledExtension, String> {
    let manifest = fs::read_to_string(dir.join(MANIFEST)).map_err(|e| format!("{MANIFEST}: {e}"))?;
    let parsed: Value = serde_json::from_str(&manifest).map_err(|e| format!("{MANIFEST}: {e}"))?;
    let id = parsed.get("id").and_then(Value::as_str).unwrap_or_default().to_string();
    if !valid_id(&id) {
        return Err("the extension id must use lowercase letters, digits, '-', '_' or '.'".into());
    }
    let main = parsed.get("main").and_then(Value::as_str).unwrap_or("main.js");
    let main_path = crate::resolve(&dir.to_string_lossy(), main)?;
    if fs::metadata(&main_path).map_err(|e| format!("{main}: {e}"))?.len() > MAX_SOURCE_BYTES {
        return Err(format!("{main} is too large"));
    }
    let source = fs::read_to_string(&main_path).map_err(|e| format!("{main}: {e}"))?;
    Ok(InstalledExtension { id, manifest, source })
}

/// Everything installed, skipping (and naming) folders that are not valid extensions.
#[derive(Serialize)]
pub struct ExtensionScan {
    installed: Vec<InstalledExtension>,
    problems: Vec<String>,
    folder: String,
}

#[tauri::command]
pub fn ext_list(app: AppHandle) -> Result<ExtensionScan, String> {
    let root = extensions_root(&app)?;
    let mut installed = Vec::new();
    let mut problems = Vec::new();
    for item in fs::read_dir(&root).map_err(|e| e.to_string())?.flatten() {
        if !item.file_type().map(|t| t.is_dir()).unwrap_or(false) {
            continue;
        }
        let name = item.file_name().to_string_lossy().into_owned();
        match read_extension(&item.path()) {
            Ok(ext) => installed.push(ext),
            Err(e) => problems.push(format!("{name}: {e}")),
        }
    }
    installed.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(ExtensionScan { installed, problems, folder: root.to_string_lossy().into_owned() })
}

fn copy_dir(from: &Path, to: &Path, count: &mut usize) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|e| e.to_string())?;
    for item in fs::read_dir(from).map_err(|e| e.to_string())?.flatten() {
        let name = item.file_name();
        if name.to_string_lossy().starts_with('.') || name == "node_modules" {
            continue;
        }
        let kind = item.file_type().map_err(|e| e.to_string())?;
        if kind.is_symlink() {
            continue;
        }
        *count += 1;
        if *count > MAX_FILES {
            return Err("that folder has too many files to be an extension".into());
        }
        if kind.is_dir() {
            copy_dir(&item.path(), &to.join(&name), count)?;
        } else {
            fs::copy(item.path(), to.join(&name)).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Copies an extension folder (picked by the user) into the app's extensions folder.
#[tauri::command]
pub fn ext_install(app: AppHandle, source: String) -> Result<String, String> {
    let source = PathBuf::from(source);
    let ext = read_extension(&source)?;
    let dest = extensions_root(&app)?.join(&ext.id);
    if dest.exists() {
        fs::remove_dir_all(&dest).map_err(|e| e.to_string())?;
    }
    copy_dir(&source, &dest, &mut 0)?;
    Ok(ext.id)
}

#[tauri::command]
pub fn ext_remove(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("invalid extension id".into());
    }
    let dir = extensions_root(&app)?.join(id);
    if dir.exists() {
        fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ---------- MCP client (JSON-RPC over a child process's stdin/stdout) ----------

type Pending = Arc<Mutex<HashMap<u64, Sender<Result<Value, String>>>>>;

pub struct McpServer {
    child: Mutex<Child>,
    stdin: Mutex<ChildStdin>,
    pending: Pending,
    next: AtomicU64,
}

impl McpServer {
    fn send(&self, message: &Value) -> Result<(), String> {
        let mut line = message.to_string();
        line.push('\n');
        let mut stdin = self.stdin.lock().map_err(|_| "server is busy".to_string())?;
        stdin.write_all(line.as_bytes()).and_then(|_| stdin.flush()).map_err(|e| format!("the server closed: {e}"))
    }

    fn request(&self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = channel();
        self.pending.lock().map_err(|_| "server is busy".to_string())?.insert(id, tx);
        if let Err(e) = self.send(&json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params })) {
            self.pending.lock().ok().map(|mut p| p.remove(&id));
            return Err(e);
        }
        match rx.recv_timeout(MCP_TIMEOUT) {
            Ok(result) => result,
            Err(_) => {
                self.pending.lock().ok().map(|mut p| p.remove(&id));
                Err(format!("{method} timed out"))
            }
        }
    }
}

impl Drop for McpServer {
    fn drop(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[derive(Default)]
pub struct Mcp(Mutex<HashMap<String, Arc<McpServer>>>);

fn spawn_server(command: &str, args: &[String], env: &HashMap<String, String>) -> Result<Arc<McpServer>, String> {
    let mut cmd;
    if cfg!(windows) && !command.to_lowercase().ends_with(".exe") {
        // npx, uvx and friends are .cmd scripts on Windows.
        cmd = Command::new("cmd");
        cmd.arg("/C").arg(command);
    } else {
        cmd = Command::new(command);
    }
    cmd.args(args).envs(env).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let mut child = cmd.spawn().map_err(|e| format!("could not start {command}: {e}"))?;
    let stdin = child.stdin.take().ok_or("no stdin")?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let pending: Pending = Arc::default();

    let reader_pending = pending.clone();
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let Ok(message) = serde_json::from_str::<Value>(&line) else { continue };
            let Some(id) = message.get("id").and_then(Value::as_u64) else { continue };
            if message.get("method").is_some() {
                continue; // a request from the server: not supported
            }
            let outcome = match message.get("error") {
                Some(err) => Err(err.get("message").and_then(Value::as_str).unwrap_or("the server reported an error").to_string()),
                None => Ok(message.get("result").cloned().unwrap_or(Value::Null)),
            };
            if let Some(tx) = reader_pending.lock().ok().and_then(|mut p| p.remove(&id)) {
                let _ = tx.send(outcome);
            }
        }
        if let Ok(mut p) = reader_pending.lock() {
            for (_, tx) in p.drain() {
                let _ = tx.send(Err("the server stopped".into()));
            }
        }
    });

    let server = Arc::new(McpServer { child: Mutex::new(child), stdin: Mutex::new(stdin), pending, next: AtomicU64::new(1) });
    server.request(
        "initialize",
        json!({ "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": { "name": "novara", "version": env!("CARGO_PKG_VERSION") } }),
    )?;
    server.send(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }))?;
    Ok(server)
}

#[derive(Deserialize)]
pub struct McpConfig {
    command: String,
    #[serde(default)]
    args: Vec<String>,
    #[serde(default)]
    env: HashMap<String, String>,
}

/// Runs one request against an MCP server, starting it first if it is not running yet.
#[tauri::command]
pub async fn mcp_call(state: State<'_, Mcp>, key: String, config: McpConfig, method: String, params: Value) -> Result<Value, String> {
    let existing = state.0.lock().map_err(|_| "busy".to_string())?.get(&key).cloned();
    let server = match existing {
        Some(server) => server,
        None => {
            let started = tauri::async_runtime::spawn_blocking(move || spawn_server(&config.command, &config.args, &config.env))
                .await
                .map_err(|e| e.to_string())??;
            state.0.lock().map_err(|_| "busy".to_string())?.insert(key.clone(), started.clone());
            started
        }
    };
    let outcome = tauri::async_runtime::spawn_blocking({
        let server = server.clone();
        move || server.request(&method, params)
    })
    .await
    .map_err(|e| e.to_string())?;
    if outcome.is_err() {
        // A server that died or hung is dropped so the next call starts a fresh one.
        let dead = server.child.lock().map(|mut c| c.try_wait().map(|s| s.is_some()).unwrap_or(true)).unwrap_or(true);
        if dead {
            state.0.lock().ok().map(|mut m| m.remove(&key));
        }
    }
    outcome
}

#[tauri::command]
pub fn mcp_stop(state: State<'_, Mcp>, key: String) {
    if let Ok(mut servers) = state.0.lock() {
        servers.remove(&key);
    }
}

// ---------- HTTP bridge ----------

#[derive(Deserialize)]
pub struct HttpRequest {
    url: String,
    #[serde(default)]
    method: Option<String>,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default)]
    body: Option<String>,
}

#[derive(Serialize)]
pub struct HttpResponse {
    status: u16,
    body: String,
}

#[tauri::command]
pub async fn http_request(request: HttpRequest) -> Result<HttpResponse, String> {
    if !(request.url.starts_with("https://") || request.url.starts_with("http://")) {
        return Err("only http and https addresses can be used".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let method = request.method.as_deref().unwrap_or("GET").to_uppercase();
        let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(60)).build();
        let mut call = agent.request(&method, &request.url);
        for (name, value) in &request.headers {
            call = call.set(name, value);
        }
        let outcome = match request.body {
            Some(body) => call.send_string(&body),
            None => call.call(),
        };
        let response = match outcome {
            Ok(r) => r,
            Err(ureq::Error::Status(_, r)) => r,
            Err(e) => return Err(e.to_string()),
        };
        let status = response.status();
        let mut body = String::new();
        std::io::Read::read_to_string(&mut std::io::Read::take(response.into_reader(), MAX_HTTP_BYTES), &mut body).map_err(|e| e.to_string())?;
        Ok(HttpResponse { status, body })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_restricted() {
        assert!(valid_id("translate-selection"));
        assert!(!valid_id("../evil"));
        assert!(!valid_id("Upper"));
        assert!(!valid_id(".hidden"));
        assert!(!valid_id(""));
    }

    #[test]
    fn talks_to_a_stdio_server() {
        // A tiny MCP-like server written in node; skipped where node is not installed.
        if Command::new("node").arg("--version").output().is_err() {
            return;
        }
        let script = r#"
          const rl = require('readline').createInterface({ input: process.stdin });
          rl.on('line', (l) => {
            const m = JSON.parse(l);
            if (m.id === undefined) return;
            const result = m.method === 'initialize' ? { protocolVersion: '2025-03-26', capabilities: {} } : { echo: m.params };
            process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
          });
        "#;
        let server = spawn_server(if cfg!(windows) { "node.exe" } else { "node" }, &["-e".into(), script.into()], &HashMap::new()).unwrap();
        let reply = server.request("tools/call", json!({ "name": "x" })).unwrap();
        assert_eq!(reply["echo"]["name"], "x");
    }
}
