import { ImagePlus, Maximize, Minus, Plus, ScanSearch, StickyNote, Trash2, FilePlus2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { pickImage } from "../lib/api";
import { edgePath, parseCanvas, type CanvasCard, type CanvasData, type Rect } from "../lib/boards";
import { buildResolver } from "../lib/links";
import { searchEntries } from "../lib/search";
import { useStore } from "../lib/store";
import { parentOf } from "../lib/tree";
import { Avatar } from "./Avatar";
import { Crumbs } from "./Crumbs";
import { useImageUrl } from "./useImageUrl";
import { t } from "../i18n";

const CARD_COLORS = [undefined, "#c0392b", "#d68b1f", "#2f9e6b", "#3b82c4", "#8e5cc7"];
const MIN_W = 140;
const MIN_H = 70;
const newId = () => crypto.randomUUID();

type Drag =
  | { type: "pan"; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { type: "move"; id: string; sx: number; sy: number; cx: number; cy: number; moved: boolean }
  | { type: "resize"; id: string; sx: number; sy: number; w: number; h: number }
  | { type: "link"; from: string; x: number; y: number };

/** Plain text where [[Name]] and [[Name|shown]] are drawn as links. */
function renderWithLinks(text: string): ReactNode[] {
  return text.split(/(\[\[[^[\]]+\]\])/g).map((part, i) => {
    const m = /^\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]$/.exec(part);
    return m ? (
      <span key={i} className="wikilink">
        {m[2] ?? m[1]}
      </span>
    ) : (
      part
    );
  });
}

function PageBody({ card, resolve }: { card: CanvasCard; resolve: ReturnType<typeof buildResolver> }) {
  const docs = useStore((s) => s.docs);
  const characters = useStore((s) => s.characters);
  const boards = useStore((s) => s.boards);
  const path = card.target ? resolve.resolve(card.target) : null;
  const entry = path ? resolve.entries.get(path) : undefined;
  const mapImage = useMemo(() => {
    if (entry?.kind !== "map" || !path) return undefined;
    try {
      const name = (JSON.parse(boards[path] ?? "{}") as { image?: string }).image;
      return name ? `${parentOf(path)}/${name}` : undefined;
    } catch {
      return undefined;
    }
  }, [entry, path, boards]);
  const imageUrl = useImageUrl(entry?.kind === "image" ? path! : mapImage);

  if (!entry || !path) return <p className="cv-missing">{t("“{name}” isn’t in the book (yet).", { name: card.target ?? "" })}</p>;
  if (imageUrl) return <img className="cv-pic" src={imageUrl} alt={entry.title} draggable={false} />;
  if (entry.kind === "character") {
    const c = characters.find((x) => x.id === path);
    return c ? (
      <div className="cv-character">
        <Avatar character={c} size={34} />
        <div>
          <strong>{c.name}</strong>
          <small>{[c.role, c.age && t("Age {age}", { age: c.age })].filter(Boolean).join(" · ")}</small>
        </div>
        <p>{c.summary || c.personality || c.appearance}</p>
      </div>
    ) : null;
  }
  if (entry.kind === "document") {
    const html = docs[path] ?? "";
    return html ? <div className="cv-note prose-mini" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="cv-missing">{t("Empty page")}</p>;
  }
  if (entry.kind === "canvas") return <p className="cv-missing">{t("Another canvas")}</p>;
  return <p className="cv-missing">{entry.title}</p>;
}

/** An infinite board for laying out ideas: text cards, pages, characters, maps and pictures, joined by arrows. */
export function CanvasView({ path }: { path: string }) {
  const raw = useStore((s) => s.boards[path]);
  const setBoard = useStore((s) => s.setBoard);
  const open = useStore((s) => s.open);
  const addImage = useStore((s) => s.addImage);
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);

  const [data, setData] = useState<CanvasData>(() => parseCanvas(raw));
  const dataRef = useRef(data);
  dataRef.current = data;
  const [selected, setSelected] = useState<{ kind: "card" | "edge"; id: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const viewTimer = useRef<number>();

  const save = useCallback((next: CanvasData) => setBoard(path, JSON.stringify(next, null, 2)), [path, setBoard]);
  /** Changes the board and writes it to the book (debounced by the store). */
  const change = useCallback(
    (fn: (d: CanvasData) => CanvasData) => {
      const next = fn(dataRef.current);
      dataRef.current = next;
      setData(next);
      save(next);
    },
    [save],
  );
  /** Pan and zoom only touch the screen; the file is updated a moment after they settle. */
  const setView = (view: CanvasData["view"]) => {
    const next = { ...dataRef.current, view };
    dataRef.current = next;
    setData(next);
    window.clearTimeout(viewTimer.current);
    viewTimer.current = window.setTimeout(() => save(dataRef.current), 800);
  };
  useEffect(
    () => () => {
      if (viewTimer.current) {
        window.clearTimeout(viewTimer.current);
        save(dataRef.current);
      }
    },
    [save],
  );

  const { x: vx, y: vy, k } = data.view;
  const toWorld = (clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    return { x: (clientX - r.left - vx) / k, y: (clientY - r.top - vy) / k };
  };
  const centre = () => {
    const r = box.current!.getBoundingClientRect();
    return toWorld(r.left + r.width / 2, r.top + r.height / 2);
  };

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const r = box.current!.getBoundingClientRect();
    const px = cx ?? r.width / 2;
    const py = cy ?? r.height / 2;
    const nk = Math.min(3, Math.max(0.15, k * factor));
    setView({ k: nk, x: px - ((px - vx) / k) * nk, y: py - ((py - vy) / k) * nk });
  };
  const fit = () => {
    const cards = dataRef.current.cards;
    const r = box.current!.getBoundingClientRect();
    if (!cards.length) return setView({ x: r.width / 2, y: r.height / 2, k: 1 });
    const minX = Math.min(...cards.map((c) => c.x));
    const minY = Math.min(...cards.map((c) => c.y));
    const maxX = Math.max(...cards.map((c) => c.x + c.w));
    const maxY = Math.max(...cards.map((c) => c.y + c.h));
    const nk = Math.min(1.5, Math.max(0.15, Math.min((r.width - 160) / (maxX - minX), (r.height - 200) / (maxY - minY))));
    setView({ k: nk, x: r.width / 2 - ((minX + maxX) / 2) * nk, y: r.height / 2 - ((minY + maxY) / 2) * nk });
  };

  // First open of a never-framed canvas: frame the cards, or put the origin in the middle.
  useEffect(() => {
    const r = box.current!.getBoundingClientRect();
    const v = dataRef.current.view;
    if (v.x !== 0 || v.y !== 0 || v.k !== 1) return;
    if (dataRef.current.cards.length) fit();
    else {
      dataRef.current = { ...dataRef.current, view: { x: r.width / 2, y: r.height / 2, k: 1 } };
      setData(dataRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const cardAt = (wx: number, wy: number, except?: string) =>
    [...dataRef.current.cards].reverse().find((c) => c.id !== except && wx >= c.x && wx <= c.x + c.w && wy >= c.y && wy <= c.y + c.h);

  const begin = (d: Drag) => {
    dragRef.current = d;
    setDrag(d);
    const move = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      if (cur.type === "pan") {
        const dx = e.clientX - cur.sx;
        const dy = e.clientY - cur.sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) cur.moved = true;
        setView({ ...dataRef.current.view, x: cur.vx + dx, y: cur.vy + dy });
      } else if (cur.type === "move") {
        const dx = (e.clientX - cur.sx) / dataRef.current.view.k;
        const dy = (e.clientY - cur.sy) / dataRef.current.view.k;
        if (Math.abs(dx) + Math.abs(dy) > 2) cur.moved = true;
        if (cur.moved) {
          const next = { ...dataRef.current, cards: dataRef.current.cards.map((c) => (c.id === cur.id ? { ...c, x: cur.cx + dx, y: cur.cy + dy } : c)) };
          dataRef.current = next;
          setData(next);
        }
      } else if (cur.type === "resize") {
        const dx = (e.clientX - cur.sx) / dataRef.current.view.k;
        const dy = (e.clientY - cur.sy) / dataRef.current.view.k;
        const next = { ...dataRef.current, cards: dataRef.current.cards.map((c) => (c.id === cur.id ? { ...c, w: Math.max(MIN_W, cur.w + dx), h: Math.max(MIN_H, cur.h + dy) } : c)) };
        dataRef.current = next;
        setData(next);
      } else {
        const w = toWorld(e.clientX, e.clientY);
        const next = { ...cur, x: w.x, y: w.y };
        dragRef.current = next;
        setDrag(next);
      }
    };
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!cur) return;
      if (cur.type === "pan" && !cur.moved) setSelected(null);
      if ((cur.type === "move" && cur.moved) || cur.type === "resize") save(dataRef.current);
      if (cur.type === "link") {
        const w = toWorld(e.clientX, e.clientY);
        const target = cardAt(w.x, w.y, cur.from);
        if (target) connect(cur.from, target.id);
        else {
          // Letting go on empty space starts a new text card there, already connected.
          const id = newId();
          change((d) => ({ ...d, cards: [...d.cards, { id, kind: "text", text: "", x: w.x - 20, y: w.y - 20, w: 240, h: 110 }], edges: [...d.edges, { id: newId(), from: cur.from, to: id }] }));
          setSelected({ kind: "card", id });
          setEditing(id);
        }
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const connect = (from: string, to: string) => {
    if (from === to || dataRef.current.edges.some((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from))) return;
    change((d) => ({ ...d, edges: [...d.edges, { id: newId(), from, to }] }));
  };

  const addCard = (card: Partial<CanvasCard> & Pick<CanvasCard, "kind">) => {
    const c = centre();
    const n = dataRef.current.cards.length % 6;
    const w = card.w ?? (card.kind === "text" ? 240 : card.kind === "image" ? 300 : 280);
    const h = card.h ?? (card.kind === "text" ? 110 : card.kind === "image" ? 220 : 220);
    const created: CanvasCard = { id: newId(), x: c.x - w / 2 + n * 18, y: c.y - h / 2 + n * 18, w, h, ...card };
    change((d) => ({ ...d, cards: [...d.cards, created] }));
    setSelected({ kind: "card", id: created.id });
    return created;
  };

  const removeSelected = () => {
    if (!selected || editing) return;
    if (selected.kind === "card") change((d) => ({ ...d, cards: d.cards.filter((c) => c.id !== selected.id), edges: d.edges.filter((e) => e.from !== selected.id && e.to !== selected.id) }));
    else change((d) => ({ ...d, edges: d.edges.filter((e) => e.id !== selected.id) }));
    setSelected(null);
  };

  const patchCard = (id: string, patch: Partial<CanvasCard>) => change((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

  const rects = new Map<string, Rect>(data.cards.map((c) => [c.id, c]));
  const results = useMemo(
    () => searchEntries(resolver.entries.values(), query, 10).filter((r) => r.path !== path),
    [resolver, query, path],
  );

  const addPicture = async () => {
    const source = await pickImage();
    if (!source) return;
    const name = await addImage(parentOf(path) || "Notes", source);
    if (name) addCard({ kind: "image", target: name });
  };

  const pointerOnBackground = (e: ReactPointerEvent) => {
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains("cv-world")) return;
    box.current?.focus();
    setEditing(null);
    begin({ type: "pan", sx: e.clientX, sy: e.clientY, vx, vy, moved: false });
  };

  const selectedCard = selected?.kind === "card" ? data.cards.find((c) => c.id === selected.id) : undefined;
  const linkPreview = drag?.type === "link" && rects.get(drag.from) ? edgePath(rects.get(drag.from)!, { x: drag.x, y: drag.y, w: 0, h: 0 }) : null;

  const tool = (label: string, icon: ReactNode, onClick: () => void, active = false) => (
    <button className={`cv-tool${active ? " on" : ""}`} onClick={onClick} title={label} aria-label={label} aria-pressed={active || undefined}>
      {icon}
    </button>
  );

  return (
    <div
      ref={box}
      className="canvas-view"
      tabIndex={0}
      style={{ backgroundSize: `${24 * k}px ${24 * k}px`, backgroundPosition: `${vx}px ${vy}px` }}
      onPointerDown={pointerOnBackground}
      onDoubleClick={(e) => {
        if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains("cv-world")) return;
        const w = toWorld(e.clientX, e.clientY);
        const card = addCard({ kind: "text", text: "", x: w.x - 120, y: w.y - 40 });
        setEditing(card.id);
      }}
      onKeyDown={(e) => {
        if (editing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if (e.key === "Delete" || e.key === "Backspace") removeSelected();
        if (e.key === "Escape") setSelected(null);
      }}
    >
      <div className="cv-top">
        <Crumbs />
      </div>

      <div className="cv-world" style={{ transform: `translate(${vx}px, ${vy}px) scale(${k})` }}>
        <svg className="cv-edges" width="1" height="1">
          <defs>
            <marker id="cv-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
            </marker>
          </defs>
          {data.edges.map((edge) => {
            const a = rects.get(edge.from);
            const b = rects.get(edge.to);
            if (!a || !b) return null;
            const { d } = edgePath(a, b);
            const on = selected?.kind === "edge" && selected.id === edge.id;
            return (
              <g key={edge.id} className={on ? "cv-edge on" : "cv-edge"}>
                <path className="cv-edge-hit" d={d} onPointerDown={(e) => { e.stopPropagation(); setSelected({ kind: "edge", id: edge.id }); box.current?.focus(); }} />
                <path className="cv-edge-line" d={d} markerEnd="url(#cv-arrow)" />
              </g>
            );
          })}
          {linkPreview && <path className="cv-edge-line preview" d={linkPreview.d} />}
        </svg>

        {data.cards.map((card) => {
          const entry = card.target ? resolver.entries.get(resolver.resolve(card.target) ?? "") : undefined;
          const isSel = selected?.kind === "card" && selected.id === card.id;
          const label = card.kind === "text" ? undefined : (entry?.title ?? card.target);
          return (
            <div
              key={card.id}
              className={`cv-card cv-kind-${card.kind}${isSel ? " selected" : ""}${drag?.type === "link" && drag.from !== card.id ? " target" : ""}`}
              style={{ left: card.x, top: card.y, width: card.w, height: card.h, ["--card-color" as string]: card.color }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest(".cv-handle, .cv-resize, textarea")) return;
                e.stopPropagation();
                box.current?.focus();
                setSelected({ kind: "card", id: card.id });
                if (editing !== card.id) {
                  setEditing(null);
                  begin({ type: "move", id: card.id, sx: e.clientX, sy: e.clientY, cx: card.x, cy: card.y, moved: false });
                }
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (card.kind === "text") setEditing(card.id);
                else if (entry) open(entry.path);
              }}
            >
              {label && <div className="cv-label">{label}</div>}
              <div className="cv-body">
                {card.kind === "text" ? (
                  editing === card.id ? (
                    <textarea
                      autoFocus
                      className="cv-text-edit"
                      defaultValue={card.text}
                      placeholder={t("Type here. [[Links]] to pages work too.")}
                      onBlur={(e) => {
                        patchCard(card.id, { text: e.target.value });
                        setEditing(null);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Escape") e.currentTarget.blur();
                      }}
                    />
                  ) : card.text ? (
                    <p className="cv-words">{renderWithLinks(card.text)}</p>
                  ) : (
                    <p className="cv-missing">{t("Double-click to write")}</p>
                  )
                ) : (
                  <PageBody card={card} resolve={resolver} />
                )}
              </div>
              {isSel && !editing && (
                <>
                  {(["top", "right", "bottom", "left"] as const).map((side) => (
                    <span
                      key={side}
                      className={`cv-handle ${side}`}
                      title={t("Drag to connect")}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        begin({ type: "link", from: card.id, x: card.x + card.w / 2, y: card.y + card.h / 2 });
                      }}
                    />
                  ))}
                  <span
                    className="cv-resize"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      begin({ type: "resize", id: card.id, sx: e.clientX, sy: e.clientY, w: card.w, h: card.h });
                    }}
                  />
                </>
              )}
            </div>
          );
        })}

        {selectedCard && !editing && !drag && (
          <div className="cv-card-tools" style={{ left: selectedCard.x + selectedCard.w / 2, top: selectedCard.y, transform: `translate(-50%, -100%) scale(${1 / k})` }} onPointerDown={(e) => e.stopPropagation()}>
            {CARD_COLORS.map((c) => (
              <button key={c ?? "none"} className={`cv-swatch${selectedCard.color === c ? " on" : ""}`} style={{ background: c ?? "var(--raise)" }} title={c ? t("Colour") : t("No colour")} onClick={() => patchCard(selectedCard.id, { color: c })} />
            ))}
            <button className="cv-tool small" title={t("Delete")} aria-label={t("Delete card")} onClick={removeSelected}>
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      <div className="cv-right" onPointerDown={(e) => e.stopPropagation()}>
        <div className="cv-group">
          {tool(t("Zoom in"), <Plus size={17} />, () => zoomAt(1.25))}
          {tool(t("Reset zoom"), <ScanSearch size={17} />, () => setView({ ...data.view, k: 1 }))}
          {tool(t("Zoom to fit"), <Maximize size={17} />, fit)}
          {tool(t("Zoom out"), <Minus size={17} />, () => zoomAt(0.8))}
        </div>
      </div>

      <div className="cv-bottom" onPointerDown={(e) => e.stopPropagation()}>
        {tool(t("Add a text card (or double-click the canvas)"), <StickyNote size={19} />, () => {
          const card = addCard({ kind: "text", text: "" });
          setEditing(card.id);
        })}
        {tool(t("Add a page, character, place or map from the book"), <FilePlus2 size={19} />, () => setPicker(!picker), picker)}
        {tool(t("Add a picture"), <ImagePlus size={19} />, () => void addPicture())}
        {picker && (
          <div className="cv-picker">
            <div className="cv-picker-head">
              <input autoFocus value={query} placeholder={t("Find a page, character, map…")} onChange={(e) => setQuery(e.target.value)} />
              <button className="cv-tool small" onClick={() => setPicker(false)} aria-label={t("Close")}>
                <X size={15} />
              </button>
            </div>
            <ul>
              {results.map((r) => (
                <li key={r.path}>
                  <button
                    onClick={() => {
                      addCard({ kind: r.kind === "image" ? "image" : "page", target: r.target });
                      setPicker(false);
                      setQuery("");
                    }}
                  >
                    <span>{r.label}</span>
                    <small>{r.hint}</small>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="cv-picker-empty">{t("Nothing found.")}</li>}
            </ul>
          </div>
        )}
      </div>

      {data.cards.length === 0 && (
        <p className="cv-empty">
          {t("An empty canvas. Double-click anywhere to write a card,")} <br />
          {t("or use the buttons below to bring in pages, characters, maps and pictures.")}</p>
      )}
      <span className="cv-count">
        {data.cards.length} {data.cards.length === 1 ? "card" : "cards"}
      </span>
    </div>
  );
}
