export interface EditorFont {
  id: string;
  label: string;
  /** CSS font-family value; system fonts fall back gracefully when not installed. */
  css: string;
}

export const EDITOR_FONTS: EditorFont[] = [
  { id: "literata", label: "Literata", css: "'Literata Variable', Georgia, serif" },
  { id: "source-sans", label: "Source Sans", css: "'Source Sans 3 Variable', Arial, sans-serif" },
  { id: "georgia", label: "Georgia", css: "Georgia, 'Times New Roman', serif" },
  { id: "times", label: "Times New Roman", css: "'Times New Roman', Times, serif" },
  { id: "garamond", label: "Garamond", css: "Garamond, 'EB Garamond', Georgia, serif" },
  { id: "cambria", label: "Cambria", css: "Cambria, Georgia, serif" },
  { id: "palatino", label: "Palatino", css: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { id: "arial", label: "Arial", css: "Arial, Helvetica, sans-serif" },
  { id: "calibri", label: "Calibri", css: "Calibri, Carlito, Arial, sans-serif" },
  { id: "verdana", label: "Verdana", css: "Verdana, Geneva, sans-serif" },
  { id: "courier", label: "Courier New", css: "'Courier New', Courier, monospace" },
];

export const editorFont = (id: string | undefined): EditorFont => EDITOR_FONTS.find((f) => f.id === id) ?? EDITOR_FONTS[0];

export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
