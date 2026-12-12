# Third-party notices

Novara is licensed under Apache-2.0 (see `LICENSE`). It includes the following third-party data and code. The full license texts of every included package are collected in `public/third-party-licenses.txt` (regenerate it with `npm run licenses`), which ships inside the app and is shown under Help → About → Third-party licenses.

## Spelling dictionaries (Hunspell format, via the `dictionary-*` npm packages)
- English (US) and English (UK): MIT and BSD licenses.
- Spanish: GPL-3.0, LGPL-3.0 or MPL-1.1 (used under MPL-1.1).
- French: MPL-2.0.
- German: GPL-2.0 or GPL-3.0.
- Portuguese: LGPL-3.0 or MPL-2.0 (used under MPL-2.0).
- Italian: GPL-3.0.

The dictionaries are unmodified word lists loaded as data at runtime. Their sources are published at https://github.com/wooorm/dictionaries.

## Fonts
- Bundled for writing (via the `@fontsource` packages), under the SIL Open Font License 1.1: Literata, Source Sans 3, EB Garamond, Lora, Crimson Pro, Merriweather, Cormorant Garamond, Inter, Open Sans, Playfair Display, Libre Baskerville, Courier Prime and Caveat.
- Special Elite, under the Apache License 2.0.
- Embedded in the PDF typesetter (via `typst-assets`): Libertinus Serif, New Computer Modern and DejaVu Sans Mono, under the SIL Open Font License 1.1 and the DejaVu/Bitstream Vera license.

## Typesetting
- [Typst](https://github.com/typst/typst) (Apache-2.0), embedded for PDF export.

## Libraries
React, TipTap/ProseMirror, Zustand, marked, docx, JSZip, nspell, Lucide icons, Tauri and the Rust crates they depend on, under their own MIT, Apache-2.0, BSD, ISC, Zlib or similar licenses.
