use std::path::Path;

use tauri::ipc::{InvokeBody, Request, Response};
use typst_as_lib::{typst_kit_options::TypstKitFontOptions, TypstEngine};

/// Typesets Typst source into PDF bytes. Fonts: the bundled set plus whatever is installed.
/// `files` are pictures the source refers to by path (for example `.assets/map.png`).
pub fn compile_pdf_source(source: String, files: Vec<(String, Vec<u8>)>) -> Result<Vec<u8>, String> {
    let engine = TypstEngine::builder()
        .main_file(source)
        .search_fonts_with(
            TypstKitFontOptions::default()
                .include_system_fonts(true)
                .include_embedded_fonts(true),
        )
        .with_static_file_resolver(files.iter().map(|(name, bytes)| (name.as_str(), bytes.clone())))
        .build();

    let document = engine
        .compile()
        .output
        .map_err(|e| format!("Could not typeset the book: {e:?}"))?;
    typst_pdf::pdf(&document, &Default::default()).map_err(|e| format!("Could not write the PDF: {e:?}"))
}

/// Reads the pictures the book uses from its folder. One that is missing is skipped.
fn read_book_files(root: &str, rels: &[String]) -> Vec<(String, Vec<u8>)> {
    rels.iter()
        .filter_map(|rel| {
            let path = crate::resolve(root, rel).ok()?;
            std::fs::read(path).ok().map(|bytes| (rel.clone(), bytes))
        })
        .collect()
}

#[tauri::command]
pub async fn compile_pdf(source: String, root: String, images: Vec<String>) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || compile_pdf_source(source, read_book_files(&root, &images)))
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
        let pdf = compile_pdf_source(source.to_string(), vec![]).expect("typesetting failed");
        assert!(pdf.starts_with(b"%PDF"));
        assert!(pdf.len() > 1000);
    }

    #[test]
    fn places_pictures_from_the_book() {
        // A 1x1 PNG, referenced by a path with a dot folder and a space like the app's own pictures.
        const PNG: &[u8] = &[
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
            0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x44, 0x41, 0x54, 0x78, 0xDA, 0x63, 0x64, 0x60, 0xF8, 0x5F,
            0x0F, 0x00, 0x02, 0x87, 0x01, 0x80, 0xEB, 0x47, 0xBA, 0x92, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
        ];
        let source = "#set page(width: 4in, height: 4in)\n#align(center)[#image(\".assets/my pic.png\", width: 50%)]\n";
        let pdf = compile_pdf_source(source.to_string(), vec![(".assets/my pic.png".to_string(), PNG.to_vec())]).expect("typesetting with a picture failed");
        assert!(pdf.starts_with(b"%PDF"));
        // Without the file the same source must fail, so a missing picture is caught by the caller.
        assert!(compile_pdf_source(source.to_string(), vec![]).is_err());
    }

    #[test]
    fn reports_typst_errors() {
        assert!(compile_pdf_source("#unknown-function()".to_string(), vec![]).is_err());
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
                let pdf = compile_pdf_source(source, vec![]).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
                std::fs::write(path.with_extension("pdf"), pdf).unwrap();
            }
        }
    }
}
