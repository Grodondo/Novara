# Book Writing App

A fast, **local-first, open-source** app for writing books. No cloud, no accounts, no telemetry: your book is a plain folder on your disk, and the app is a single `.exe` you double-click.

Built with **Tauri 2 (Rust) + React + TypeScript + TipTap + Typst**. Licensed under Apache-2.0 (see [NOTICE.md](NOTICE.md) for bundled dictionaries and fonts).

## What works today

**Writing and organizing**
- **Explorer-style organization:** one tree with five sections (Manuscript, Characters, Places, Notes, Research). Nested folders, documents and characters anywhere; drag to reorder or move; rename inline (double-click or F2); right-click menus; word counts per folder.
- **Real folders on disk:** what you see in the app is what you see in Windows Explorer, so git, backups and sync just work.
- **Editor:** distraction-free page, book typography (bundled fonts, fully offline), Markdown storage, autosave, inline document title.
- **Themes:** "ink & paper" light and dark, following the system by default.

**Characters**
- Name, aliases ("also goes by"), role, age, colour, summary, appearance, personality, backstory, custom fields, a character sheet image and a design gallery.
- Every name or alias is highlighted in your text. **Hover** for a card with portrait and summary, **click** to open the character. The character page lists every document where they appear.

**Spelling and autocorrect** (Book settings → Writing aids)
- Offline spellcheck with bundled dictionaries: English (US/UK), Spanish, French, German, Portuguese, Italian. Right-click a word for suggestions or *Add to the dictionary* (stored in the book). Character names and aliases are never flagged.
- Autocorrect while typing: smart quotes for the book's language (curly, «guillemets», „German“), `--` to em dash, `...` to ellipsis, common typos and missing apostrophes, sentence capitals (not after a closing quote, so `"Where?" he asked` stays), double spaces, TWo INitial CApitals. **Backspace right after a correction undoes it.** You can add your own corrections.

**Export** (title bar → Export)
- **PDF** typeset by the embedded Typst engine (justified text, hyphenation, running headers, page numbers, contents with page numbers), **Word (.docx)**, **EPUB**, **HTML**, **Markdown**, **plain text**.
- Presets: Paperback 6×9, Pocket 5×8, A5, Manuscript (Courier, double spaced, standard submission header), E-book.
- Title page, copyright page, dedication, table of contents, chapter numbering, scene-break glyph, page size, font, size, line spacing, margins, and per-chapter include/exclude.

Planned next: corkboard, snapshots, project-wide search, import, addons (including MCP). See [docs/PLAN.md](docs/PLAN.md).

## Book format

```
MyBook.book/
  book.json                        title, author, language, settings
  .order.json                      (hidden) order of the items in this folder
  .dictionary.json                 (hidden) the book's own spelling dictionary
  Manuscript/
    Chapter 1/
      .order.json
      Scene 1.md                   a document (Markdown)
  Characters/
    Elena Marsh.character.json     a character
  Places/  Notes/  Research/
  .assets/                         (hidden) character images
```

File names are the titles you see. Each folder's `.order.json` keeps your manual order; anything not listed sorts folders-first, then by name.

## Development

Requirements: Node 20+, [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev      # run the desktop app
npm test               # frontend unit tests
npm run build          # typecheck + production frontend build
cargo test --manifest-path src-tauri/Cargo.toml   # backend tests (includes a real PDF typeset)
npm run tauri build -- --no-bundle                # standalone exe: src-tauri/target/release/book-writing-app.exe
npm run tauri build    # installers
```

To look at the PDF layout while developing, write the Typst source with `BOOK_TYP_OUT=<dir> npm test`, then typeset it with `BOOK_TYP_DIR=<dir> cargo test compiles_generated_books -- --ignored`.

The release exe is self-contained (UI, dictionaries and the PDF engine are embedded). It uses the WebView2 runtime that ships with Windows 10/11.

The Rust side is intentionally small: a sandboxed file API (paths cannot escape the book folder, writes are atomic, moves never overwrite) and the PDF engine. Book logic lives in `src/lib`, exporters in `src/export`.
