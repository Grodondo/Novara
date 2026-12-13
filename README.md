# Novara

**A fast, beautiful book-writing app that keeps everything on your computer.** No account, no cloud, no tracking: your book is a plain folder you own.

![Writing in Novara](docs/images/editor.png)

## Why Novara

- **Local and private.** Works offline. Nothing is uploaded, ever.
- **Easy like a word processor, deep like a writing studio.** A familiar page and toolbar, with folders, characters, maps and notes close by.
- **Your characters know their names.** Mention one in the text and hover to see who they are, click to open their card.
- **Draw your world.** A built-in map maker, plus canvases for plotting.
- **Export anywhere.** PDF, Word, EPUB, HTML, Markdown or plain text.
- **Open source** (Apache-2.0) and extensible with add-ons.

## A look around

**Characters, right in your text.** Names and aliases light up as you write. Click one and the character fans out: portrait, role, backstory, where they appear.

![Character details in the text](docs/images/characters.png)

**Places and maps.** Keep every location with its pictures and maps, and pin places onto a map.

![Places and maps](docs/images/places.png)

**Make your own map.** Paint rugged coastlines, mountains, climates, rivers and hand-inked cities and forts, or upload a map you already have.

![The map maker](docs/images/map-maker.png)

**Canvases for planning.** Arrange cards, characters, places and pictures on an endless board and connect them with arrows.

![A canvas](docs/images/canvas.png)

## Download

Get the installer for your system from the [Releases page](https://github.com/Grodondo/Novara/releases):

- **Windows:** the `setup.exe`, or the standalone `novara.exe` if you prefer not to install anything. Windows may show "Windows protected your PC" because the installer is not signed yet: choose *More info* → *Run anyway*.
- **macOS:** the `.dmg` (`aarch64` for Apple Silicon, `x64` for Intel). If macOS says the app is damaged or can't be opened, run `xattr -cr /Applications/Novara.app` in Terminal once.
- **Linux:** the `.AppImage` or `.deb`.

Novara updates itself: when a new version is out, it offers to install it (Help → Check for updates). That check is the only time it goes online, and it sends nothing about you or your books; turn it off under Help → Check for updates automatically.

The first time you open Novara, a short tour and a ready-made sample book ("The Salt Road") show you around.

## What you can do

**Write**
- A page-like editor with fonts (23, many bundled), sizes, colours, lists, pictures, styled chapter titles, zoom and focus mode.
- Spell check and autocorrect for English, Spanish, French, German, Portuguese and Italian, following the language of each book.
- Autosave, word counts, optional daily and total word goals, comments in the margin, and version snapshots you can restore.
- Find and replace across the whole book.
- The app itself speaks English, Spanish, French, German, Portuguese, Italian, Chinese and Japanese. It starts in the language you picked in the installer; change it any time under View → Language.

**Organise**
- Manuscript, Characters, Places, Notes and Research, laid out like Windows folders with tiles or lists, drag-and-drop and right-click menus.
- A corkboard of index cards for your scenes, and a whole-book overview that draws how everything connects.
- A calendar and a timeline for your world's history: events, eras and the story's "today". Use Earth's calendar or invent your own months and weekdays.
- Link anything with `[[double brackets]]`, like in Obsidian, with backlinks and a connections panel.

**Share**
- Export to **PDF, Word (.docx), EPUB, HTML, Markdown and plain text**, with presets for paperback, pocket, A5, manuscript and e-book, your cover, and your maps.
- Import from Word, EPUB, Markdown, text and HTML.
- A library of your books with real-looking covers.

**Make it yours**
- White, warm, sage, slate, rose, dark, midnight, espresso and forest themes (dark by default), and accent colours.
- Works on tablets and phones too: the sidebar becomes a drawer and pages fit the screen.
- [Extensions](docs/EXTENSIONS.md): add commands such as translation, with permissions you approve, and connect MCP tools.

## Your files are yours

A book is just a folder, so backups, sync and version control work with the tools you already use:

```
MyBook.book/
  book.json            title, author, language, settings
  Manuscript/          chapters and scenes (.html)
  Characters/          one folder per character, with their card and pictures
  Places/  Notes/  Research/
```

## Build from source

You need Node 20+, [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev       # run the app
npm test                # run the tests
npm run tauri build     # build installers
```

More: the [full feature guide](docs/FEATURES.md), [extensions](docs/EXTENSIONS.md), [releasing and installers](docs/RELEASING.md), the [design plan](docs/PLAN.md) and [third-party licenses](NOTICE.md).

## License

Apache-2.0. See [LICENSE](LICENSE).
