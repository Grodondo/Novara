export type FontGroup = "Book serif" | "Sans serif" | "Typewriter" | "Display and handwriting";

export interface EditorFont {
  id: string;
  label: string;
  /** CSS font-family value; system fonts fall back gracefully when not installed. */
  css: string;
  group: FontGroup;
}

/** Fonts marked "bundled" ship inside the app, so they look the same on every computer and work offline. */
export const EDITOR_FONTS: EditorFont[] = [
  { id: "literata", label: "Literata", css: "'Literata Variable', Georgia, serif", group: "Book serif" },
  { id: "eb-garamond", label: "EB Garamond", css: "'EB Garamond Variable', Garamond, Georgia, serif", group: "Book serif" },
  { id: "lora", label: "Lora", css: "'Lora Variable', Georgia, serif", group: "Book serif" },
  { id: "crimson", label: "Crimson Pro", css: "'Crimson Pro Variable', Georgia, serif", group: "Book serif" },
  { id: "merriweather", label: "Merriweather", css: "'Merriweather Variable', Georgia, serif", group: "Book serif" },
  { id: "baskerville", label: "Libre Baskerville", css: "'Libre Baskerville', Georgia, serif", group: "Book serif" },
  { id: "cormorant", label: "Cormorant Garamond", css: "'Cormorant Variable', Garamond, Georgia, serif", group: "Book serif" },
  { id: "georgia", label: "Georgia", css: "Georgia, 'Times New Roman', serif", group: "Book serif" },
  { id: "times", label: "Times New Roman", css: "'Times New Roman', Times, serif", group: "Book serif" },
  { id: "garamond", label: "Garamond (if installed)", css: "Garamond, 'EB Garamond', Georgia, serif", group: "Book serif" },
  { id: "cambria", label: "Cambria", css: "Cambria, Georgia, serif", group: "Book serif" },
  { id: "palatino", label: "Palatino", css: "'Palatino Linotype', 'Book Antiqua', Palatino, serif", group: "Book serif" },
  { id: "source-sans", label: "Source Sans", css: "'Source Sans 3 Variable', Arial, sans-serif", group: "Sans serif" },
  { id: "inter", label: "Inter", css: "'Inter Variable', Arial, sans-serif", group: "Sans serif" },
  { id: "open-sans", label: "Open Sans", css: "'Open Sans Variable', Arial, sans-serif", group: "Sans serif" },
  { id: "arial", label: "Arial", css: "Arial, Helvetica, sans-serif", group: "Sans serif" },
  { id: "calibri", label: "Calibri", css: "Calibri, Carlito, Arial, sans-serif", group: "Sans serif" },
  { id: "verdana", label: "Verdana", css: "Verdana, Geneva, sans-serif", group: "Sans serif" },
  { id: "courier-prime", label: "Courier Prime", css: "'Courier Prime', 'Courier New', monospace", group: "Typewriter" },
  { id: "special-elite", label: "Special Elite", css: "'Special Elite', 'Courier New', monospace", group: "Typewriter" },
  { id: "courier", label: "Courier New", css: "'Courier New', Courier, monospace", group: "Typewriter" },
  { id: "playfair", label: "Playfair Display", css: "'Playfair Display Variable', Georgia, serif", group: "Display and handwriting" },
  { id: "caveat", label: "Caveat (handwriting)", css: "'Caveat', cursive", group: "Display and handwriting" },
];

export const FONT_GROUPS: FontGroup[] = ["Book serif", "Sans serif", "Typewriter", "Display and handwriting"];

export const editorFont = (id: string | undefined): EditorFont => EDITOR_FONTS.find((f) => f.id === id) ?? EDITOR_FONTS[0];

export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
