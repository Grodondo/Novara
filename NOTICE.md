# Third-party notices

This app is licensed under Apache-2.0 (see `LICENSE`). It bundles the following third-party data and code.

## Spelling dictionaries (Hunspell format, via the `dictionary-*` npm packages)
- English (US) and English (UK): MIT and BSD licenses.
- Spanish: GPL-3.0, LGPL-3.0 or MPL-1.1 (used under MPL-1.1 / LGPL-3.0 as data).
- French: MPL-2.0.
- German: GPL-2.0 or GPL-3.0 (data only).
- Portuguese: LGPL-3.0 or MPL-2.0.
- Italian: GPL-3.0.

The dictionaries are separate data files loaded at runtime; the license texts ship with the packages in `node_modules/dictionary-*/license`. If a license is a concern for your distribution, remove that language from `src/lib/spell.ts`.

## Fonts
- Literata and Source Sans 3 (SIL Open Font License 1.1), via `@fontsource-variable`.
- Libertinus Serif and other fonts embedded by the Typst engine (SIL Open Font License 1.1).

## Typesetting
- [Typst](https://github.com/typst/typst) (Apache-2.0), embedded for PDF export.

## Libraries
React, TipTap/ProseMirror, Zustand, marked, docx, JSZip, nspell and Tauri, under their respective MIT or Apache-2.0 licenses.
