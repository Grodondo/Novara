# Plan and architecture

## Principles
Local-only (no network by default) · one self-contained `.exe` · open plain-file format that mirrors the on-screen folders · fast (one small document per scene, native file I/O) · **as easy as Google Docs at its core**, with the extra tools a novelist needs · a distinct, calm identity, not a generic app look · simple by default, extensible through addons.

## Stack
| Area | Choice |
|---|---|
| Shell | Tauri 2 (Rust), custom title bar (native frame on macOS) |
| UI | React 18, TypeScript, Vite, Zustand, plain CSS variables (5 themes + accent colours) |
| Fonts | Literata (book) and Source Sans 3 (interface), bundled locally; system fonts selectable in the editor |
| Editor | TipTap 3 (ProseMirror): text style, colour, alignment, lists, plus our own paragraph indent and line spacing |
| Documents | HTML files (lossless for all formatting, readable in any browser or Word) |
| Storage | Real folders and files; `.order.json` per folder (SQLite FTS index planned for search) |
| Spellcheck | Hunspell dictionaries via `nspell`, bundled, loaded on demand |
| Autocorrect | Pure engine in `src/lib/autocorrect.ts` (unit-tested), applied by a ProseMirror plugin with Backspace-to-undo |
| Export | Typst (Rust, embedded) for PDF; `docx` for Word; `jszip` for EPUB; documents are parsed from HTML into a shared intermediate model |
| Addons (planned) | Manifest + permissions; sandboxed JS/WASM, sidecar processes, MCP client (`rmcp`) |

## Design rules
- Core writing feels like Google Docs: menu bar, formatting toolbar, white page on a grey canvas, standard shortcuts. Novel-specific features add to it and stay out of the way.
- No decorative icons. Structure is shown with typography, spacing and motion; the only imagery is character portraits. Toolbar glyphs are letters or small line drawings.
- Organization works like Windows folders: any folder can hold anything, nested without limit. Five default sections (Manuscript, Characters, Places, Notes, Research) are fixed roots.
- Types are file extensions: `.html` documents, `.character.json` character cards, images. New types (maps, timelines) become new extensions, so the model scales without migrations.
- A character is a folder: card + documents + images side by side. Image references on a card are file names relative to its folder, so moving or renaming never breaks them.
- Themes are data (`src/lib/themes.ts` and one CSS block each), so adding one is cheap.

## Key design points
- **Tree** (`src/lib/tree.ts`, `src/components/Sidebar.tsx`): path-based identity. Renames and moves hit the disk first, then every cached reference is remapped (`rebase`), then the tree is rescanned. Drops are validated by the pure `planMove`.
- **Character mentions** (`src/editor/CharacterMentions.ts`, `src/lib/mentions.ts`): one Unicode-aware regex over all names and aliases (longest first, whole words, case-sensitive). A ProseMirror decoration plugin rescans only the edited textblocks.
- **Radial reveal** (`src/components/RadialReveal.tsx`, `src/lib/radial.ts`): clicking a name fans cards out around it. The pure layout opens toward the middle of the screen and keeps every card on screen and clear of the others.
- **Safety:** the Rust file API rejects paths outside the book folder, writes via temp file + rename, and never overwrites on move.
- **State:** a single Zustand store (`src/lib/store.ts`) with debounced autosave, flushed on blur, structural changes and window close.
- **Page layout** (`src/editor/PageLayout.ts`, `src/lib/pagination.ts`): pages are decoration-only (spacer widgets and page-number labels), so saved documents never contain page breaks. Blocks jump to the next sheet whole; a pure function decides where, and the plugin re-measures after edits, zoom and font loads.
- **Sidebar dragging** uses pointer events, not HTML5 drag-and-drop, because the latter is unreliable in the desktop webview. Moves go through the same validated `planMove` as before.
- **Notes system** (`src/lib/links.ts`, `src/editor/WikiLink.ts`, `src/components/{LinksPanel,NotesHub,QuickSwitcher}.tsx`): modelled on Obsidian (wikilinks with autocomplete, backlinks plus unlinked mentions with a Link button, outgoing links, outline, tags, hover preview, quick switcher, daily notes). The Obsidian-style graph view was removed on purpose: the canvas is the place to see how things connect. Pages under Notes, Places and Research use a flat "note" surface (same editor, no sheet or pagination). Links are stored in the HTML as `data-wikilink` spans, so the files stay plain. A pure index (`buildLinkIndex`) resolves names (characters and aliases first, then pages, then images) and caches per-document extraction, so it is cheap to rebuild while typing. Improvements over Obsidian: characters are first-class link targets (and open the radial view), and one "Whole book" switch widens any hub.
- **Boards: canvases and maps** (`src/lib/boards.ts`, `src/components/{CanvasView,MapView}.tsx`): two extra file kinds, `.canvas.json` and `.map.json`, kept in the store next to the documents (`boards`) and saved with the same debounce. Cards and pins refer to pages by *name* (resolved like a `[[link]]`), so renames and moves of folders never break them, and both kinds feed the link index and backlinks. Maps store pin positions as fractions of the image; a map is a folder (image + `Map.map.json`), and opening that folder opens the map. SVG is accepted as an image format.
- **Library** (`src/lib/library.ts`, `src/components/Welcome.tsx`): the list of books is kept in `localStorage` (path, last opened, and a title/author/word-count snapshot so the shelf paints at once); titles are re-read from each `book.json` when the library opens, which also detects missing folders.
- **Sample book** (`src/lib/sample.ts`): generated content, including SVG portraits and a drawn map, written by `npm run sample` into `samples/`. A test checks that every link, pin and card in it resolves and that the committed copy is current.
- **Pictures in the text** (`src/editor/BookImage.tsx`, `src/editor/pictures.ts`, `src/export/images.ts`): a block node stored as `<img data-asset=".assets/…" data-width data-align>`. Exporters get the pictures via `book.images`: Word, EPUB and HTML embed them (SVG/WebP are rasterised to PNG first), while the Rust side reads the files straight from the book folder for the Typst PDF; a missing file is skipped rather than failing the export.
- **Book language** (`src/lib/languages.ts`, `src/lib/spell.ts`): one setting per book drives the dictionary, autocorrect, quote style and export typography; regional codes (`es-ES`) resolve to the right dictionary, and the page's `lang` attribute is set so the webview's own spell checking agrees.
- **Menus and toolbar** share one set of editor commands (`src/editor/commands.ts`), so every action works the same from either.

## Roadmap
0. Scaffolding, format spec ✅
1. Editor, tree, autosave, word counts ✅
2. Characters: aliases, images, mention highlight ✅
2b. Explorer-style organization on real folders, custom title bar ✅
3. Proofing ✅ autocorrect, offline spellcheck, per-book dictionary
4. Compile ✅ PDF (embedded Typst), DOCX, EPUB, HTML, Markdown, plain text
5. **Google Docs-style editor** ✅ HTML documents, menu bar, formatting toolbar, zoom, 5 themes + accents, book text style
6. **Character folders and radial reveal** ✅
6b. **Notes system** ✅ wikilinks, connections panel, Notes/Places/Research hubs, quick switcher, daily notes
6c. **Canvas, maps, sample book** ✅ Obsidian-style canvas, World Anvil-style pinned maps, enlargeable pictures and in-place rename on the radial card
6d. **Book overview** ✅ automatic global canvas (`src/lib/overview.ts`, `src/components/OverviewView.tsx`): every page as a card in bands, links and character appearances as lines, hover to trace connections, arrangement saved in `.overview.json`. `npm run exe` rebuilds the exe.
6e. **Map maker and book covers** ✅ drawn maps (`src/lib/{mapDraw,mapTerrain,mapGenerate,mapSymbols,mapRender}.ts`, `src/components/{MapDraw,NewMapDialog}.tsx`): the drawing (land strokes, regions, paths, symbols, labels, style) is stored in the `.map.json` and replayed onto a layered canvas; the finished picture is written to `Map.jpg` so pins, the gallery and a future export treat it like any imported map. **Terrain** follows Wonderdraft's "beautification" and Azgaar's noise-displaced coasts: each stroke is blurred into a soft height field, per-map fractal noise is added near the edge (never deep inside, so no holes) and the result is cut at one level, which makes bays, headlands and offshore islets; roughness is per stroke, raise/lower/smooth share the code, and layers repaint incrementally with a one-step undo snapshot. **Symbols** are pen-sketch sprites (hatching, roofs, stonework) cached per kind/size/variant. Ideas not done yet: heightmap/elevation shading, biome textures, curved text along paths, custom symbol packs, PNG/PDF export of the map at print size. Covers (`src/lib/cover.ts`, `src/components/BookCover.tsx`): a scaled-down hidden `.cover-*.jpg` in the book folder, named in `book.json` (`cover`), shown on the library shelf as a book with spine and page edges and the title overlaid (or not).
6f. **Writing tools** ✅ find and replace across the book (`src/lib/findReplace.ts`), version history with automatic snapshots (`src/lib/history.ts`, hidden `.history/`), Word/Markdown import (`src/lib/importBook.ts`, mammoth + marked), export with cover and maps (`export/*`, `extras`), characters-in-scenes tab in the connections panel.
7. Next: real-app pass of PDF preview and export; then corkboard, snapshots (File → Version history), project-wide search (Edit → Find), goals, import. Maps could still gain pin layers, distance measuring and a drawn-route tool. Research and maps still to deepen: source/property fields on research pages, map pins linked to places.
   - Places reserved in the Docs-like UI: Edit → Find, File → Version history, View → Corkboard/Outline, a right-hand panel for comments and notes
8. Addons: plugin API, MCP client, sample translation addon
9. Packaging, docs, i18n, app name and icon

Later ideas: print-layout pagination in the editor, drag images from the desktop into the tree, grammar checks (Harper), cover image and Kindle-friendly EPUB metadata, custom Typst templates.

Targets: cold start < 1 s, typing latency < 16 ms, smooth with 300k words.
