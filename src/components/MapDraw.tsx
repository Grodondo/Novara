import { Eraser, Eye, EyeOff, Mountain, MousePointer2, Paintbrush, Palette, Redo2, Route, Type, Undo2, TreePine } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  LABEL_STYLES,
  MAP_THEMES,
  newItemId,
  PATH_KINDS,
  pickAt,
  moveItem,
  removeItem,
  REGION_COLORS,
  SYMBOLS,
  thin,
  type Drawing,
  type LabelStyle,
  type LandStroke,
  type MapLabel,
  type MapPath,
  type MapSymbol,
  type MapThemeId,
  type PathKind,
  type Pick,
  type RegionStroke,
  type SymbolKind,
} from "../lib/mapDraw";
import { drawSymbol, MapPainter } from "../lib/mapRender";

export type Tool = "select" | "land" | "region" | "path" | "symbol" | "label";

const TOOLS: { id: Tool; label: string; icon: ReactNode; hint: string }[] = [
  { id: "select", label: "Select", icon: <MousePointer2 size={18} />, hint: "Click a symbol, label or line to select it. Drag to move it. Press Delete to remove it. Drag empty space to move around." },
  { id: "land", label: "Land", icon: <Paintbrush size={18} />, hint: "Paint land onto the sea. Switch to Erase to carve it back out." },
  { id: "region", label: "Regions", icon: <Palette size={18} />, hint: "Wash an area with colour to mark a kingdom or region." },
  { id: "path", label: "Paths", icon: <Route size={18} />, hint: "Drag to draw a river, road, trail or border." },
  { id: "symbol", label: "Symbols", icon: <Mountain size={18} />, hint: "Click to place a symbol. Drag to scatter mountains, hills and trees." },
  { id: "label", label: "Labels", icon: <Type size={18} />, hint: "Click the map to add a name, then type it in the panel." },
];

const LAYERS: { id: string; label: string }[] = [
  { id: "regions", label: "Regions" },
  { id: "paths", label: "Paths" },
  { id: "symbols", label: "Symbols" },
  { id: "labels", label: "Labels" },
];

const HISTORY_LIMIT = 80;

/** Everything the map maker needs: the tool in hand, its settings, undo and redo, and the pointer handling on the canvas. */
export function useDrawEditor(drawing: Drawing | undefined, commit: (d: Drawing) => void, active: boolean) {
  const [tool, setTool] = useState<Tool>("land");
  const [size, setSize] = useState(60);
  const [erase, setErase] = useState(false);
  const [regionColor, setRegionColor] = useState(REGION_COLORS[0]);
  const [pathKind, setPathKind] = useState<PathKind>("river");
  const [pathWidth, setPathWidth] = useState(7);
  const [symbolKind, setSymbolKind] = useState<SymbolKind>("mountain");
  const [symbolSize, setSymbolSize] = useState(46);
  const [labelStyle, setLabelStyle] = useState<LabelStyle>("place");
  const [labelSize, setLabelSize] = useState(30);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [selection, setSelection] = useState<Pick | null>(null);
  const [labelFocus, setLabelFocus] = useState(0);
  const [, setHistoryTick] = useState(0);

  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  const painter = useRef<MapPainter | null>(null);
  const canvasEl = useRef<HTMLCanvasElement | null>(null);
  const ring = useRef<HTMLDivElement>(null);
  const work = useRef<Drawing | null>(null);
  const live = useRef<{ kind: "land" | "region"; stroke: LandStroke | RegionStroke } | null>(null);
  const past = useRef<Drawing[]>([]);
  const future = useRef<Drawing[]>([]);
  const coalesce = useRef({ key: "", at: 0 });
  const frame = useRef(0);
  const draftFrame = useRef(false);
  const view = useRef({ hidden, selection });
  view.current = { hidden, selection };

  const paint = useCallback((draft: boolean) => {
    const d = work.current ?? drawingRef.current;
    if (!painter.current || !d) return;
    painter.current.draw(d, { hidden: view.current.hidden, selection: view.current.selection, draft, live: live.current });
  }, []);

  /** Repaint on the next frame; several requests in one frame collapse into one. */
  const schedule = useCallback(
    (draft: boolean) => {
      draftFrame.current = frame.current ? draftFrame.current && draft : draft;
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        paint(draftFrame.current);
      });
    },
    [paint],
  );

  const canvasRef = useCallback(
    (el: HTMLCanvasElement | null) => {
      canvasEl.current = el;
      painter.current = el ? new MapPainter(el) : null;
      if (el) paint(false);
    },
    [paint],
  );

  useEffect(() => paint(false), [drawing, hidden, selection, paint]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Saves a change as one undoable step. Steps with the same key close together (dragging a slider, typing) count as one. */
  const apply = useCallback(
    (next: Drawing, key?: string) => {
      const now = Date.now();
      const same = key !== undefined && coalesce.current.key === key && now - coalesce.current.at < 900;
      if (!same && drawingRef.current) {
        past.current.push(drawingRef.current);
        if (past.current.length > HISTORY_LIMIT) past.current.shift();
      }
      coalesce.current = { key: key ?? "", at: now };
      future.current = [];
      work.current = null;
      live.current = null;
      drawingRef.current = next;
      commit(next);
      setHistoryTick((n) => n + 1);
    },
    [commit],
  );

  const undo = useCallback(() => {
    const previous = past.current.pop();
    if (!previous || !drawingRef.current) return;
    future.current.push(drawingRef.current);
    coalesce.current = { key: "", at: 0 };
    drawingRef.current = previous;
    commit(previous);
    setHistoryTick((n) => n + 1);
  }, [commit]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next || !drawingRef.current) return;
    past.current.push(drawingRef.current);
    coalesce.current = { key: "", at: 0 };
    drawingRef.current = next;
    commit(next);
    setHistoryTick((n) => n + 1);
  }, [commit]);

  const remove = useCallback(
    (pick: Pick | null = view.current.selection) => {
      if (!pick || !drawingRef.current) return;
      apply(removeItem(drawingRef.current, pick));
      setSelection(null);
    },
    [apply],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && view.current.selection) {
        e.preventDefault();
        remove();
      } else if (e.key === "Escape") setSelection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, undo, redo, remove]);

  const locate = (e: { clientX: number; clientY: number }) => {
    const r = canvasEl.current!.getBoundingClientRect();
    const d = drawingRef.current!;
    return { x: ((e.clientX - r.left) * d.width) / r.width, y: ((e.clientY - r.top) * d.height) / r.height, px: d.width / r.width };
  };

  const trackPointer = (move: (ev: PointerEvent) => void, up: () => void) => {
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      up();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    const d = drawingRef.current;
    if (!active || !d || e.button !== 0) return;
    const start = locate(e);

    if (tool === "select") {
      const hit = pickAt(d, start.x, start.y, 8 * start.px);
      setSelection(hit);
      if (!hit) return; // empty space pans the map
      e.stopPropagation();
      let last = start;
      let moved = false;
      trackPointer(
        (ev) => {
          const now = locate(ev);
          if (!moved && Math.hypot(now.x - start.x, now.y - start.y) < 4 * start.px) return;
          moved = true;
          work.current = moveItem(work.current ?? d, hit, now.x - last.x, now.y - last.y);
          last = now;
          schedule(false);
        },
        () => {
          if (moved && work.current) apply(work.current);
          else work.current = null;
        },
      );
      return;
    }

    e.stopPropagation();

    if (tool === "land" || tool === "region") {
      const r = size;
      const stroke: LandStroke | RegionStroke = tool === "region" ? { r, color: regionColor, ...(erase ? { erase: true } : {}), pts: [start.x, start.y] } : { r, ...(erase ? { erase: true } : {}), pts: [start.x, start.y] };
      live.current = { kind: tool, stroke };
      schedule(true);
      trackPointer(
        (ev) => {
          const p = locate(ev);
          const n = stroke.pts.length;
          if (Math.hypot(p.x - stroke.pts[n - 2], p.y - stroke.pts[n - 1]) < Math.max(2, r * 0.28)) return;
          stroke.pts.push(p.x, p.y);
          schedule(true);
        },
        () => {
          const finished = { ...stroke, pts: thin(stroke.pts, Math.max(1, r * 0.12)) };
          live.current = null;
          if (tool === "land") apply({ ...d, land: [...d.land, finished] });
          else apply({ ...d, regions: [...d.regions, finished as RegionStroke] });
        },
      );
      return;
    }

    if (tool === "path") {
      const path: MapPath = { id: newItemId(), kind: pathKind, width: pathWidth, pts: [start.x, start.y] };
      work.current = { ...d, paths: [...d.paths, path] };
      trackPointer(
        (ev) => {
          const p = locate(ev);
          const n = path.pts.length;
          if (Math.hypot(p.x - path.pts[n - 2], p.y - path.pts[n - 1]) < 6 * start.px) return;
          path.pts = [...path.pts, p.x, p.y];
          work.current = { ...d, paths: [...d.paths, path] };
          schedule(false);
        },
        () => {
          if (path.pts.length >= 4) {
            const done = { ...path, pts: thin(path.pts, 10 * start.px) };
            apply({ ...d, paths: [...d.paths, done] });
            setSelection({ type: "path", id: done.id });
          } else {
            work.current = null;
            schedule(false);
          }
        },
      );
      return;
    }

    if (tool === "symbol") {
      if (erase) {
        let current = d;
        const sweep = (x: number, y: number) => {
          const kept = current.symbols.filter((s) => Math.hypot(s.x - x, s.y - s.size * 0.3 - y) > size);
          if (kept.length !== current.symbols.length) {
            current = { ...current, symbols: kept };
            work.current = current;
            schedule(false);
          }
        };
        sweep(start.x, start.y);
        trackPointer(
          (ev) => {
            const p = locate(ev);
            sweep(p.x, p.y);
          },
          () => {
            if (work.current) apply(work.current);
          },
        );
        return;
      }
      const spec = SYMBOLS.find((s) => s.id === symbolKind)!;
      const placed: MapSymbol[] = [{ id: newItemId(), kind: symbolKind, x: start.x, y: start.y, size: symbolSize }];
      work.current = { ...d, symbols: [...d.symbols, ...placed] };
      schedule(false);
      let last = start;
      trackPointer(
        (ev) => {
          if (!spec.scatter) return;
          const p = locate(ev);
          if (Math.hypot(p.x - last.x, p.y - last.y) < symbolSize * 0.6) return;
          last = p;
          const grow = 0.85 + Math.random() * 0.3;
          placed.push({ id: newItemId(), kind: symbolKind, x: p.x + (Math.random() - 0.5) * symbolSize * 0.3, y: p.y + (Math.random() - 0.5) * symbolSize * 0.2, size: symbolSize * grow });
          work.current = { ...d, symbols: [...d.symbols, ...placed] };
          schedule(false);
        },
        () => {
          if (work.current) apply(work.current);
          if (placed.length === 1) setSelection({ type: "symbol", id: placed[0].id });
        },
      );
      return;
    }

    if (tool === "label") {
      const text = labelStyle === "place" ? "Place name" : labelStyle === "region" ? "Region" : "Sea";
      const label: MapLabel = { id: newItemId(), text, x: start.x, y: start.y, size: labelSize, style: labelStyle, rotation: 0 };
      apply({ ...d, labels: [...d.labels, label] });
      setSelection({ type: "label", id: label.id });
      setLabelFocus((n) => n + 1);
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const el = ring.current;
    const canvas = canvasEl.current;
    const d = drawingRef.current;
    if (!el || !canvas || !d) return;
    const showRing = active && (tool === "land" || tool === "region" || (tool === "symbol" && erase));
    if (!showRing) {
      el.style.display = "none";
      return;
    }
    const k = canvas.getBoundingClientRect().width / d.width;
    const diameter = size * 2 * k;
    el.style.display = "block";
    el.style.width = el.style.height = `${diameter}px`;
    el.style.transform = `translate(${e.clientX - diameter / 2}px, ${e.clientY - diameter / 2}px)`;
  };
  const onPointerLeave = () => {
    if (ring.current) ring.current.style.display = "none";
  };

  const toggleLayer = (id: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return {
    drawing,
    active,
    tool,
    setTool: (t: Tool) => {
      setTool(t);
      setSelection(null);
      setErase(false);
      if (t === "land") setSize(60);
      if (t === "region") setSize(90);
      if (t === "symbol") setSize((s) => Math.min(s, 200));
    },
    size,
    setSize,
    erase,
    setErase,
    regionColor,
    setRegionColor,
    pathKind,
    setPathKind,
    pathWidth,
    setPathWidth,
    symbolKind,
    setSymbolKind,
    symbolSize,
    setSymbolSize,
    labelStyle,
    setLabelStyle,
    labelSize,
    setLabelSize,
    hidden,
    toggleLayer,
    selection,
    setSelection,
    labelFocus,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    undo,
    redo,
    remove,
    apply,
    ring,
    canvasRef,
    handlers: { onPointerDown, onPointerMove, onPointerLeave },
  };
}

export type DrawEditor = ReturnType<typeof useDrawEditor>;

/** The map itself, drawn on a canvas. When the editor is not active it is just a picture the pins sit on. */
export function DrawCanvas({ editor }: { editor: DrawEditor }) {
  const d = editor.drawing!;
  return <canvas ref={editor.canvasRef} className={`md-canvas${editor.active ? " editing" : ""}${editor.tool === "select" ? " select" : ""}`} width={d.width} height={d.height} style={{ width: d.width, height: d.height }} {...editor.handlers} />;
}

/** The round brush outline that follows the pointer. */
export function DrawRing({ editor }: { editor: DrawEditor }) {
  return <div ref={editor.ring} className="md-ring" aria-hidden />;
}

function SymbolPreview({ kind, theme }: { kind: SymbolKind; theme: MapThemeId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const t = MAP_THEMES[theme];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = t.land;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawSymbol(ctx, kind, canvas.width / 2, canvas.height - 9, 38, t);
  }, [kind, theme]);
  return <canvas ref={ref} width={48} height={48} />;
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="md-slider">
      <span>
        {label} <em>{Math.round(value)}</em>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="md-seg" role="group">
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The column of tools on the left. */
export function DrawRail({ editor }: { editor: DrawEditor }) {
  return (
    <nav className="md-rail" aria-label="Map tools">
      {TOOLS.map((t) => (
        <button key={t.id} className={editor.tool === t.id ? "on" : ""} onClick={() => editor.setTool(t.id)} title={t.label} aria-label={t.label} aria-pressed={editor.tool === t.id}>
          {t.icon}
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Settings for the tool in hand, the map's style, layers, and whatever is selected. */
export function DrawPanel({ editor }: { editor: DrawEditor }) {
  const d = editor.drawing!;
  const tool = TOOLS.find((t) => t.id === editor.tool)!;
  const sel = editor.selection;
  const selectedSymbol = sel?.type === "symbol" ? d.symbols.find((s) => s.id === sel.id) : undefined;
  const selectedLabel = sel?.type === "label" ? d.labels.find((l) => l.id === sel.id) : undefined;
  const selectedPath = sel?.type === "path" ? d.paths.find((p) => p.id === sel.id) : undefined;
  const labelInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editor.labelFocus) labelInput.current?.select();
  }, [editor.labelFocus, selectedLabel?.id]);

  const patchLabel = (patch: Partial<MapLabel>, key: string) => editor.apply({ ...d, labels: d.labels.map((l) => (l.id === selectedLabel?.id ? { ...l, ...patch } : l)) }, key);
  const patchSymbol = (patch: Partial<MapSymbol>, key: string) => editor.apply({ ...d, symbols: d.symbols.map((s) => (s.id === selectedSymbol?.id ? { ...s, ...patch } : s)) }, key);
  const patchPath = (patch: Partial<MapPath>, key: string) => editor.apply({ ...d, paths: d.paths.map((p) => (p.id === selectedPath?.id ? { ...p, ...patch } : p)) }, key);

  return (
    <aside className="md-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <header className="md-head">
        <strong>{tool.label}</strong>
        <span>
          <button className="md-icon" onClick={editor.undo} disabled={!editor.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
            <Undo2 size={16} />
          </button>
          <button className="md-icon" onClick={editor.redo} disabled={!editor.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
            <Redo2 size={16} />
          </button>
        </span>
      </header>
      <p className="md-hint">{tool.hint}</p>

      {(editor.tool === "land" || editor.tool === "region") && (
        <section>
          <Segmented value={editor.erase ? "erase" : "paint"} options={[{ id: "paint", label: "Paint" }, { id: "erase", label: "Erase" }]} onChange={(v) => editor.setErase(v === "erase")} />
          <Slider label="Brush size" value={editor.size} min={8} max={240} onChange={editor.setSize} />
          {editor.tool === "region" && (
            <div className="md-swatches">
              {REGION_COLORS.map((c) => (
                <button key={c} className={`cv-swatch${editor.regionColor === c ? " on" : ""}`} style={{ background: c }} onClick={() => editor.setRegionColor(c)} aria-label={`Colour ${c}`} />
              ))}
            </div>
          )}
        </section>
      )}

      {editor.tool === "path" && (
        <section>
          <Segmented
            value={editor.pathKind}
            options={PATH_KINDS.map((k) => ({ id: k.id, label: k.label }))}
            onChange={(k) => {
              editor.setPathKind(k);
              editor.setPathWidth(PATH_KINDS.find((p) => p.id === k)!.width);
            }}
          />
          <Slider label="Width" value={editor.pathWidth} min={1} max={20} onChange={editor.setPathWidth} />
        </section>
      )}

      {editor.tool === "symbol" && (
        <section>
          <div className="md-symbols">
            {SYMBOLS.map((s) => (
              <button
                key={s.id}
                className={editor.symbolKind === s.id && !editor.erase ? "on" : ""}
                onClick={() => {
                  editor.setSymbolKind(s.id);
                  editor.setSymbolSize(s.size * Math.max(0.6, d.width / 2000));
                  editor.setErase(false);
                }}
                title={s.label}
                aria-label={s.label}
              >
                <SymbolPreview kind={s.id} theme={d.theme} />
              </button>
            ))}
          </div>
          <Slider label="Size" value={editor.symbolSize} min={12} max={140} onChange={editor.setSymbolSize} />
          <label className="md-check">
            <input type="checkbox" checked={editor.erase} onChange={(e) => editor.setErase(e.target.checked)} /> <Eraser size={14} /> Erase symbols
          </label>
          {editor.erase && <Slider label="Eraser size" value={editor.size} min={8} max={200} onChange={editor.setSize} />}
        </section>
      )}

      {editor.tool === "label" && (
        <section>
          <Segmented value={editor.labelStyle} options={LABEL_STYLES.map((s) => ({ id: s.id, label: s.label }))} onChange={(s) => { editor.setLabelStyle(s); editor.setLabelSize(LABEL_STYLES.find((x) => x.id === s)!.size * Math.max(0.6, d.width / 2000)); }} />
          <Slider label="Text size" value={editor.labelSize} min={12} max={120} onChange={editor.setLabelSize} />
        </section>
      )}

      {(selectedSymbol || selectedLabel || selectedPath) && (
        <section className="md-inspector">
          <h4>Selected</h4>
          {selectedLabel && (
            <>
              <input ref={labelInput} className="md-text" value={selectedLabel.text} onChange={(e) => patchLabel({ text: e.target.value }, `text:${selectedLabel.id}`)} aria-label="Label text" />
              <Segmented value={selectedLabel.style} options={LABEL_STYLES.map((s) => ({ id: s.id, label: s.label }))} onChange={(style) => patchLabel({ style }, `style:${selectedLabel.id}`)} />
              <Slider label="Text size" value={selectedLabel.size} min={12} max={140} onChange={(size) => patchLabel({ size }, `size:${selectedLabel.id}`)} />
              <Slider label="Rotation" value={selectedLabel.rotation} min={-90} max={90} onChange={(rotation) => patchLabel({ rotation }, `rot:${selectedLabel.id}`)} />
            </>
          )}
          {selectedSymbol && <Slider label="Size" value={selectedSymbol.size} min={12} max={160} onChange={(size) => patchSymbol({ size }, `size:${selectedSymbol.id}`)} />}
          {selectedPath && (
            <>
              <Segmented value={selectedPath.kind} options={PATH_KINDS.map((k) => ({ id: k.id, label: k.label }))} onChange={(kind) => patchPath({ kind }, `kind:${selectedPath.id}`)} />
              <Slider label="Width" value={selectedPath.width} min={1} max={24} onChange={(width) => patchPath({ width }, `w:${selectedPath.id}`)} />
            </>
          )}
          <button className="md-delete" onClick={() => editor.remove()}>
            Delete
          </button>
        </section>
      )}

      <section>
        <h4>Style</h4>
        <div className="md-themes">
          {Object.values(MAP_THEMES).map((t) => (
            <button key={t.id} className={d.theme === t.id ? "on" : ""} onClick={() => editor.apply({ ...d, theme: t.id })} title={t.label}>
              <i style={{ background: `linear-gradient(135deg, ${t.water} 50%, ${t.land} 50%)`, borderColor: t.outline }} />
              {t.label}
            </button>
          ))}
        </div>
        <label className="md-check">
          <input type="checkbox" checked={d.rugged} onChange={(e) => editor.apply({ ...d, rugged: e.target.checked })} /> Rugged coastlines
        </label>
      </section>

      <section>
        <h4>Layers</h4>
        <div className="md-layers">
          {LAYERS.map((l) => (
            <button key={l.id} className={editor.hidden.has(l.id) ? "off" : ""} onClick={() => editor.toggleLayer(l.id)} aria-pressed={!editor.hidden.has(l.id)}>
              {editor.hidden.has(l.id) ? <EyeOff size={14} /> : <Eye size={14} />} {l.label}
            </button>
          ))}
        </div>
        <p className="md-hint">Layers hidden here are only hidden while you work.</p>
      </section>
      <p className="md-hint">
        <TreePine size={12} /> Saved automatically. The finished picture is kept as <b>Map.jpg</b> in the map’s folder.
      </p>
    </aside>
  );
}
