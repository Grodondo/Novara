import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ImagePlus, Link2, MessageSquarePlus, PanelLeftOpen, RemoveFormatting } from "lucide-react";
import { startComment } from "./comments";
import { type ReactNode } from "react";
import { EDITOR_FONTS, FONT_GROUPS, FONT_SIZES, editorFont } from "../lib/fonts";
import { useStore } from "../lib/store";
import { DEFAULT_TEXT_STYLE, type TitleStyle } from "../lib/types";
import { changeIndent, clearFormatting, currentStyle, setFontSize, setLineHeight, setParagraphStyle, type ParagraphStyle } from "./commands";
import { insertPickedPicture } from "./pictures";
import { t } from "../i18n";

const STYLE_LABELS: Record<ParagraphStyle, string> = { p: t("Normal text"), h1: t("Heading 1"), h2: t("Heading 2"), h3: t("Heading 3"), quote: t("Quote") };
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
  // While a page's title is being edited, the same buttons style the title.
  const titlePath = useStore((st) => st.titleEdit);
  const setTitleStyle = useStore((st) => st.setTitleStyle);
  const T = titlePath !== null;
  const ts: TitleStyle = (titlePath && meta?.titleStyles?.[titlePath]) || {};
  const patchT = (p: Partial<TitleStyle>) => titlePath && setTitleStyle(titlePath, p);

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

  const size = T ? ts.size ?? 23 : s.fontSize || base.size;
  const familyId = T ? ts.font ?? "" : EDITOR_FONTS.find((f) => f.css === s.fontFamily)?.id ?? "";
  const applySize = (n: number) => (T ? patchT({ size: n }) : setFontSize(editor, n));
  const bold = T ? ts.bold ?? true : s.bold;
  const italic = T ? Boolean(ts.italic) : s.italic;
  const underline = T ? Boolean(ts.underline) : s.underline;
  const align = T ? ts.align ?? "left" : s.center ? "center" : s.right ? "right" : s.left ? "left" : "";
  const color = T ? ts.color ?? "" : s.color;
  const chain = () => editor.chain().focus();

  return (
    <div className="toolbar" role="toolbar" aria-label={t("Formatting")}>
      {T && <span className="tb-chip" title={t("The buttons now style the page title. Click in the text to style the text again.")}>{t("Title")}</span>}
      {!sidebarOpen && (
        <>
          <Btn title={t("Show sidebar (Ctrl+Shift+\\)")} onClick={toggleSidebar}>
            <PanelLeftOpen size={17} strokeWidth={1.9} />
          </Btn>
          <Divider />
        </>
      )}
      <Btn title={t("Undo (Ctrl+Z)")} label="↶" disabled={T || !s.canUndo} onClick={() => chain().undo().run()} />
      <Btn title={t("Redo (Ctrl+Y)")} label="↷" disabled={T || !s.canRedo} onClick={() => chain().redo().run()} />
      <Divider />

      <select className="tb-select zoom" title={t("Zoom")} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
        {(ZOOMS.includes(zoom) ? ZOOMS : [...ZOOMS, zoom].sort((a, b) => a - b)).map((z) => (
          <option key={z} value={z}>
            {z}%
          </option>
        ))}
      </select>
      <Divider />

      <select className="tb-select styles" title={t("Paragraph style")} disabled={T} value={s.style} onChange={(e) => setParagraphStyle(editor, e.target.value as ParagraphStyle)}>
        {(Object.keys(STYLE_LABELS) as ParagraphStyle[]).map((k) => (
          <option key={k} value={k}>
            {STYLE_LABELS[k]}
          </option>
        ))}
      </select>
      <select
        className="tb-select font"
        title={t("Font")}
        value={familyId}
        onChange={(e) => (T ? patchT({ font: e.target.value || undefined }) : e.target.value ? chain().setFontFamily(editorFont(e.target.value).css).run() : chain().unsetFontFamily().run())}
      >
        <option value="">{T ? t("Default title font") : editorFont(base.font).label}</option>
        {FONT_GROUPS.map((group) => (
          <optgroup key={group} label={t(group)}>
            {EDITOR_FONTS.filter((f) => f.group === group && (T || f.id !== base.font)).map((f) => (
              <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                {f.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <Divider />

      <Btn title={t("Smaller text")} label="−" onClick={() => applySize(Math.max(6, Math.round(size) - 1))} />
      <select className="tb-select size" title={t("Font size")} value={Math.round(size)} onChange={(e) => applySize(Number(e.target.value))}>
        {(FONT_SIZES.includes(Math.round(size)) ? FONT_SIZES : [...FONT_SIZES, Math.round(size)].sort((a, b) => a - b)).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <Btn title={t("Larger text")} label="+" onClick={() => applySize(Math.min(96, Math.round(size) + 1))} />
      <Divider />

      <Btn title={t("Bold (Ctrl+B)")} active={bold} onClick={() => (T ? patchT({ bold: !bold }) : chain().toggleBold().run())} className="b">
        B</Btn>
      <Btn title={t("Italic (Ctrl+I)")} active={italic} onClick={() => (T ? patchT({ italic: !italic }) : chain().toggleItalic().run())} className="i">
        I</Btn>
      <Btn title={t("Underline (Ctrl+U)")} active={underline} onClick={() => (T ? patchT({ underline: !underline }) : chain().toggleUnderline().run())} className="u">
        U</Btn>
      <Btn title={t("Strikethrough")} disabled={T} active={s.strike} onClick={() => chain().toggleStrike().run()} className="s">
        S</Btn>
      <label className="tb-btn color" title={t("Text colour")} onMouseDown={keepFocus}>
        <span style={{ borderBottomColor: color || "var(--ink)" }}>A</span>
        <input type="color" value={color || "#000000"} onChange={(e) => (T ? patchT({ color: e.target.value }) : chain().setColor(e.target.value).run())} />
      </label>
      <label className={`tb-btn color hl${T ? " off" : ""}`} title={t("Highlight colour")} onMouseDown={keepFocus}>
        <span style={{ background: s.background || "#fff176" }}>ab</span>
        <input type="color" disabled={T} value={s.background || "#fff176"} onChange={(e) => chain().setBackgroundColor(e.target.value).run()} />
      </label>
      <Divider />

      <Btn title={t("Align left")} active={T ? align === "left" : s.left || (!s.center && !s.right && !s.justify)} onClick={() => (T ? patchT({ align: "left" }) : chain().setTextAlign("left").run())}>
        <span className="glyph align-left" />
      </Btn>
      <Btn title={t("Center")} active={T ? align === "center" : s.center} onClick={() => (T ? patchT({ align: "center" }) : chain().setTextAlign("center").run())}>
        <span className="glyph align-center" />
      </Btn>
      <Btn title={t("Align right")} active={T ? align === "right" : s.right} onClick={() => (T ? patchT({ align: "right" }) : chain().setTextAlign("right").run())}>
        <span className="glyph align-right" />
      </Btn>
      <Btn title={t("Justify")} disabled={T} active={s.justify} onClick={() => chain().setTextAlign("justify").run()}>
        <span className="glyph align-justify" />
      </Btn>
      <select className="tb-select spacing" title={t("Line spacing")} disabled={T} value={s.lineHeight} onChange={(e) => setLineHeight(editor, e.target.value ? Number(e.target.value) : null)}>
        <option value="">{base.lineHeight}</option>
        {LINE_SPACINGS.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <Divider />

      <Btn title={t("Bulleted list")} disabled={T} active={s.bullet} onClick={() => chain().toggleBulletList().run()}>
        <span className="glyph list-bullet" />
      </Btn>
      <Btn title={t("Numbered list")} disabled={T} active={s.ordered} onClick={() => chain().toggleOrderedList().run()}>
        <span className="glyph list-number" />
      </Btn>
      <Btn title={t("Decrease indent")} disabled={T} onClick={() => changeIndent(editor, -1)}>
        <span className="glyph indent-out" />
      </Btn>
      <Btn title={t("Increase indent")} disabled={T} onClick={() => changeIndent(editor, 1)}>
        <span className="glyph indent-in" />
      </Btn>
      <Btn title={t("Comment on the selection (Ctrl+Alt+M)")} disabled={T} onClick={() => startComment(editor)}>
        <MessageSquarePlus size={17} strokeWidth={1.9} />
      </Btn>
      <Btn title={t("Insert picture")} disabled={T} onClick={() => void insertPickedPicture(editor)}>
        <ImagePlus size={17} strokeWidth={1.9} />
      </Btn>
      <Divider />
      <Btn title={T ? t("Back to the default title look") : t("Clear formatting: back to plain default text (Ctrl+\\)")} onClick={() => (T && titlePath ? setTitleStyle(titlePath, null) : clearFormatting(editor))}>
        <RemoveFormatting size={17} strokeWidth={1.9} />
      </Btn>
      <Divider />
      <Btn title={linksPanel ? t("Hide connections") : t("Show connections: backlinks, tags, outline")} active={linksPanel} onClick={toggleLinksPanel}>
        <Link2 size={17} strokeWidth={1.9} />
      </Btn>
    </div>
  );
}
