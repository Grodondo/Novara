import { t } from "../i18n";
export type ExportFormat = "pdf" | "docx" | "epub" | "html" | "md" | "txt";
export type PageSize = "a4" | "a5" | "letter" | "6x9" | "5.5x8.5" | "5x8";
export type PresetId = "paperback" | "pocket" | "manuscript" | "a5" | "ebook";
export type MarginLevel = "narrow" | "normal" | "wide";

export interface ExportSettings {
  format: ExportFormat;
  preset: PresetId | "custom";
  titlePage: boolean;
  copyrightPage: boolean;
  dedication: boolean;
  toc: boolean;
  numberChapters: boolean;
  chapterLabel: string;
  sceneBreak: string;
  sceneTitles: boolean;
  pageSize: PageSize;
  font: string;
  fontSize: number;
  lineSpacing: number;
  justify: boolean;
  indent: boolean;
  margins: MarginLevel;
  pageNumbers: boolean;
  runningHeader: boolean;
  chapterNewPage: boolean;
  smartQuotes: boolean;
  /** The book's cover picture as the first page. */
  cover: boolean;
  /** The book's maps on pages at the end. */
  maps: boolean;
  /** Book-relative paths (documents or folders) left out of the export. */
  excluded: string[];
}

export interface FontChoice {
  id: string;
  label: string;
  /** Typst font fallbacks; the first one installed wins, Libertinus Serif is bundled. */
  typst: string[];
  word: string;
  css: string;
}

export const FONTS: FontChoice[] = [
  { id: "libertinus", label: "Libertinus Serif (built in)", typst: ["Libertinus Serif"], word: "Times New Roman", css: "Georgia, serif" },
  { id: "garamond", label: "Garamond", typst: ["Garamond", "EB Garamond", "Libertinus Serif"], word: "Garamond", css: "Garamond, Georgia, serif" },
  { id: "georgia", label: "Georgia", typst: ["Georgia", "Libertinus Serif"], word: "Georgia", css: "Georgia, serif" },
  { id: "palatino", label: "Palatino", typst: ["Palatino Linotype", "Book Antiqua", "Libertinus Serif"], word: "Palatino Linotype", css: "'Palatino Linotype', serif" },
  { id: "times", label: "Times New Roman", typst: ["Times New Roman", "Libertinus Serif"], word: "Times New Roman", css: "'Times New Roman', serif" },
  { id: "courier", label: "Courier (manuscript)", typst: ["Courier New", "Courier Prime", "DejaVu Sans Mono"], word: "Courier New", css: "'Courier New', monospace" },
];

export const fontOf = (id: string): FontChoice => FONTS.find((f) => f.id === id) ?? FONTS[0];

export const PAGE_SIZES: Record<PageSize, { label: string; widthIn: number; heightIn: number }> = {
  "6x9": { label: t("Trade paperback · 6 × 9 in"), widthIn: 6, heightIn: 9 },
  "5.5x8.5": { label: t("Digest · 5.5 × 8.5 in"), widthIn: 5.5, heightIn: 8.5 },
  "5x8": { label: t("Pocket · 5 × 8 in"), widthIn: 5, heightIn: 8 },
  a5: { label: t("A5 · 148 × 210 mm"), widthIn: 5.83, heightIn: 8.27 },
  a4: { label: t("A4 · 210 × 297 mm"), widthIn: 8.27, heightIn: 11.69 },
  letter: { label: t("US Letter · 8.5 × 11 in"), widthIn: 8.5, heightIn: 11 },
};

export const DEFAULT_EXPORT: ExportSettings = {
  format: "pdf",
  preset: "paperback",
  titlePage: true,
  copyrightPage: true,
  dedication: true,
  toc: true,
  numberChapters: false,
  chapterLabel: "Chapter",
  sceneBreak: "* * *",
  sceneTitles: false,
  pageSize: "6x9",
  font: "libertinus",
  fontSize: 11,
  lineSpacing: 1.2,
  justify: true,
  indent: true,
  margins: "normal",
  pageNumbers: true,
  runningHeader: true,
  chapterNewPage: true,
  smartQuotes: true,
  cover: true,
  maps: true,
  excluded: [],
};

const BOOK_LAYOUT = {
  justify: true,
  indent: true,
  margins: "normal",
  pageNumbers: true,
  runningHeader: true,
  chapterNewPage: true,
  titlePage: true,
  copyrightPage: true,
  dedication: true,
  toc: true,
  smartQuotes: true,
  font: "libertinus",
} as const satisfies Partial<ExportSettings>;

export const PRESETS: Record<PresetId, { label: string; note: string; settings: Partial<ExportSettings> }> = {
  paperback: {
    label: t("Paperback"),
    note: t("Trade 6 × 9, justified, running headers"),
    settings: { ...BOOK_LAYOUT, pageSize: "6x9", fontSize: 11, lineSpacing: 1.2 },
  },
  pocket: {
    label: t("Pocket"),
    note: t("Compact 5 × 8 for small print runs"),
    settings: { ...BOOK_LAYOUT, pageSize: "5x8", fontSize: 10.5, lineSpacing: 1.15 },
  },
  a5: {
    label: "A5",
    note: t("European standard book size"),
    settings: { ...BOOK_LAYOUT, pageSize: "a5", fontSize: 11, lineSpacing: 1.2 },
  },
  manuscript: {
    label: t("Manuscript"),
    note: t("Standard submission format: Courier, double spaced"),
    settings: {
      ...BOOK_LAYOUT,
      pageSize: "letter",
      font: "courier",
      fontSize: 12,
      lineSpacing: 2,
      justify: false,
      copyrightPage: false,
      dedication: false,
      toc: false,
      cover: false,
      maps: false,
    },
  },
  ebook: {
    label: t("E-book / web"),
    note: t("Reflowable text for EPUB and HTML"),
    settings: { titlePage: true, copyrightPage: true, dedication: true, toc: true, chapterNewPage: true, smartQuotes: true, indent: true, justify: false },
  },
};

export function withPreset(settings: ExportSettings, preset: PresetId): ExportSettings {
  return { ...settings, ...PRESETS[preset].settings, preset };
}

export interface Margins {
  top: number;
  bottom: number;
  inside: number;
  outside: number;
}

/** Page margins in inches. Book sizes get a wider inner (binding) margin. */
export function marginsFor(size: PageSize, level: MarginLevel): Margins {
  const large = size === "a4" || size === "letter";
  const base = large ? 1 : 0.75;
  const k = level === "narrow" ? 0.8 : level === "wide" ? 1.25 : 1;
  return large
    ? { top: base * k, bottom: base * k, inside: base * k, outside: base * k }
    : { top: base * k, bottom: (base + 0.1) * k, inside: base * 1.25 * k, outside: base * k };
}
