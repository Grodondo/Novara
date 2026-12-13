use std::cmp::Ordering;
use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};

mod export;
mod extensions;
mod sample;

const MAX_DEPTH: u32 = 32;
const ORDER_FILE: &str = ".order.json";

/// Resolves `rel` inside the book `root`, rejecting anything that could escape it.
pub(crate) fn resolve(root: &str, rel: &str) -> Result<PathBuf, String> {
    let rel_path = Path::new(rel);
    let escapes = rel_path.is_absolute()
        || rel_path
            .components()
            .any(|c| matches!(c, Component::ParentDir | Component::Prefix(_) | Component::RootDir));
    if escapes {
        return Err(format!("invalid book path: {rel}"));
    }
    Ok(PathBuf::from(root).join(rel_path))
}

fn ensure_parent(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Serialize, Debug)]
struct Entry {
    name: String,
    is_dir: bool,
    children: Vec<Entry>,
}

/// Case-insensitive comparison where digit runs compare as numbers ("Chapter 2" < "Chapter 10").
fn natural_cmp(a: &str, b: &str) -> Ordering {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    let (mut ai, mut bi) = (a.chars().peekable(), b.chars().peekable());
    loop {
        match (ai.peek().copied(), bi.peek().copied()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let take = |it: &mut std::iter::Peekable<std::str::Chars>| {
                    let mut digits = String::new();
                    while let Some(c) = it.peek().copied().filter(|c| c.is_ascii_digit()) {
                        digits.push(c);
                        it.next();
                    }
                    digits.trim_start_matches('0').to_string()
                };
                let (da, db) = (take(&mut ai), take(&mut bi));
                let ord = da.len().cmp(&db.len()).then_with(|| da.cmp(&db));
                if ord != Ordering::Equal {
                    return ord;
                }
            }
            (Some(x), Some(y)) => {
                if x != y {
                    return x.cmp(&y);
                }
                ai.next();
                bi.next();
            }
        }
    }
}

/// Lists a folder: entries named in the folder's `.order.json` come first in that order,
/// the rest follow with folders first, then natural name order. Dot-files are hidden.
fn scan(dir: &Path, depth: u32) -> Result<Vec<Entry>, String> {
    let mut entries = Vec::new();
    for item in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let item = item.map_err(|e| e.to_string())?;
        let Ok(name) = item.file_name().into_string() else { continue };
        if name.starts_with('.') {
            continue;
        }
        let file_type = item.file_type().map_err(|e| e.to_string())?;
        if file_type.is_symlink() {
            continue;
        }
        let is_dir = file_type.is_dir();
        let children = if is_dir && depth < MAX_DEPTH { scan(&item.path(), depth + 1)? } else { Vec::new() };
        entries.push(Entry { name, is_dir, children });
    }

    let order: Vec<String> = fs::read_to_string(dir.join(ORDER_FILE))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    let rank = |name: &str| order.iter().position(|n| n == name);
    entries.sort_by(|a, b| match (rank(&a.name), rank(&b.name)) {
        (Some(x), Some(y)) => x.cmp(&y),
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => b.is_dir.cmp(&a.is_dir).then_with(|| natural_cmp(&a.name, &b.name)),
    });
    Ok(entries)
}

#[tauri::command]
fn scan_tree(root: String) -> Result<Vec<Entry>, String> {
    scan(Path::new(&root), 0)
}

#[tauri::command]
fn read_text(root: String, rel: String) -> Result<Option<String>, String> {
    let path = resolve(&root, &rel)?;
    match fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn read_many(root: String, rels: Vec<String>) -> Result<Vec<Option<String>>, String> {
    rels.iter()
        .map(|rel| read_text(root.clone(), rel.clone()))
        .collect()
}

/// Writes atomically (temp file + rename) so a crash never leaves a half-written file.
#[tauri::command]
fn write_text(root: String, rel: String, content: String) -> Result<(), String> {
    let path = resolve(&root, &rel)?;
    ensure_parent(&path)?;
    let mut tmp_name = path.file_name().map(|n| n.to_os_string()).unwrap_or_default();
    tmp_name.push(".tmp~");
    let tmp = path.with_file_name(tmp_name);
    fs::write(&tmp, content).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_binary(root: String, rel: String) -> Result<Response, String> {
    let path = resolve(&root, &rel)?;
    fs::read(path).map(Response::new).map_err(|e| e.to_string())
}

/// Copies a user-picked file (absolute source path) into the book.
#[tauri::command]
fn import_file(root: String, rel: String, source: String) -> Result<(), String> {
    let dest = resolve(&root, &rel)?;
    ensure_parent(&dest)?;
    fs::copy(source, dest).map(|_| ()).map_err(|e| e.to_string())
}

/// Saves raw bytes (a pasted or dropped picture) into the book. The bytes are the request body; the book
/// folder and the path inside it arrive percent-encoded in the `root` and `rel` headers.
#[tauri::command]
fn write_binary(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw file contents".into());
    };
    let header = |name: &str| -> Result<String, String> {
        let value = request.headers().get(name).and_then(|v| v.to_str().ok()).ok_or(format!("missing {name}"))?;
        urlencoding::decode(value).map(|s| s.into_owned()).map_err(|e| e.to_string())
    };
    let dest = resolve(&header("root")?, &header("rel")?)?;
    ensure_parent(&dest)?;
    fs::write(dest, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn make_dir(root: String, rel: String) -> Result<(), String> {
    fs::create_dir_all(resolve(&root, &rel)?).map_err(|e| e.to_string())
}

/// Renames or moves a file or folder inside the book. Never overwrites an existing item.
#[tauri::command]
fn move_path(root: String, from: String, to: String) -> Result<(), String> {
    let src = resolve(&root, &from)?;
    let dest = resolve(&root, &to)?;
    if !src.exists() {
        return Err(format!("{from} does not exist"));
    }
    let case_only_rename = from.to_lowercase() == to.to_lowercase();
    if dest.exists() && !case_only_rename {
        return Err(format!("{to} already exists"));
    }
    if dest.starts_with(&src) && dest != src {
        return Err("a folder cannot be moved into itself".into());
    }
    ensure_parent(&dest)?;
    fs::rename(src, dest).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_path(root: String, rel: String) -> Result<(), String> {
    let path = resolve(&root, &rel)?;
    if path.is_dir() {
        fs::remove_dir_all(path).map_err(|e| e.to_string())
    } else if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())
    } else {
        Ok(())
    }
}

#[tauri::command]
fn path_exists(root: String, rel: String) -> Result<bool, String> {
    Ok(resolve(&root, &rel)?.exists())
}

/// The Windows language id picked in the installer's language screen, if any. The NSIS installer
/// remembers it under HKCU\Software\<publisher>\<product name>, so these must match tauri.conf.json.
#[tauri::command]
fn installer_language() -> Option<u32> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let output = std::process::Command::new("reg")
            .args(["query", r"HKCU\Software\Novara contributors\Novara", "/v", "Installer Language"])
            .creation_flags(0x0800_0000)
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        parse_reg_value(&String::from_utf8_lossy(&output.stdout))
    }
    #[cfg(not(windows))]
    {
        None
    }
}

/// Reads the number out of `reg query` output such as "    Installer Language    REG_SZ    1034".
#[cfg_attr(not(windows), allow(dead_code))]
fn parse_reg_value(output: &str) -> Option<u32> {
    output.lines().find(|line| line.contains("REG_")).and_then(|line| line.split_whitespace().last()).and_then(|value| value.parse().ok())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_opener::init());
    // Updates come from the GitHub release (see plugins.updater in tauri.conf.json); the process plugin restarts into the new version.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build()).plugin(tauri_plugin_process::init());
    builder
        .manage(extensions::Mcp::default())
        .invoke_handler(tauri::generate_handler![
            scan_tree,
            read_text,
            read_many,
            write_text,
            read_binary,
            import_file,
            write_binary,
            make_dir,
            move_path,
            remove_path,
            path_exists,
            export::compile_pdf,
            export::write_export,
            extensions::ext_list,
            extensions::ext_install,
            extensions::ext_remove,
            extensions::mcp_call,
            extensions::mcp_stop,
            extensions::http_request,
            sample::install_sample,
            installer_language
        ])
        .run(tauri::generate_context!())
        .expect("error while running the application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_installer_language_from_reg_output() {
        let out = "\r\nHKEY_CURRENT_USER\\Software\\Novara contributors\\Novara\r\n    Installer Language    REG_SZ    1034\r\n\r\n";
        assert_eq!(parse_reg_value(out), Some(1034));
        assert_eq!(parse_reg_value("nothing here"), None);
    }

    fn temp_root(name: &str) -> String {
        let dir = std::env::temp_dir().join(format!("bwa-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir.to_string_lossy().into_owned()
    }

    fn names(entries: &[Entry]) -> Vec<&str> {
        entries.iter().map(|e| e.name.as_str()).collect()
    }

    #[test]
    fn rejects_path_traversal() {
        assert!(resolve("/proj", "../secret").is_err());
        assert!(resolve("/proj", "a/../../secret").is_err());
        assert!(resolve("/proj", "/etc/passwd").is_err());
        assert!(resolve("/proj", "Manuscript/Chapter 1/Scene.md").is_ok());
    }

    #[test]
    fn sorts_names_naturally() {
        assert_eq!(natural_cmp("Chapter 2", "Chapter 10"), Ordering::Less);
        assert_eq!(natural_cmp("apple", "Banana"), Ordering::Less);
    }

    #[test]
    fn scan_hides_dotfiles_and_honours_order_file() {
        let root = temp_root("scan");
        for (rel, content) in [
            ("Manuscript/B.md", ""),
            ("Manuscript/A.md", ""),
            ("Manuscript/Part/C.md", ""),
            ("Manuscript/.order.json", r#"["B.md","A.md"]"#),
            (".assets/pic.png", ""),
        ] {
            write_text(root.clone(), rel.into(), content.into()).unwrap();
        }
        let top = scan_tree(root.clone()).unwrap();
        assert_eq!(names(&top), vec!["Manuscript"]);
        // Ordered files first, then the unlisted folder.
        assert_eq!(names(&top[0].children), vec!["B.md", "A.md", "Part"]);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn move_refuses_overwrite_and_self_nesting() {
        let root = temp_root("move");
        write_text(root.clone(), "Notes/a.md".into(), "a".into()).unwrap();
        write_text(root.clone(), "Notes/b.md".into(), "b".into()).unwrap();
        make_dir(root.clone(), "Notes/Sub".into()).unwrap();

        assert!(move_path(root.clone(), "Notes/a.md".into(), "Notes/b.md".into()).is_err());
        assert!(move_path(root.clone(), "Notes".into(), "Notes/Sub/Notes".into()).is_err());
        move_path(root.clone(), "Notes/a.md".into(), "Notes/Sub/a.md".into()).unwrap();
        assert_eq!(read_text(root.clone(), "Notes/Sub/a.md".into()).unwrap().as_deref(), Some("a"));
        let _ = fs::remove_dir_all(root);
    }
}
