import { Castle, Eraser, Eye, EyeOff, Landmark, Mountain, MountainSnow, MousePointer2, Paintbrush, Palette, Redo2, Route, Settings, Ship, Sparkles, Spline, Sun, TreePine, Type, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { t } from "../i18n";
import {
  CLIMATES,
  DEFAULT_ROUGH,
  LABEL_STYLES,
  MAP_THEMES,
  moveItem,
  newItemId,
  PATH_KINDS,
  pickAt,
  REGION_COLORS,
  removeItem,
  SYMBOL_GROUPS,
  SYMBOLS,
  thin,
  type Drawing,
  type LabelStyle,
  type LandMode,
  type LandStroke,
  type MapLabel,
  type MapPath,
  type MapStyle,
  type MapSymbol,
  type MapThemeId,
  type PathKind,
  type Pick,
  type RegionStroke,
  type SymbolGroup,
  type SymbolKind,
} from "../lib/mapDraw";
import { generateLand } from "../lib/mapGenerate";
import { drawSymbol, MapPainter } from "../lib/mapRender";

export type Tool = "select" | "land" | "path" | "symbol" | "label";
export type LandTool = LandMode | "zone" | "climate" | "altitude";

const TOOLS: { id: Tool; label: string; key: string; icon: ReactNode }[] = [
  { id: "select", label: t("Select and move"), key: "V", icon: <MousePointer2 size={18} /> },
  { id: "land", label: t("Land"), key: "B", icon: <Paintbrush size={18} /> },
  { id: "path", label: t("Rivers, roads and borders"), key: "P", icon: <Route size={18} /> },
  { id: "symbol", label: t("Symbols"), key: "Y", icon: <Mountain size={18} /> },
  { id: "label", label: t("Names"), key: "T", icon: <Type size={18} /> },
];

const LAYERS: { id: string; label: string }[] = [
  { id: "relief", label: t("Altitude") },
  { id: "regions", label: t("Zones") },
  { id: "paths", label: t("Paths") },
  { id: "symbols", label: t("Symbols") },
  { id: "labels", label: t("Labels") },
];

const HISTORY_LIMIT = 80;

/** Everything the map maker needs: the tool in hand, its settings, undo and redo, and the pointer handling on the canvas. */
export function useDrawEditor(drawing: Drawing | undefined, commit: (d: Drawing) => void, active: boolean) {
  const [tool, setTool] = useState<Tool>("land");
  const [size, setSize] = useState(60);
  const [landTool, setLandTool] = useState<LandTool>("raise");
  const [erase, setErase] = useState(false);
  const [rough, setRough] = useState(DEFAULT_ROUGH);
  const [regionColor, setRegionColor] = useState(REGION_COLORS[0]);
  const [climateColor, setClimateColor] = useState(CLIMATES[0].color);
  const [pathKind, setPathKind] = useState<PathKind>("river");
  const [pathWidth, setPathWidth] = useState(7);
  const [symbolGroup, setSymbolGroup] = useState<SymbolGroup>("nature");
  const [symbolKind, setSymbolKind] = useState<SymbolKind>("mountain");
  const [symbolSize, setSymbolSize] = useState(50);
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
  const live = useRef<{ kind: "land" | "region" | "relief"; stroke: LandStroke | RegionStroke } | null>(null);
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
      if (el) {
        paint(false);
        window.setTimeout(() => painter.current?.warm(), 150);
      }
    },
    [paint],
  );

  // After a change, show the quick version at once and the full-quality one a moment later, unless the next stroke starts first.
  const fullTimer = useRef(0);
  useEffect(() => {
    window.clearTimeout(fullTimer.current);
    paint(true);
    fullTimer.current = window.setTimeout(() => paint(false), 350);
  }, [drawing, hidden, selection, paint]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      window.clearTimeout(fullTimer.current);
    },
    [],
  );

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

  const chooseTool = useCallback((t: Tool, extra?: { land?: LandTool }) => {
    setTool(t);
    setSelection(null);
    setErase(false);
    if (t === "land") {
      setLandTool(extra?.land ?? "raise");
      setSize((s) => (s < 8 ? 60 : s));
    }
  }, []);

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
      else if (!mod && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "[" || k === "]") setSize((s) => Math.min(240, Math.max(6, Math.round(s * (k === "]" ? 1.15 : 1 / 1.15)))));
        else if (k === "e") chooseTool("land", { land: "lower" });
        else if (k === "m") chooseTool("land", { land: "smooth" });
        else if (k === "b") chooseTool("land", { land: "raise" });
        else if (k === "r") chooseTool("land", { land: "zone" });
        else if (k === "c") chooseTool("land", { land: "climate" });
        else if (k === "a") chooseTool("land", { land: "altitude" });
        else {
          const found = TOOLS.find((t) => t.key.toLowerCase() === k);
          if (found) chooseTool(found.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, undo, redo, remove, chooseTool]);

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
    window.clearTimeout(fullTimer.current);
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

    if (tool === "land") {
      const r = size;
      const painting = landTool === "raise" || landTool === "lower" || landTool === "smooth";
      const mode: LandMode = painting ? landTool : erase ? "lower" : "raise";
      const kind = painting ? "land" : landTool === "altitude" ? "relief" : "region";
      const base = {
        r,
        ...(mode !== "raise" ? { mode } : {}),
        ...(landTool === "raise" || landTool === "lower" ? { rough } : {}),
        ...(landTool === "climate" ? { rough: 0.8, feather: 1 } : landTool === "zone" ? { feather: 0.2 } : {}),
        pts: [start.x, start.y],
      };
      const stroke: LandStroke | RegionStroke = kind === "region" ? { ...base, color: landTool === "climate" ? climateColor : regionColor } : base;
      live.current = { kind, stroke };
      schedule(true);
      trackPointer(
        (ev) => {
          const p = locate(ev);
          const n = stroke.pts.length;
          if (Math.hypot(p.x - stroke.pts[n - 2], p.y - stroke.pts[n - 1]) < Math.max(2, r * 0.25)) return;
          stroke.pts.push(p.x, p.y);
          schedule(true);
        },
        () => {
          const finished = { ...stroke, pts: thin(stroke.pts, Math.max(1, r * 0.12)).map((v) => Math.round(v * 10) / 10) };
          live.current = null;
          if (kind === "land") apply({ ...d, land: [...d.land, finished] });
          else if (kind === "relief") apply({ ...d, heights: [...d.heights, finished] });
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
      const text = labelStyle === "place" ? t("Place name") : labelStyle === "region" ? t("Region") : t("Sea");
      const label: MapLabel = { id: newItemId(), text, x: start.x, y: start.y, size: labelSize, style: labelStyle, rotation: 0, curve: 0 };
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
    const showRing = active && (tool === "land" || (tool === "symbol" && erase));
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
    setTool: chooseTool,
    size,
    setSize,
    landTool,
    setLandTool,
    erase,
    setErase,
    rough,
    setRough,
    regionColor,
    setRegionColor,
    climateColor,
    setClimateColor,
    pathKind,
    setPathKind,
    pathWidth,
    setPathWidth,
    symbolGroup,
    setSymbolGroup,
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
    drawSymbol(ctx, kind, canvas.width / 2, canvas.height - 10, 40, t, 0);
  }, [kind, theme]);
  return <canvas ref={ref} width={64} height={64} />;
}

function Slider({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="md-slider">
      <span>
        {label} <em>{step < 1 ? value.toFixed(2).replace(/0$/, "") : Math.round(value)}</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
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

/** The column of tools on the left: icons only, the name shows when you hover. */
export function DrawRail({ editor }: { editor: DrawEditor }) {
  return (
    <nav className="md-rail" aria-label={t("Map tools")}>
      {TOOLS.map((t) => (
        <button key={t.id} className={editor.tool === t.id ? "on" : ""} onClick={() => editor.setTool(t.id)} title={`${t.label} (${t.key})`} aria-label={t.label} aria-pressed={editor.tool === t.id}>
          {t.icon}
        </button>
      ))}
    </nav>
  );
}

const LAND_TOOLS: { id: LandTool; label: string; icon: ReactNode }[] = [
  { id: "raise", label: t("Create land (B)"), icon: <Paintbrush size={17} /> },
  { id: "lower", label: t("Delete land (E)"), icon: <Eraser size={17} /> },
  { id: "smooth", label: t("Smooth the coast (M)"), icon: <Spline size={17} /> },
  { id: "zone", label: t("Colour zones (R)"), icon: <Palette size={17} /> },
  { id: "climate", label: t("Climate: arid, green, cold (C)"), icon: <Sun size={17} /> },
  { id: "altitude", label: t("Altitude: raise mountains (A)"), icon: <MountainSnow size={17} /> },
];

const PATH_SAMPLES: Record<PathKind, { dash?: string; width: number; color?: string }> = {
  river: { width: 4, color: "#5d93bb" },
  road: { dash: "7 4", width: 2 },
  trail: { dash: "1 5", width: 3 },
  border: { dash: "9 3 2 3", width: 2 },
  sea: { dash: "11 6", width: 2 },
};

const GROUP_ICONS: Record<SymbolGroup, ReactNode> = {
  nature: <TreePine size={16} />,
  places: <Castle size={16} />,
  sites: <Landmark size={16} />,
  sea: <Ship size={16} />,
};

/** A row of icon buttons; each says what it is when hovered. */
function IconRow<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; icon: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="md-icons" role="group">
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)} title={o.label} aria-label={o.label}>
          {o.icon}
        </button>
      ))}
    </div>
  );
}

/** The options of the tool in hand (kept short), or the map's settings behind the cog. */
export function DrawPanel({ editor }: { editor: DrawEditor }) {
  const d = editor.drawing!;
  const sel = editor.selection;
  const selectedSymbol = sel?.type === "symbol" ? d.symbols.find((s) => s.id === sel.id) : undefined;
  const selectedLabel = sel?.type === "label" ? d.labels.find((l) => l.id === sel.id) : undefined;
  const selectedPath = sel?.type === "path" ? d.paths.find((p) => p.id === sel.id) : undefined;
  const labelInput = useRef<HTMLInputElement>(null);
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    if (editor.labelFocus) labelInput.current?.select();
  }, [editor.labelFocus, selectedLabel?.id]);

  const patchLabel = (patch: Partial<MapLabel>, key: string) => editor.apply({ ...d, labels: d.labels.map((l) => (l.id === selectedLabel?.id ? { ...l, ...patch } : l)) }, key);
  const patchSymbol = (patch: Partial<MapSymbol>, key: string) => editor.apply({ ...d, symbols: d.symbols.map((s) => (s.id === selectedSymbol?.id ? { ...s, ...patch } : s)) }, key);
  const patchPath = (patch: Partial<MapPath>, key: string) => editor.apply({ ...d, paths: d.paths.map((p) => (p.id === selectedPath?.id ? { ...p, ...patch } : p)) }, key);
  const patchStyle = (patch: Partial<MapStyle>, key: string) => editor.apply({ ...d, style: { ...d.style, ...patch } }, `style:${key}`);
  const scale = Math.max(0.6, d.width / 2000);
  const symbols = SYMBOLS.filter((s) => s.group === editor.symbolGroup);
  const colorTool = editor.landTool === "zone" || editor.landTool === "climate" || editor.landTool === "altitude";

  return (
    <aside className="md-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <header className="md-head">
        <span>
          <button className="md-icon" onClick={editor.undo} disabled={!editor.canUndo} title={t("Undo (Ctrl+Z)")} aria-label={t("Undo")}>
            <Undo2 size={16} />
          </button>
          <button className="md-icon" onClick={editor.redo} disabled={!editor.canRedo} title={t("Redo (Ctrl+Shift+Z)")} aria-label={t("Redo")}>
            <Redo2 size={16} />
          </button>
        </span>
        <button className={`md-icon${settings ? " on" : ""}`} onClick={() => setSettings(!settings)} title={t("Map settings")} aria-label={t("Map settings")} aria-pressed={settings}>
          <Settings size={16} />
        </button>
      </header>

      {settings ? (
        <>
          <section>
            <h4>{t("Style")}</h4>
            <div className="md-themes">
              {Object.values(MAP_THEMES).map((t) => (
                <button key={t.id} className={d.theme === t.id ? "on" : ""} onClick={() => editor.apply({ ...d, theme: t.id })} title={t.label} aria-label={t.label}>
                  <i style={{ background: `linear-gradient(135deg, ${t.water} 50%, ${t.land} 50%)`, borderColor: t.outline }} />
                  {t.label}
                </button>
              ))}
            </div>
            <Slider label={t("Shallows")} value={d.style.shallows} min={0} max={2} step={0.05} onChange={(shallows) => patchStyle({ shallows }, "shallows")} />
            <Slider label={t("Coast ink")} value={d.style.outline} min={0} max={2} step={0.05} onChange={(outline) => patchStyle({ outline }, "outline")} />
            <Slider label={t("Paper grain")} value={d.style.grain} min={0} max={1.5} step={0.05} onChange={(grain) => patchStyle({ grain }, "grain")} />
            <Slider label={t("Vignette")} value={d.style.vignette} min={0} max={1.5} step={0.05} onChange={(vignette) => patchStyle({ vignette }, "vignette")} />
            <label className="md-check">
              <input type="checkbox" checked={d.style.ripples} onChange={(e) => patchStyle({ ripples: e.target.checked }, "ripples")} /> {t("Wave lines")}</label>
            <label className="md-check">
              <input type="checkbox" checked={d.style.regionsOnLand} onChange={(e) => patchStyle({ regionsOnLand: e.target.checked }, "onland")} /> {t("Zones only on land")}</label>
            <label className="md-check">
              <input type="checkbox" checked={d.style.frame} onChange={(e) => patchStyle({ frame: e.target.checked }, "frame")} /> {t("Frame")}</label>
          </section>
          <section>
            <h4>{t("Grid")}</h4>
            <Segmented value={d.style.grid} options={[{ id: "none", label: t("None") }, { id: "square", label: t("Square") }, { id: "hex", label: t("Hex") }]} onChange={(grid) => patchStyle({ grid }, "grid")} />
            {d.style.grid !== "none" && <Slider label={t("Cell size")} value={d.style.gridSize} min={40} max={400} onChange={(gridSize) => patchStyle({ gridSize }, "gridsize")} />}
          </section>
          <section>
            <h4>{t("Layers")}</h4>
            <div className="md-layers">
              {LAYERS.map((l) => (
                <button key={l.id} className={editor.hidden.has(l.id) ? "off" : ""} onClick={() => editor.toggleLayer(l.id)} aria-pressed={!editor.hidden.has(l.id)}>
                  {editor.hidden.has(l.id) ? <EyeOff size={14} /> : <Eye size={14} />} {l.label}
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {editor.tool === "land" && (
            <section>
              <IconRow value={editor.landTool} options={LAND_TOOLS} onChange={editor.setLandTool} />
              <Slider label={t("Size")} value={editor.size} min={8} max={240} onChange={editor.setSize} />
              {(editor.landTool === "raise" || editor.landTool === "lower") && <Slider label={t("Roughness")} value={editor.rough} min={0} max={2} step={0.05} onChange={editor.setRough} />}
              {editor.landTool === "zone" && (
                <div className="md-swatches">
                  {REGION_COLORS.map((c) => (
                    <button key={c} className={`cv-swatch${editor.regionColor === c ? " on" : ""}`} style={{ background: c }} onClick={() => editor.setRegionColor(c)} aria-label={t("Colour {c}", { c })} title={t("Zone colour")} />
                  ))}
                  <input type="color" className="md-color" value={editor.regionColor} onChange={(e) => editor.setRegionColor(e.target.value)} title={t("Any colour")} aria-label={t("Any colour")} />
                </div>
              )}
              {editor.landTool === "climate" && (
                <div className="md-swatches">
                  {CLIMATES.map((c) => (
                    <button key={c.id} className={`cv-swatch${editor.climateColor === c.color ? " on" : ""}`} style={{ background: c.color }} onClick={() => editor.setClimateColor(c.color)} aria-label={c.label} title={c.label} />
                  ))}
                  <input type="color" className="md-color" value={editor.climateColor} onChange={(e) => editor.setClimateColor(e.target.value)} title={t("Any colour")} aria-label={t("Any colour")} />
                </div>
              )}
              {colorTool && (
                <button className={`md-toggle${editor.erase ? " on" : ""}`} onClick={() => editor.setErase(!editor.erase)} title={editor.landTool === "altitude" ? t("Lower ground again") : t("Wipe colour away")} aria-pressed={editor.erase}>
                  <Eraser size={15} />
                </button>
              )}
              {editor.landTool === "raise" && (
                <button className="md-toggle" onClick={() => editor.apply({ ...d, land: [...d.land, ...generateLand(d.width, d.height, "continent", Math.floor(Math.random() * 1e6))] })} title={t("Generate a continent")} aria-label={t("Generate a continent")}>
                  <Sparkles size={15} />
                </button>
              )}
            </section>
          )}

          {editor.tool === "path" && (
            <section>
              <div className="md-icons" role="group">
                {PATH_KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className={editor.pathKind === k.id ? "on" : ""}
                    title={k.label}
                    aria-label={k.label}
                    onClick={() => {
                      editor.setPathKind(k.id);
                      editor.setPathWidth(k.width);
                    }}
                  >
                    <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden>
                      <path d="M1 12 C8 2 14 14 25 4" fill="none" stroke={PATH_SAMPLES[k.id].color ?? "currentColor"} strokeWidth={PATH_SAMPLES[k.id].width} strokeDasharray={PATH_SAMPLES[k.id].dash} strokeLinecap="round" />
                    </svg>
                  </button>
                ))}
              </div>
              <Slider label={t("Width")} value={editor.pathWidth} min={1} max={20} onChange={editor.setPathWidth} />
            </section>
          )}

          {editor.tool === "symbol" && (
            <section>
              <IconRow value={editor.symbolGroup} options={SYMBOL_GROUPS.map((g) => ({ id: g.id, label: g.label, icon: GROUP_ICONS[g.id] }))} onChange={editor.setSymbolGroup} />
              <div className="md-symbols">
                {symbols.map((s) => (
                  <button
                    key={s.id}
                    className={editor.symbolKind === s.id && !editor.erase ? "on" : ""}
                    onClick={() => {
                      editor.setSymbolKind(s.id);
                      editor.setSymbolSize(s.size * scale);
                      editor.setErase(false);
                    }}
                    title={s.label}
                    aria-label={s.label}
                  >
                    <SymbolPreview kind={s.id} theme={d.theme} />
                  </button>
                ))}
              </div>
              <Slider label={t("Size")} value={editor.symbolSize} min={12} max={220} onChange={editor.setSymbolSize} />
              <button className={`md-toggle${editor.erase ? " on" : ""}`} onClick={() => editor.setErase(!editor.erase)} title={t("Erase symbols")} aria-label={t("Erase symbols")} aria-pressed={editor.erase}>
                <Eraser size={15} />
              </button>
              {editor.erase && <Slider label={t("Eraser")} value={editor.size} min={8} max={200} onChange={editor.setSize} />}
            </section>
          )}

          {editor.tool === "label" && (
            <section>
              <Segmented value={editor.labelStyle} options={LABEL_STYLES.map((s) => ({ id: s.id, label: s.label }))} onChange={(s) => { editor.setLabelStyle(s); editor.setLabelSize(LABEL_STYLES.find((x) => x.id === s)!.size * scale); }} />
              <Slider label={t("Size")} value={editor.labelSize} min={12} max={120} onChange={editor.setLabelSize} />
            </section>
          )}

          {(selectedSymbol || selectedLabel || selectedPath) && (
            <section className="md-inspector">
              {selectedLabel && (
                <>
                  <input ref={labelInput} className="md-text" value={selectedLabel.text} onChange={(e) => patchLabel({ text: e.target.value }, `text:${selectedLabel.id}`)} aria-label={t("Label text")} />
                  <Segmented value={selectedLabel.style} options={LABEL_STYLES.map((s) => ({ id: s.id, label: s.label }))} onChange={(style) => patchLabel({ style }, `style:${selectedLabel.id}`)} />
                  <Slider label={t("Size")} value={selectedLabel.size} min={12} max={140} onChange={(size) => patchLabel({ size }, `size:${selectedLabel.id}`)} />
                  <Slider label={t("Rotation")} value={selectedLabel.rotation} min={-90} max={90} onChange={(rotation) => patchLabel({ rotation }, `rot:${selectedLabel.id}`)} />
                  <Slider label={t("Curve")} value={selectedLabel.curve} min={-1} max={1} step={0.05} onChange={(curve) => patchLabel({ curve }, `curve:${selectedLabel.id}`)} />
                </>
              )}
              {selectedSymbol && <Slider label={t("Size")} value={selectedSymbol.size} min={12} max={260} onChange={(size) => patchSymbol({ size }, `size:${selectedSymbol.id}`)} />}
              {selectedPath && <Slider label={t("Width")} value={selectedPath.width} min={1} max={24} onChange={(width) => patchPath({ width }, `w:${selectedPath.id}`)} />}
              <button className="md-delete" onClick={() => editor.remove()}>
                {t("Delete")}</button>
            </section>
          )}
        </>
      )}
    </aside>
  );
}
