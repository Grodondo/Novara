import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ImagePlus, Link2, PanelLeftOpen, RemoveFormatting } from "lucide-react";
import { type ReactNode } from "react";
import { EDITOR_FONTS, FONT_SIZES, editorFont } from "../lib/fonts";
import { useStore } from "../lib/store";
import { DEFAULT_TEXT_STYLE } from "../lib/types";
import { changeIndent, clearFormatting, currentStyle, setFontSize, setLineHeight, setParagraphStyle, type ParagraphStyle } from "./commands";
import { insertPickedPicture } from "./pictures";

const STYLE_LABELS: Record<ParagraphStyle, string> = { p: "Normal text", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", quote: "Quote" };
const LINE_SPACINGS = [1, 1.15, 1.5, 2];
const ZOOMS = [50, 75, 90, 100, 110, 125, 150, 200];

/** Buttons must not steal focus from the page, or the selection is lost. */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

function Btn({ label, title, active, disabled, onClick, children, className = "" }: { label?: string; title: string; active?: boolean; disabled?: boolean; onClick: () => void; children?: ReactNode; className?: string }) {
  return (
    <button className={`tb-btn${active ? " on" : ""} ${className}`} title={title} aria-label={title} aria-pressed={active} disabled={disabled} onMouseDown={keepFocus} onClick={onClick}>
      {children ?? label}
    </button>
  );
}

const Divider = () => <span className="tb-divider" aria-hidden />;

export function Toolbar({ editor }: { editor: Editor }) {
  const meta = useStore((s) => s.meta);
  const zoom = useStore((s) => s.zoom);
  const setZoom = useStore((s) => s.setZoom);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const linksPanel = useStore((s) => s.linksPanel);
  const toggleLinksPanel = useStore((s) => s.toggleLinksPanel);
  const base = { ...DEFAULT_TEXT_STYLE, ...meta?.textStyle };

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const textStyle = e.getAttributes("textStyle") as { fontFamily?: string; fontSize?: string; color?: string; backgroundColor?: string };
      const block = e.getAttributes(e.isActive("heading") ? "heading" : "paragraph") as { lineHeight?: string | null };
      return {
        style: currentStyle(e),
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        left: e.isActive({ textAlign: "left" }),
        center: e.isActive({ textAlign: "center" }),
        right: e.isActive({ textAlign: "right" }),
        justify: e.isActive({ textAlign: "justify" }),
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        fontFamily: textStyle.fontFamily ?? "",
        fontSize: parseFloat(textStyle.fontSize ?? "") || 0,
        color: textStyle.color ?? "",
        background: textStyle.backgroundColor ?? "",
        lineHeight: block.lineHeight ?? "",
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      };
    },
  });

  const size = s.fontSize || base.size;
  const familyId = EDITOR_FONTS.find((f) => f.css === s.fontFamily)?.id ?? "";
  const chain = () => editor.chain().focus();

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {!sidebarOpen && (
        <>
          <Btn title="Show sidebar (Ctrl+Shift+\)" onClick={toggleSidebar}>
            <PanelLeftOpen size={17} strokeWidth={1.9} />
          </Btn>
          <Divider />
        </>
      )}
      <Btn title="Undo (Ctrl+Z)" label="↶" disabled={!s.canUndo} onClick={() => chain().undo().run()} />
      <Btn title="Redo (Ctrl+Y)" label="↷" disabled={!s.canRedo} onClick={() => chain().redo().run()} />
      <Divider />

      <select className="tb-select zoom" title="Zoom" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
        {(ZOOMS.includes(zoom) ? ZOOMS : [...ZOOMS, zoom].sort((a, b) => a - b)).map((z) => (
          <option key={z} value={z}>
            {z}%
          </option>
        ))}
      </select>
      <Divider />

      <select className="tb-select styles" title="Paragraph style" value={s.style} onChange={(e) => setParagraphStyle(editor, e.target.value as ParagraphStyle)}>
        {(Object.keys(STYLE_LABELS) as ParagraphStyle[]).map((k) => (
          <option key={k} value={k}>
            {STYLE_LABELS[k]}
          </option>
        ))}
      </select>
      <select
        className="tb-select font"
        title="Font"
        value={familyId}
        onChange={(e) => (e.target.value ? chain().setFontFamily(editorFont(e.target.value).css).run() : chain().unsetFontFamily().run())}
      >
        <option value="">{editorFont(base.font).label}</option>
        {EDITOR_FONTS.filter((f) => f.id !== base.font).map((f) => (
          <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
            {f.label}
          </option>
        ))}
      </select>
      <Divider />

      <Btn title="Smaller text" label="−" onClick={() => setFontSize(editor, Math.max(6, Math.round(size) - 1))} />
      <select className="tb-select size" title="Font size" value={Math.round(size)} onChange={(e) => setFontSize(editor, Number(e.target.value))}>
        {(FONT_SIZES.includes(Math.round(size)) ? FONT_SIZES : [...FONT_SIZES, Math.round(size)].sort((a, b) => a - b)).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <Btn title="Larger text" label="+" onClick={() => setFontSize(editor, Math.min(96, Math.round(size) + 1))} />
      <Divider />

      <Btn title="Bold (Ctrl+B)" active={s.bold} onClick={() => chain().toggleBold().run()} className="b">
        B
      </Btn>
      <Btn title="Italic (Ctrl+I)" active={s.italic} onClick={() => chain().toggleItalic().run()} className="i">
        I
      </Btn>
      <Btn title="Underline (Ctrl+U)" active={s.underline} onClick={() => chain().toggleUnderline().run()} className="u">
        U
      </Btn>
      <Btn title="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()} className="s">
        S
      </Btn>
      <label className="tb-btn color" title="Text colour" onMouseDown={keepFocus}>
        <span style={{ borderBottomColor: s.color || "var(--ink)" }}>A</span>
        <input type="color" value={s.color || "#000000"} onChange={(e) => chain().setColor(e.target.value).run()} />
      </label>
      <label className="tb-btn color hl" title="Highlight colour" onMouseDown={keepFocus}>
        <span style={{ background: s.background || "#fff176" }}>ab</span>
        <input type="color" value={s.background || "#fff176"} onChange={(e) => chain().setBackgroundColor(e.target.value).run()} />
      </label>
      <Divider />

      <Btn title="Align left" active={s.left || (!s.center && !s.right && !s.justify)} onClick={() => chain().setTextAlign("left").run()}>
        <span className="glyph align-left" />
      </Btn>
      <Btn title="Center" active={s.center} onClick={() => chain().setTextAlign("center").run()}>
        <span className="glyph align-center" />
      </Btn>
      <Btn title="Align right" active={s.right} onClick={() => chain().setTextAlign("right").run()}>
        <span className="glyph align-right" />
      </Btn>
      <Btn title="Justify" active={s.justify} onClick={() => chain().setTextAlign("justify").run()}>
        <span className="glyph align-justify" />
      </Btn>
      <select className="tb-select spacing" title="Line spacing" value={s.lineHeight} onChange={(e) => setLineHeight(editor, e.target.value ? Number(e.target.value) : null)}>
        <option value="">{base.lineHeight}</option>
        {LINE_SPACINGS.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <Divider />

      <Btn title="Bulleted list" active={s.bullet} onClick={() => chain().toggleBulletList().run()}>
        <span className="glyph list-bullet" />
      </Btn>
      <Btn title="Numbered list" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}>
        <span className="glyph list-number" />
      </Btn>
      <Btn title="Decrease indent" onClick={() => changeIndent(editor, -1)}>
        <span className="glyph indent-out" />
      </Btn>
      <Btn title="Increase indent" onClick={() => changeIndent(editor, 1)}>
        <span className="glyph indent-in" />
      </Btn>
      <Btn title="Insert picture" onClick={() => void insertPickedPicture(editor)}>
        <ImagePlus size={17} strokeWidth={1.9} />
      </Btn>
      <Divider />
      <Btn title="Clear formatting: back to plain default text (Ctrl+\)" onClick={() => clearFormatting(editor)}>
        <RemoveFormatting size={17} strokeWidth={1.9} />
      </Btn>
      <Divider />
      <Btn title={linksPanel ? "Hide connections" : "Show connections: backlinks, tags, outline"} active={linksPanel} onClick={toggleLinksPanel}>
        <Link2 size={17} strokeWidth={1.9} />
      </Btn>
    </div>
  );
}
