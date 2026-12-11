use std::fs;
use std::path::PathBuf;

use include_dir::{include_dir, Dir};
use tauri::{AppHandle, Manager};

static SAMPLE: Dir = include_dir!("$CARGO_MANIFEST_DIR/../samples/The Salt Road (sample).book");

/// Puts the sample book in the writer's Documents folder (once) and returns where it is, so
/// it can be opened like any other book. Edits to it are never overwritten.
#[tauri::command]
pub fn install_sample(app: AppHandle) -> Result<String, String> {
    let base: PathBuf = app
        .path()
        .document_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| e.to_string())?
        .join("Novara");
    let dest = base.join("The Salt Road (sample).book");
    if !dest.join("book.json").exists() {
        fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
        SAMPLE.extract(&dest).map_err(|e| e.to_string())?;
    }
    Ok(dest.to_string_lossy().into_owned())
}
