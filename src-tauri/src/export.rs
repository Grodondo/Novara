use std::path::Path;

use tauri::ipc::{InvokeBody, Request, Response};
use typst_as_lib::{typst_kit_options::TypstKitFontOptions, TypstEngine};

/// Typesets Typst source into PDF bytes. Fonts: the bundled set plus whatever is installed.
pub fn compile_pdf_source(source: String) -> Result<Vec<u8>, String> {
    let engine = TypstEngine::builder()
        .main_file(source)
        .search_fonts_with(
            TypstKitFontOptions::default()
                .include_system_fonts(true)
                .include_embedded_fonts(true),
        )
        .build();

    let document = engine
        .compile()
        .output
        .map_err(|e| format!("Could not typeset the book: {e:?}"))?;
    typst_pdf::pdf(&document, &Default::default()).map_err(|e| format!("Could not write the PDF: {e:?}"))
}

#[tauri::command]
pub async fn compile_pdf(source: String) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || compile_pdf_source(source))
        .await
        .map_err(|e| e.to_string())?
        .map(Response::new)
}

const ALLOWED_EXTENSIONS: [&str; 7] = ["pdf", "docx", "epub", "html", "md", "txt", "typ"];

/// Writes bytes to a destination the user picked in a save dialog (percent-encoded path).
fn save_bytes(encoded_path: &str, bytes: &[u8]) -> Result<(), String> {
    let path = urlencoding::decode(encoded_path).map_err(|e| e.to_string())?.into_owned();
    let path = Path::new(&path);

    let allowed = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| ALLOWED_EXTENSIONS.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false);
    if !allowed || !path.is_absolute() {
        return Err("exports must be saved as an absolute path with a known file extension".into());
    }
    std::fs::write(path, bytes).map_err(|e| e.to_string())
}

/// The file bytes arrive as the raw request body and the destination in the `path` header.
#[tauri::command]
pub fn write_export(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw file contents".into());
    };
    let encoded = request
        .headers()
        .get("path")
        .and_then(|v| v.to_str().ok())
        .ok_or("missing destination path")?;
    save_bytes(encoded, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_to_a_chosen_path_and_rejects_others() {
        let dir = std::env::temp_dir().join(format!("bwa-export-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let target = dir.join("My Book.docx");
        let encoded = urlencoding::encode(&target.to_string_lossy()).into_owned();

        save_bytes(&encoded, b"PK\x03\x04data").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"PK\x03\x04data");

        let exe = urlencoding::encode(&dir.join("evil.exe").to_string_lossy()).into_owned();
        assert!(save_bytes(&exe, b"x").is_err());
        assert!(save_bytes("relative.pdf", b"x").is_err());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn typesets_a_small_book() {
        let source = r#"
#set page(width: 5in, height: 8in, margin: 0.8in)
#set text(font: ("Libertinus Serif",), size: 11pt, lang: "en")
#set par(justify: true, first-line-indent: 1.2em)
= Chapter One
#"Hello “world” — it works."
"#;
        let pdf = compile_pdf_source(source.to_string()).expect("typesetting failed");
        assert!(pdf.starts_with(b"%PDF"));
        assert!(pdf.len() > 1000);
    }

    #[test]
    fn reports_typst_errors() {
        assert!(compile_pdf_source("#unknown-function()".to_string()).is_err());
    }

    /// Manual check: `BOOK_TYP_DIR=<dir> cargo test compiles_generated_books -- --ignored`
    /// typesets every `.typ` file the frontend export tests wrote there.
    #[test]
    #[ignore]
    fn compiles_generated_books() {
        let dir = std::env::var("BOOK_TYP_DIR").expect("set BOOK_TYP_DIR");
        for entry in std::fs::read_dir(&dir).unwrap() {
            let path = entry.unwrap().path();
            if path.extension().and_then(|e| e.to_str()) == Some("typ") {
                let source = std::fs::read_to_string(&path).unwrap();
                let pdf = compile_pdf_source(source).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
                std::fs::write(path.with_extension("pdf"), pdf).unwrap();
            }
        }
    }
}
