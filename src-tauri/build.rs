fn main() {
    // The sample book is embedded in the program, so a change to it must trigger a rebuild.
    println!("cargo:rerun-if-changed=../samples");
    tauri_build::build()
}
