import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { AlignCenter, AlignLeft, AlignRight, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useImageUrl } from "../components/useImageUrl";
import { t } from "../i18n";

export type ImageAlign = "left" | "center" | "right";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    bookImage: {
      /** Puts a picture of the book (by its path) into the text. */
      insertBookImage: (attrs: { asset: string; alt?: string; width?: number }) => ReturnType;
    };
  }
}

const ALIGN_LABEL: Record<ImageAlign, () => string> = { left: () => t("Align left"), center: () => t("Center"), right: () => t("Align right") };

const SIZES: [string, number][] = [
  ["S", 25],
  ["M", 50],
  ["L", 75],
  [t("Full"), 100],
];

function PictureView({ node, selected, updateAttributes, deleteNode, editor }: NodeViewProps) {
  const asset = node.attrs.asset as string;
  const width = node.attrs.width as number;
  const align = node.attrs.align as ImageAlign;
  const url = useImageUrl(asset);
  const img = useRef<HTMLImageElement>(null);

  // Pages are laid out from measured heights, so tell the layout when a picture changes size.
  const relayout = () =>
    requestAnimationFrame(() => editor.view.dispatch(editor.state.tr.setMeta("relayout", true).setMeta("addToHistory", false)));

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startPx = img.current?.getBoundingClientRect().width ?? 1;
    const startPct = width;
    // The picture grows from its middle when centred, so the handle moves twice as fast as the edge.
    const factor = align === "center" ? 2 : 1;
    const move = (ev: PointerEvent) => {
      const px = startPx + (ev.clientX - startX) * factor * (align === "right" ? -1 : 1);
      updateAttributes({ width: Math.min(100, Math.max(8, Math.round((startPct * px) / startPx))) });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      relayout();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <NodeViewWrapper className={`book-image align-${align}${selected ? " selected" : ""}`} data-drag-handle>
      <div className="book-image-frame" style={{ width: `${width}%` }} contentEditable={false}>
        {url ? <img ref={img} src={url} alt={node.attrs.alt ?? ""} draggable={false} onLoad={relayout} /> : <span className="book-image-missing">{t("Loading picture…")}</span>}
        {selected && (
          <>
            <span className="book-image-handle" onPointerDown={startResize} title={t("Drag to resize")} />
            <div className="book-image-bar" onMouseDown={(e) => e.preventDefault()}>
              {SIZES.map(([label, pct]) => (
                <button key={label} className={width === pct ? "on" : ""} onClick={() => { updateAttributes({ width: pct }); relayout(); }} title={t("{pct}% of the text width", { pct })}>
                  {label}
                </button>
              ))}
              <span className="book-image-sep" />
              {(["left", "center", "right"] as ImageAlign[]).map((a) => (
                <button key={a} className={align === a ? "on" : ""} onClick={() => updateAttributes({ align: a })} title={ALIGN_LABEL[a]()} aria-label={ALIGN_LABEL[a]()}>
                  {a === "left" ? <AlignLeft size={14} /> : a === "center" ? <AlignCenter size={14} /> : <AlignRight size={14} />}
                </button>
              ))}
              <span className="book-image-sep" />
              <button onClick={() => deleteNode()} title={t("Remove from the text (the file stays in the book)")} aria-label={t("Remove picture")}>
                <Trash2 size={14} />
              </button>
            </div>
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

/**
 * A picture in the text, as in Google Docs. The file lives in the book (`.assets/…`) and the document only
 * stores its path, size and alignment, so documents stay plain HTML: `<img data-asset="…" data-width="50">`.
 */
export const BookImage = Node.create({
  name: "bookImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      asset: { default: "", parseHTML: (el) => el.getAttribute("data-asset") ?? "", renderHTML: (a) => ({ "data-asset": a.asset as string }) },
      alt: { default: "", parseHTML: (el) => el.getAttribute("alt") ?? "", renderHTML: (a) => ({ alt: a.alt as string }) },
      width: {
        default: 60,
        parseHTML: (el) => {
          const n = Number(el.getAttribute("data-width"));
          return n >= 5 && n <= 100 ? n : 60;
        },
        renderHTML: (a) => ({ "data-width": String(a.width) }),
      },
      align: {
        default: "center",
        parseHTML: (el) => (["left", "right"].includes(el.getAttribute("data-align") ?? "") ? el.getAttribute("data-align") : "center"),
        renderHTML: (a) => ({ "data-align": a.align as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "img[data-asset]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PictureView);
  },

  addCommands() {
    return {
      insertBookImage:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});
