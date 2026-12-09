# Plan and architecture

## Principles
Local-only (no network by default) · one self-contained `.exe` · open plain-file format that mirrors the on-screen folders · fast (one small document per scene, native file I/O) · simple by default, extensible through addons · a distinct, calm identity ("ink & paper"), not a generic app look.

## Stack
| Area | Choice |
|---|---|
| Shell | Tauri 2 (Rust), custom title bar (native frame on macOS) |
| UI | React 18, TypeScript, Vite, Zustand, plain CSS variables (light/dark) |
| Fonts | Literata (book) and Source Sans 3 (interface), bundled locally |
| Editor | TipTap 3 (ProseMirror) + `tiptap-markdown` |
| Storage | Real folders and files; `.order.json` per folder (SQLite FTS index planned for search) |
| Spellcheck | Hunspell dictionaries via `nspell`, bundled, loaded on demand |
| Autocorrect | Pure engine in `src/lib/autocorrect.ts` (unit-tested), applied by a ProseMirror plugin with Backspace-to-undo |
| Export | Typst (Rust, embedded) for PDF; `docx` for Word; `jszip` for EPUB; `marked` parses scenes into a shared intermediate model |
| Addons (planned) | Manifest + permissions; sandboxed JS/WASM, sidecar processes, MCP client (`rmcp`) |

## Design rules
- No decorative icons. Structure is shown with typography, spacing and motion; the only imagery is character portraits.
- Organization works like Windows folders: any folder can hold anything, nested without limit. Five default sections (Manuscript, Characters, Places, Notes, Research) are fixed roots.
- Types are file extensions: `.md` documents, `.character.json` characters. New types (maps, timelines) become new extensions, so the model scales without migrations.

## Key design points
- **Tree** (`src/lib/tree.ts`, `src/components/Sidebar.tsx`): path-based identity. Renames and moves hit the disk first, then every cached reference is remapped (`rebase`), then the tree is rescanned. Drops are validated by the pure `planMove`.
- **Character mentions** (`src/editor/CharacterMentions.ts`, `src/lib/mentions.ts`): one Unicode-aware regex over all names and aliases (longest first, whole words, case-sensitive). A ProseMirror decoration plugin rescans only the edited textblocks.
- **Safety:** the Rust file API rejects paths outside the book folder, writes via temp file + rename, and never overwrites on move.
- **State:** a single Zustand store (`src/lib/store.ts`) with debounced autosave, flushed on blur, structural changes and window close.

## Roadmap
0. Scaffolding, format spec ✅
1. Editor, tree, autosave, word counts ✅
2. Characters: aliases, images, mention highlight/hover/click ✅
2b. Explorer-style organization on real folders, custom title bar, ink & paper themes ✅
3. Proofing ✅ autocorrect (smart quotes per language, dashes, ellipsis, typo table, sentence capitals, Backspace to undo), offline Hunspell spellcheck (7 dictionaries), per-book dictionary, character names never flagged
4. Compile ✅ PDF (embedded Typst), DOCX, EPUB, HTML, Markdown, plain text; presets (paperback, pocket, A5, manuscript, e-book); front matter, contents, running headers
   - Later: grammar/style checks (Harper), cover image, Kindle-friendly EPUB metadata, custom Typst templates, live paginated preview
5. Corkboard, outline, snapshots, goals, project-wide search/replace, import, multi-select in the tree
6. Addons: plugin API, MCP client, sample translation addon
7. Packaging, docs, i18n, app name and icon

Targets: cold start < 1 s, typing latency < 16 ms, smooth with 300k words.
