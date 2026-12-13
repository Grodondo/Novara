# Novara feature guide

The complete, detailed list of what Novara does, with developer notes. For an overview, see the [README](../README.md).

A fast, **local-first, open-source** app for writing books. No cloud, no accounts, no telemetry: your book is a plain folder on your disk, and the app is a single `.exe` you double-click.

Built with **Tauri 2 (Rust) + React + TypeScript + TipTap + Typst**. Licensed under Apache-2.0 (see [NOTICE.md](../NOTICE.md) for bundled dictionaries and fonts).

## What works today

**Writing, like Google Docs**
- A white page on a grey canvas, a Google Docs-style header (logo, editable book title, "Saved on this computer", then the menu bar: File, Edit, View, Insert, Format, Tools, Extensions, Help) and a formatting toolbar: styles, fonts, sizes, bold, italic, underline, strikethrough, colours, alignment, line spacing, lists, indent, clear formatting, zoom, undo and redo. The usual shortcuts work (Help → Keyboard shortcuts).
- **Pictures in the text**, as in Google Docs: the toolbar's picture button or Insert → Picture in the text…, or paste an image from the clipboard. Click a picture to resize it (drag the corner or S/M/L/Full) and align it left, centre or right. The file is copied into the book's hidden `.assets` folder and the page keeps only its path, size and alignment (`<img data-asset="…">`), so documents stay plain HTML. Pictures are included in PDF, Word, EPUB and HTML exports (Markdown and plain text leave them out).
- **Page layout:** the book is shown as separate pages with margins and page numbers, like Google Docs. Turn it off for one continuous page (View → Show page layout, or Book settings → Text style, which also lets you pick Letter or A4).
- Each book has a default text style (Book settings → Text style), such as a Docs-like "Document" look or an indented "Novel" look.
- Autosave, word counts (Tools → Word count), inline document title.
- **Sidebar** hides with the button at the top-right of the sidebar and comes back with the button right before the undo arrow in the toolbar (or beside the back arrow on pages without a toolbar). Ctrl+Shift+\ toggles it too, and Ctrl+O jumps to any page, character, map or image.
- **Clear formatting** (toolbar, Edit menu or Ctrl+\) returns the selected text to the plain default style.

**Organizing, like Windows folders**
- One tree with five sections (Manuscript, Characters, Places and maps, Notes, Research). Nested folders, documents, character cards and images anywhere; **drag items to reorder or move them, in or out of folders, with everything inside them** (or right-click → Move out of folder); rename inline (double-click or F2); word counts per folder.
- What you see in the app is what you see in Windows Explorer, so git, backups and sync just work.

**Notes, places and research: everything connects (the Obsidian way)**
- Type `[[` in any page to link to a note, character, place or image (`[[Name|shown text]]` works too). Links to things that do not exist yet are dashed; click one to create it. Hovering a link previews the page; clicking a character link fans out their details.
- **Notes, Places and maps and Research pages look and read like Obsidian pages:** a flat, readable column in the interface font with no paper sheet or page breaks, and no formatting bar unless you ask for it (the **T** button; Markdown shortcuts such as `# `, `**bold**` and `- ` work as you type). Manuscript pages keep the Google Docs look.
- The **right-hand panel** (panel button at the top of a note, or the link button on the manuscript toolbar, or View) has Obsidian's tabs: **Backlinks** (linked mentions with context, plus unlinked mentions with a one-click *Link* button), **Outgoing links** (with "not created yet" pages and the characters named in the page), **Tags** and **Outline**.
- The hubs (Notes, Places and maps, Research) give search, tags, a list with excerpts and link counts, and a "Whole book" switch. Notes also has *Today's note* (daily notes). For the big picture, use a **canvas** (below).
- Characters keep their own folder, card and radial view; the notes system links to them like any other page.
- **Canvas** (Notes → New canvas, or File → New canvas): an infinite Obsidian-style board. Pan by dragging, zoom with the wheel, double-click to write a card, bring in pages, characters, maps and pictures from the bottom toolbar, and join cards with curved arrows by dragging from the dots on a card's sides (letting go on empty space starts a new card). Cards can be coloured and resized; page cards show the page's text live. Canvases are plain `.canvas.json` files and count as links in backlinks.
- **Find and replace in the book** (Edit → Find and replace in the book…, `Ctrl+Shift+F`): searches every page (or the manuscript only) with match case and whole words, shows each match in context, and replaces in one page or everywhere. Only the words are changed, never the formatting, and a snapshot is taken first so a replace can always be undone.
- **Version history** (File → Version history…): snapshots of every page, kept in a hidden `.history` folder in the book. One is taken automatically about twice a day (the last 20 are kept), before every replace or restore, and whenever you press *Take snapshot*. Pick one to see which pages were edited, deleted or created since, and restore a single page, a deleted page, or everything.
- **Import** (File → Import a Word or Markdown file…): Word (.docx), Markdown, plain text and HTML, cut into one page per chapter at the top-level headings (or kept whole). Pictures inside a Word file are not imported.
- **Characters in scenes**: the last tab of the connections panel lists who is named on the current page and, for every character, the scenes they appear in.
- **Book overview** (View → Book overview, `Ctrl+Shift+O`, or the network icon at the top of the sidebar): the global canvas. It fills itself with every character, chapter, scene, place, map, note, canvas and research page, grouped in bands, and draws the links between them (`[[links]]`, character names and aliases in scenes, canvas cards, map pins). Hover a card to light up what it connects to, including the characters who appear in a scene. Click to open, drag to arrange (positions are remembered in a hidden `.overview.json`), filter by section or search, switch the lines off, or *Tidy up* to start over. New pages appear by themselves, so there is nothing to maintain.
- **Calendar** (View → Calendar, `Ctrl+Shift+K`, the calendar icon at the top of the sidebar, or the *Your world* tiles on the book's home page): a month grid of the world's days. Click a day to add an event; events with only a year or month sit above the grid. The calendar is either Earth's (real months, leap years, weeks from Monday) or one of your own: named months of any length, your own weekdays, and era suffixes for years such as "29 AG" / "200 BG". You can mark the story's "today" there.
- **Timeline** (View → Timeline, `Ctrl+Shift+Y`): the same events on one line across the whole history. Drag to pan, scroll to zoom around the pointer (months appear when you zoom in), and double-click to add an event. Eras show as coloured bands, events that last a while show as bars, and a list beside the line, grouped by era, finds and edits them. Events have a title, a date or date range (year, month and day are each optional), notes, a colour, and links to characters, places or pages. Calendar and timeline share a hidden `.world.json` in the book folder.
- **Maps** (Places and maps → New map…, or right-click a folder → New map…): either **draw a map** or **use an image**. A map is a folder holding its picture and a `Map.map.json`, so moving the folder keeps everything together.
  - *Drawing a map* (a simpler take on Wonderdraft): start from an empty sea or a generated **continent**, then shape it with the land brush. The panel on the right only shows the tool in hand, with icons that name themselves when hovered; the map's look lives behind its cog. Coasts are rugged by procedural noise, with bays, headlands and little offshore islets; a **Roughness** slider sets how wild each stroke is, and *Erase* gets the same ragged edge as *Paint*. *Smooth* rounds off spikes and closes cracks. The same brush paints **colour zones**, **climates** (arid, green, cold) and **altitude** (raised ground is shaded like relief, and can be lowered again); colour stays inside the coast. paths cover rivers (which wander and widen towards the sea), roads, trails, borders and sea routes; a library of 27 hand-inked symbols (mountains and ranges, hills, volcanoes, trees, palms, swamps, dunes, villages, towns, cities, castles, forts, towers, temples, ruins, ports, lighthouses, mines, caves, camps, bridges, standing stones, windmills, ships, a compass rose) scatters or places one by one; labels can be bent along an arc. The Select tool moves, resizes and deletes anything you placed; undo and redo (`Ctrl+Z`, `Ctrl+Shift+Z`) cover every step, and the keys `V B E M R C A P Y T` switch tools. In the settings cog: four styles (Parchment, Atlas, Ink, Night) that can be changed at any time, with sliders for the shallows, coast ink, paper grain and vignette, wave lines along the coast, a square or hex grid and a frame. Everything is saved automatically, and the finished picture is kept as `Map.jpg` next to the map file.
  - *Pins* work on both kinds, in the World Anvil style. Switch to **Pins** (drawn maps) or just use the map (image maps): drop pins (double-click the map or *Add pin*), drag them, give each a title, description, colour and a link to a page, and click a pin for its card with *Open*, *Edit* and *Delete*. A pin can also carry **pictures** (optional): add them in the pin's *Edit* form and they appear in its card when you click that spot on the map; click one to enlarge it. A pin list lets you jump between pins. The Places and maps hub shows all maps as a gallery.

**Characters**
- **The Characters section is a gallery of cards**: each character shows their portrait (or a colour panel with their icon), name, role and age, a few lines of summary, their other names and how many scenes they appear in. Plain sub-folders become groups. **Clicking a character, in the sidebar or in the gallery, opens their character card straight away.**
- A character is a **folder** named after them, shown in the tree with a filled profile bust on a disc in their colour (never their portrait). Inside: a **Character card** (name, aliases, role, age, colour, summary, appearance, personality, backstory, custom facts, design gallery), any documents you add and their images. Setting or replacing a portrait **renames the file to `Portrait`** and deletes the old picture (when you promote one of the other images, the old portrait moves to the other images instead).
- **Click a character's name in the text** and their details fan out around it as cards joined by lines: portrait, any other images, role, aliases, summary, facts, where they appear. **Click a picture to enlarge it** (zoom, drag to look around, arrow keys to flip through their pictures; small pictures are scaled up to fit the window) and **click the name to rename the character** right there. Clicking the name or portrait does not leave your document; the "Open character card" button does. Ctrl/Cmd+click on a name also opens the card.

**Try it out:** there is a made-up book, "The Salt Road", with six characters, scenes, linked notes, a pinned map, research and a canvas. It is built into the app: on the start screen press *Explore the sample book* (or Help → Open the sample book); it is copied to Documents/Novara. The first time a book opens, a short tour points out the main areas (Help → Take the tour repeats it). The source lives in [samples/](../samples/); regenerate it with `npm run sample` (a test fails if it drifts out of date). The sample ships without portraits: drop a `Portrait.png` (or `.jpg`, …) into a character's folder under `samples/` and it is used automatically, and `npm run sample` keeps those files.

**Optional extras:** *Tools → Writing goals* (daily and total word targets, a deadline, a 14-day chart and streaks; a small progress chip appears in the status bar only once a daily goal is set); a **corkboard** view of any Manuscript folder (summary on each card, drag cards to reorder); **comments** on selected words (Insert → Comment, Ctrl+Alt+M; listed in the connections panel; never exported; View → Comments in the text hides them); **focus mode** (View → Focus mode, Esc to leave); EPUB files can be imported as well as exported.

**Page titles, toolbar and small screens:** click a page title and the formatting toolbar styles the title (font, size, colour, alignment…); View → Formatting toolbar hides the toolbar for reading. On tablets and phones the sidebar becomes a slide-over drawer, sheets shrink to the screen width (phones reflow the text) and touch targets grow.

**Exporting with the cover and maps:** the export dialog can put the book's cover on the first page (PDF, Word, EPUB cover metadata, HTML) and add every map of the book, with its name, as pages at the end.

**Your library:** the start screen is a catalogue of your books, newest first, each shown as a book with its **cover**, author, word count and when you last opened it. Give a book a cover in Book settings → Details (any picture; it is cropped to the shape of a cover and the title and author are printed over it, at the bottom, top or middle, or left off when your picture already has them). The cover is a hidden file in the book folder, so it travels with the book. Click a book to open it, or its gear to open it straight into the book's settings; the ✕ takes it off the list without touching the files. Books whose folder has gone are shown dimmed. With no books yet, the screen is about beginning your first one. The logo at the top left always takes you back to the library.

**App language** (View → Language, or the picker on the welcome screen): English, Español, Français, Deutsch, Português, Italiano, 简体中文, 日本語. The first time it starts, Novara uses the language chosen in the installer, otherwise the system language. Switching restarts the interface and comes back to the open book and page. The language of each book (spelling, quotes) is a separate setting.

**Updates** (Help → Check for updates): a few seconds after starting, Novara asks the latest GitHub release whether there is a newer version and offers *Install and restart*; your work is saved first. Nothing about you or your books is sent. Help → Check for updates automatically turns the start-up check off. Help → About shows the version and the third-party licenses.

**Themes** (View → Theme): White, Warm yellow, Sage, Slate, Rose, Dark, Midnight, Espresso, Forest, or match the system, plus accent colours.

**Spelling and autocorrect** (Book settings → Writing aids)
- Offline spellcheck with bundled dictionaries (English US/UK, Spanish, French, German, Portuguese, Italian). **It follows the language of the book**, which you choose when you create the book (and can change in Book settings); the same language also drives autocorrect, quotation marks, and spell checking in the other text boxes. Right-click a word for suggestions or *Add to the dictionary*. Character names are never flagged.
- Autocorrect while typing: smart quotes for the book's language, `--` to em dash, `...` to ellipsis, common typos, sentence capitals (not after a closing quote), double spaces. **Backspace right after a correction undoes it.**

**Export** (Export button or File → Export)
- **PDF** typeset by the embedded Typst engine, **Word (.docx)**, **EPUB**, **HTML**, **Markdown**, **plain text**. Presets: Paperback 6×9, Pocket 5×8, A5, Manuscript, E-book. Title page, copyright, dedication, contents, chapter numbering, scene breaks, fonts, margins, per-chapter include/exclude.

Planned next: PDF preview check in the real app, corkboard, snapshots (version history), project-wide search, See [docs/PLAN.md](PLAN.md). Extensions (sandboxed scripts and MCP servers) are documented in [docs/EXTENSIONS.md](EXTENSIONS.md).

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

Put your own artwork in [branding/](../branding): `icon.png` (the program icon; it can be taller than wide) and `logo.png` (the small logo at the top left, which also takes you back to the library), then run `npm run icons`. See [branding/README.md](../branding/README.md).

## Development

Requirements: Node 20+, [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev      # run the desktop app
npm test               # frontend unit tests
npm run build          # typecheck + production frontend build
npm run sample         # regenerate samples/ (the sample book kept in the repository)
cargo test --manifest-path src-tauri/Cargo.toml   # backend tests (includes a real PDF typeset)
npm run tauri build -- --no-bundle                # standalone exe: src-tauri/target/release/novara.exe
npm run exe            # rebuild the exe with the latest code (closes a running Novara first) and launch it
npm run exe -- --no-launch   # same, without launching
npm run tauri build    # installers
```

The exe embeds the interface at build time, so it only shows new changes after it is rebuilt: run `npm run exe` after changing code.

To look at the PDF layout while developing, write the Typst source with `BOOK_TYP_OUT=<dir> npm test`, then typeset it with `BOOK_TYP_DIR=<dir> cargo test compiles_generated_books -- --ignored`.

The release exe is self-contained (UI, dictionaries and the PDF engine are embedded). It uses the WebView2 runtime that ships with Windows 10/11.

The Rust side is intentionally small: a sandboxed file API (paths cannot escape the book folder, writes are atomic, moves never overwrite) and the PDF engine. Book logic lives in `src/lib`, the editor in `src/editor`, exporters in `src/export`.
