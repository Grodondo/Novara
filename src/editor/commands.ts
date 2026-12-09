import { Extension, type Editor } from "@tiptap/core";

const MAX_INDENT = 8;
const INDENT_PT = 36;
const BLOCKS = ["paragraph", "heading"];

/** Paragraph-level formatting that Google Docs has and plain HTML doesn't: indent level and line spacing. */
export const ParagraphFormat = Extension.create({
  name: "paragraphFormat",
  addKeyboardShortcuts() {
    // Same shortcut as Google Docs' "Clear formatting".
    return { "Mod-\\": () => (clearFormatting(this.editor), true) };
  },
  addGlobalAttributes() {
    return [
      {
        types: BLOCKS,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => Number(el.getAttribute("data-indent")) || 0,
            renderHTML: (attrs) => (attrs.indent ? { "data-indent": attrs.indent, style: `margin-left: ${attrs.indent * INDENT_PT}pt` } : {}),
          },
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
        },
      },
    ];
  },
});

export type ParagraphStyle = "p" | "h1" | "h2" | "h3" | "quote";

export function currentStyle(editor: Editor): ParagraphStyle {
  if (editor.isActive("heading", { level: 1 })) return "h1";
  if (editor.isActive("heading", { level: 2 })) return "h2";
  if (editor.isActive("heading", { level: 3 })) return "h3";
  if (editor.isActive("blockquote")) return "quote";
  return "p";
}

export function setParagraphStyle(editor: Editor, style: ParagraphStyle) {
  const chain = editor.chain().focus();
  if (style === "quote") chain.toggleBlockquote().run();
  else if (style === "p") chain.setParagraph().lift("blockquote").run();
  else chain.setHeading({ level: Number(style[1]) as 1 | 2 | 3 }).run();
}

/** Moves paragraphs one indent level in or out; list items sink or lift instead. */
export function changeIndent(editor: Editor, delta: 1 | -1) {
  if (editor.isActive("listItem")) {
    const chain = editor.chain().focus();
    if (delta > 0) chain.sinkListItem("listItem").run();
    else chain.liftListItem("listItem").run();
    return;
  }
  editor
    .chain()
    .focus()
    .command(({ tr, state, dispatch }) => {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (BLOCKS.includes(node.type.name)) {
          const indent = Math.min(MAX_INDENT, Math.max(0, (node.attrs.indent ?? 0) + delta));
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent });
        }
      });
      dispatch?.(tr);
      return true;
    })
    .run();
}

export function setLineHeight(editor: Editor, value: number | null) {
  editor
    .chain()
    .focus()
    .command(({ tr, state, dispatch }) => {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (BLOCKS.includes(node.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, lineHeight: value });
      });
      dispatch?.(tr);
      return true;
    })
    .run();
}

/** Back to plain default text: no marks (links are kept), normal paragraph, left aligned, no indent or custom spacing. */
export function clearFormatting(editor: Editor) {
  editor
    .chain()
    .focus()
    .unsetBold()
    .unsetItalic()
    .unsetUnderline()
    .unsetStrike()
    .unsetColor()
    .unsetBackgroundColor()
    .unsetFontFamily()
    .unsetFontSize()
    .removeEmptyTextStyle()
    .clearNodes()
    .unsetTextAlign()
    .command(({ tr, state, dispatch }) => {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (BLOCKS.includes(node.type.name) && (node.attrs.indent || node.attrs.lineHeight)) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: 0, lineHeight: null });
        }
      });
      dispatch?.(tr);
      return true;
    })
    .run();
}

export function setFontSize(editor: Editor, pt: number) {
  editor.chain().focus().setFontSize(`${pt}pt`).run();
}
