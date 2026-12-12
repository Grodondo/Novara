import { ArrowLeft, Maximize, Minus, Plus, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { edgePath, parseCanvas, parseMap } from "../lib/boards";
import { fsApi } from "../lib/api";
import { excerptAround, SECTION_COLOR, type Section } from "../lib/links";
import { applyPositions, layoutOverview, moveNodes, neighbours, overviewEdges, type OverviewNode } from "../lib/overview";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { totalsByPath } from "../lib/tree";
import { useAppearances, useLinkIndex } from "../lib/useLinks";
import { Avatar } from "./Avatar";
import { t, nWords, nScenes } from "../i18n";

const FILE = ".overview.json";
type Positions = Record<string, { x: number; y: number }>;

const SECTION_NAME: Record<string, string> = { characters: t("Characters"), manuscript: t("Manuscript"), places: t("Places and maps"), notes: t("Notes"), research: t("Research") };
const KIND_NAME: Record<string, string> = { character: t("Character"), chapter: t("Chapter"), scene: t("Scene"), place: t("Place"), map: t("Map"), note: t("Note"), canvas: t("Canvas"), research: t("Research") };

/**
 * The whole book on one canvas, built automatically: every character, chapter, scene, place, map, note and
 * research page is a card, lines show how they link, and hovering a card lights up everything it connects to.
 * New pages appear by themselves. Drag cards to arrange them; the arrangement is remembered.
 */
export function OverviewView() {
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const docs = useStore((s) => s.docs);
  const words = useStore((s) => s.words);
  const boards = useStore((s) => s.boards);
  const root = useStore((s) => s.root);
  const open = useStore((s) => s.open);
  const goBack = useStore((s) => s.goBack);
  const canGoBack = useStore((s) => s.history.length > 0);
  const index = useLinkIndex();
  const appearances = useAppearances(true);

  const layout = useMemo(() => layoutOverview(tree, characters), [tree, characters]);
  const [saved, setSaved] = useState<Positions>({});
  const [loaded, setLoaded] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(saved);
  latest.current = saved;

  const [hidden, setHidden] = useState<Set<Section>>(new Set());
  const [showLinks, setShowLinks] = useState(true);
  const [query, setQuery] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // The writer's arrangement lives in the book, in a hidden file next to book.json.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const text = root ? await fsApi.readText(root, FILE) : null;
        const parsed = text ? (JSON.parse(text) as { positions?: Positions }) : null;
        if (!cancelled && parsed?.positions) setSaved(parsed.positions);
      } catch {
        /* no arrangement yet */
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [root]);

  const persist = () => {
    if (root && dirty.current) {
      dirty.current = false;
      void fsApi.writeText(root, FILE, JSON.stringify({ version: 1, positions: latest.current }, null, 2));
    }
  };
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    const timer = window.setTimeout(persist, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, loaded]);
  useEffect(() => persist, []); // eslint-disable-line react-hooks/exhaustive-deps

  const allNodes = useMemo(() => applyPositions(layout, saved), [layout, saved]);
  const nodes = useMemo(() => allNodes.filter((n) => !hidden.has(n.section)), [allNodes, hidden]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const edges = useMemo(() => overviewEdges(new Set(byId.keys()), index.outgoing, appearances), [byId, index, appearances]);
  const near = useMemo(() => (hover ? neighbours(edges, hover) : null), [edges, hover]);
  const q = query.trim().toLowerCase();
  const matching = useMemo(() => (q ? new Set(nodes.filter((n) => n.title.toLowerCase().includes(q)).map((n) => n.id)) : null), [nodes, q]);

  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  const detail = (n: OverviewNode): { sub: string; dots: { color: string; name: string }[]; text: string } => {
    const dots = (n.kind === "scene" ? (appearances?.get(n.id) ?? []) : [])
      .flatMap((id) => characters.find((c) => c.id === id) ?? [])
      .slice(0, 9)
      .map((c) => ({ color: c.color, name: c.name }));
    switch (n.kind) {
      case "scene":
        return { sub: nWords(words[n.id] ?? 0), dots, text: "" };
      case "chapter": {
        const scenes = allNodes.filter((x) => x.group === n.id).length;
        return { sub: `${nScenes(scenes)} · ${nWords(totals.get(n.id) ?? 0)}`, dots, text: "" };
      }
      case "character": {
        const c = characters.find((x) => x.id === n.id);
        return { sub: [c?.role, c?.age && t("Age {age}", { age: c.age })].filter(Boolean).join(" · "), dots, text: "" };
      }
      case "map": {
        const pins = parseMap(boards[n.id]).pins.length;
        return { sub: `${pins} ${pins === 1 ? "pin" : "pins"}`, dots, text: "" };
      }
      case "canvas": {
        const cards = parseCanvas(boards[n.id]).cards.length;
        return { sub: `${cards} ${cards === 1 ? "card" : "cards"}`, dots, text: "" };
      }
      default:
        return { sub: "", dots, text: excerptAround(htmlToText(docs[n.id] ?? ""), "", 52) };
    }
  };

  const fit = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !nodes.length) return;
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y)) - 40;
    const maxX = Math.max(...nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...nodes.map((n) => n.y + n.h));
    const k = Math.min(1.2, Math.max(0.08, Math.min((r.width - 80) / (maxX - minX), (r.height - 140) / (maxY - minY))));
    setView({ k, x: r.width / 2 - ((minX + maxX) / 2) * k, y: r.height / 2 - ((minY + maxY) / 2) * k + 24 });
  };
  const fitted = useRef(false);
  useEffect(() => {
    if (!fitted.current && loaded && nodes.length) {
      fitted.current = true;
      fit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, nodes.length]);

  const zoomAt = (factor: number, px?: number, py?: number) => {
    const r = box.current!.getBoundingClientRect();
    const cx = px ?? r.width / 2;
    const cy = py ?? r.height / 2;
    const v = viewRef.current;
    const k = Math.min(2.5, Math.max(0.06, v.k * factor));
    setView({ k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k });
  };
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

  const panStart = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".ov-card, .ov-top, .ov-tools, .ov-hint, .ov-zoom")) return;
    const start = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
    const move = (ev: PointerEvent) => setView((v) => ({ ...v, x: start.vx + ev.clientX - start.x, y: start.vy + ev.clientY - start.y }));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const cardDown = (e: React.PointerEvent, node: OverviewNode) => {
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, moved: false };
    const base = allNodes;
    dragging.current = true;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 5) start.moved = true;
      if (!start.moved) return;
      const k = viewRef.current.k;
      const moved = moveNodes(base, node.id, (ev.clientX - start.x) / k, (ev.clientY - start.y) / k);
      dirty.current = true;
      setSaved((prev) => ({ ...prev, ...moved }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      dragging.current = false;
      if (!start.moved) open(node.id);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const toggleSection = (s: Section) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  const tidy = () => {
    dirty.current = true;
    setSaved({});
    requestAnimationFrame(fit);
  };

  const sectionCount = (s: Section) => allNodes.filter((n) => n.section === s).length;

  return (
    <div ref={box} className="overview" onPointerDown={panStart} style={{ backgroundSize: `${28 * view.k}px ${28 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <div className="ov-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {layout.bands
          .filter((b) => !hidden.has(b.section))
          .map((b) => (
            <div key={b.section} className="ov-band" style={{ left: b.x, top: b.y, width: Math.max(b.width, 320), ["--band" as string]: SECTION_COLOR[b.section] }}>
              <span>{SECTION_NAME[b.section] ?? b.label}</span>
            </div>
          ))}

        <svg className="ov-edges" width="1" height="1">
          <defs>
            <marker id="ov-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
            </marker>
          </defs>
          {edges.map((e) => {
            const a = byId.get(e.from);
            const b = byId.get(e.to);
            if (!a || !b) return null;
            const hot = hover !== null && (e.from === hover || e.to === hover);
            if (hover === null && (e.kind === "appears" || !showLinks)) return null;
            return (
              <path
                key={e.id}
                d={edgePath(a, b).d}
                className={`ov-edge ${e.kind}${hot ? " hot" : hover ? " faded" : ""}`}
                markerEnd={e.kind === "link" ? "url(#ov-arrow)" : undefined}
              />
            );
          })}
        </svg>

        {nodes.map((n) => {
          const d = detail(n);
          const dim = (near && !near.has(n.id)) || (matching && !matching.has(n.id));
          const stripe = n.kind === "character" ? (characters.find((c) => c.id === n.id)?.color ?? SECTION_COLOR[n.section]) : SECTION_COLOR[n.section];
          const character = n.kind === "character" ? characters.find((c) => c.id === n.id) : undefined;
          return (
            <div
              key={n.id}
              className={`ov-card ov-${n.kind}${dim ? " dim" : ""}${hover === n.id ? " focus" : ""}`}
              style={{ left: n.x, top: n.y, width: n.w, height: n.h, ["--stripe" as string]: stripe }}
              onPointerDown={(e) => cardDown(e, n)}
              onPointerEnter={() => !dragging.current && setHover(n.id)}
              onPointerLeave={() => !dragging.current && setHover(null)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && open(n.id)}
              title={t("{kind}: {title}. Click to open, drag to move.", { kind: KIND_NAME[n.kind], title: n.title })}
            >
              <div className="ov-card-head">
                {character && <Avatar character={character} size={22} />}
                <strong>{n.title}</strong>
              </div>
              {d.sub && <small>{d.sub}</small>}
              {d.text && <p>{d.text}</p>}
              {d.dots.length > 0 && (
                <span className="ov-dots">
                  {d.dots.map((dot) => (
                    <i key={dot.name} style={{ background: dot.color }} title={dot.name} />
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="ov-top">
        <button className="crumbs-back" onClick={goBack} disabled={!canGoBack} title={t("Back")} aria-label={t("Back")}>
          <ArrowLeft size={16} strokeWidth={2} />
        </button>
        <strong>{t("Book overview")}</strong>
      </div>

      <div className="ov-tools">
        <div className="ov-search">
          <Search size={14} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Find a card…")} aria-label={t("Find a card")} />
        </div>
        {layout.bands.map((b) => (
          <button key={b.section} className={`ov-pill${hidden.has(b.section) ? "" : " on"}`} aria-pressed={!hidden.has(b.section)} onClick={() => toggleSection(b.section)} title={hidden.has(b.section) ? t("Show") : t("Hide")}>
            <i style={{ background: SECTION_COLOR[b.section] }} />
            {SECTION_NAME[b.section] ?? b.label}
            <span>{sectionCount(b.section)}</span>
          </button>
        ))}
        <button className={`ov-pill${showLinks ? " on" : ""}`} aria-pressed={showLinks} onClick={() => setShowLinks(!showLinks)} title={t("Draw the [[links]] between cards all the time (hovering a card always shows its connections)")}>
          {t("Links")}</button>
        <button className="ov-pill" onClick={tidy} title={t("Forget your arrangement and lay everything out again")}>
          <RotateCcw size={13} /> {t("Tidy up")}</button>
      </div>

      <div className="ov-zoom cv-group">
        <button className="cv-tool" onClick={() => zoomAt(1.25)} aria-label={t("Zoom in")} title={t("Zoom in")}>
          <Plus size={17} />
        </button>
        <button className="cv-tool" onClick={fit} aria-label={t("Show everything")} title={t("Show everything")}>
          <Maximize size={17} />
        </button>
        <button className="cv-tool" onClick={() => zoomAt(0.8)} aria-label={t("Zoom out")} title={t("Zoom out")}>
          <Minus size={17} />
        </button>
      </div>

      <p className="ov-hint">
        {nodes.length === 0 ? t("Nothing to show yet. Write a scene or create a character and it will appear here.") : t("Hover a card to see what it connects to. Click to open it, drag to arrange. New pages appear by themselves.")}
      </p>
    </div>
  );
}
