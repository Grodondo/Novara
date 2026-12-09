# Book Writing App

A fast, **local-first, open-source** app for writing books. No cloud, no accounts, no telemetry: your book is a plain folder on your disk, and the app is a single `.exe` you double-click.

Built with **Tauri 2 (Rust) + React + TypeScript + TipTap + Typst**. Licensed under Apache-2.0 (see [NOTICE.md](NOTICE.md) for bundled dictionaries and fonts).

## What works today

**Writing, like Google Docs**
- A white page on a grey canvas, a Google Docs-style header (logo, editable book title, "Saved on this computer", then the menu bar: File, Edit, View, Insert, Format, Tools, Extensions, Help) and a formatting toolbar: styles, fonts, sizes, bold, italic, underline, strikethrough, colours, alignment, line spacing, lists, indent, clear formatting, zoom, undo and redo. The usual shortcuts work (Help → Keyboard shortcuts).
- **Page layout:** the book is shown as separate pages with margins and page numbers, like Google Docs. Turn it off for one continuous page (View → Show page layout, or Book settings → Text style, which also lets you pick Letter or A4).
- Each book has a default text style (Book settings → Text style), such as a Docs-like "Document" look or an indented "Novel" look.
- Autosave, word counts (Tools → Word count), inline document title.
- The sidebar hides with the button at the top-right of the sidebar and comes back with the arrow beside the location (or Ctrl+Shift+\). Ctrl+O jumps to any page, character or image.
- **Clear formatting** (toolbar, Edit menu or Ctrl+\) returns the selected text to the plain default style.

**Organizing, like Windows folders**
- One tree with five sections (Manuscript, Characters, Places and maps, Notes, Research). Nested folders, documents, character cards and images anywhere; **drag items to reorder or move them, in or out of folders, with everything inside them** (or right-click → Move out of folder); rename inline (double-click or F2); word counts per folder.
- What you see in the app is what you see in Windows Explorer, so git, backups and sync just work.

**Notes, places and research: everything connects (the Obsidian way)**
- Type `[[` in any page to link to a note, character, place or image (`[[Name|shown text]]` works too). Links to things that do not exist yet are dashed; click one to create it. Hovering a link previews the page; clicking a character link fans out their details.
- The **Connections** panel (link button at the end of the toolbar, or View) shows, for the open page: what links here (with context), pages that mention it without a link, its outgoing links, characters named in it, `#tags`, an outline and a small local graph.
- The **Notes, Places and maps and Research** sections open as hubs: search titles and text, tags, a list with excerpts and link counts, and a **graph** coloured by section (optionally showing which characters appear in which scenes). "Whole book" widens any hub to everything. Notes also has *Today's note* (daily notes).
- Characters keep their own folder, card and radial view; the notes system links to them like any other page.

**Characters**
- A character is a **folder** named after them, shown in the tree with a profile icon on a disc in their colour (never their portrait). Inside: a **Character card** (name, aliases, role, age, colour, summary, appearance, personality, backstory, custom facts, design gallery), any documents you add and their images. Replacing a portrait deletes the old picture.
- **Click a character's name in the text** and their details fan out around it as cards joined by lines: portrait, any other images, role, aliases, summary, facts, where they appear. Clicking the name or portrait does not leave your document; the "Open character card" button does. Ctrl/Cmd+click on a name also opens the card.

**Themes** (View → Theme): White, Warm yellow, Sage, Dark, Midnight, or match the system, plus accent colours.

**Spelling and autocorrect** (Book settings → Writing aids)
- Offline spellcheck with bundled dictionaries (English US/UK, Spanish, French, German, Portuguese, Italian). Right-click a word for suggestions or *Add to the dictionary*. Character names are never flagged.
- Autocorrect while typing: smart quotes for the book's language, `--` to em dash, `...` to ellipsis, common typos, sentence capitals (not after a closing quote), double spaces. **Backspace right after a correction undoes it.**

**Export** (Export button or File → Export)
- **PDF** typeset by the embedded Typst engine, **Word (.docx)**, **EPUB**, **HTML**, **Markdown**, **plain text**. Presets: Paperback 6×9, Pocket 5×8, A5, Manuscript, E-book. Title page, copyright, dedication, contents, chapter numbering, scene breaks, fonts, margins, per-chapter include/exclude.

Planned next: PDF preview check in the real app, corkboard, snapshots (version history), project-wide search, addons (including MCP). See [docs/PLAN.md](docs/PLAN.md).

## Book format

```
MyBook.book/
  book.json                        title, author, language, text style, settings
  .order.json                      (hidden) order of the items in this folder
  .dictionary.json                 (hidden) the book's own spelling dictionary
  Manuscript/
    Chapter 1/
      Scene 1.html                 a document (HTML, so all formatting is kept)
  Characters/
    Elena Marsh/                   a character folder
      Character card.character.json
      Backstory.html               any extra documents
      Portrait.png                 images live next to the card
  Places/  Notes/  Research/
```

File names are the titles you see. Each folder's `.order.json` keeps your manual order; anything not listed sorts folders-first, then by name. Books from earlier versions (Markdown documents) are converted to HTML automatically when opened.

## Branding

Put your own logo and program icon in [branding/](branding): `logo.svg` (top-left of the app) and `app-icon.png`, then run `npm run icons`. See [branding/README.md](branding/README.md).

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

The Rust side is intentionally small: a sandboxed file API (paths cannot escape the book folder, writes are atomic, moves never overwrite) and the PDF engine. Book logic lives in `src/lib`, the editor in `src/editor`, exporters in `src/export`.
