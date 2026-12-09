import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { useEffect, useRef } from "react";
import type { GraphSettings } from "../lib/graphSettings";
import type { GraphEdge, GraphNode, Section } from "../lib/links";

export const SECTION_COLOR: Record<Section, string> = {
  manuscript: "#7f93b5",
  characters: "#e0714b",
  places: "#46ab7d",
  notes: "#d9b04a",
  research: "#a283d6",
  other: "#9a9a9a",
};

interface SimNode extends SimulationNodeDatum, GraphNode {}
type SimLink = SimulationLinkDatum<SimNode> & { kind: GraphEdge["kind"] };

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  settings: GraphSettings;
  /** Highlighted item (the open note in the local graph). */
  focus?: string;
  /** Smaller nodes, labels always on: for the side panel. */
  compact?: boolean;
  /** Change this number to re-frame the whole graph. */
  fitSignal?: number;
  onOpen: (id: string) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function radiusOf(n: GraphNode, size: number, compact?: boolean) {
  const base = n.ghost ? 3.5 : 4 + Math.min(9, Math.sqrt(n.degree) * 2.1);
  return base * size * (compact ? 0.8 : 1);
}

function applyForces(sim: Simulation<SimNode, SimLink>, st: GraphSettings, compact?: boolean) {
  const scale = compact ? 0.6 : 1;
  (sim.force("link") as ReturnType<typeof forceLink<SimNode, SimLink>>).distance(st.linkDistance * scale).strength(0.1 + st.linkForce * 0.9);
  (sim.force("charge") as ReturnType<typeof forceManyBody>).strength(-(30 + st.repel * 330) * scale);
  (sim.force("x") as ReturnType<typeof forceX>).strength(0.01 + st.center * 0.19);
  (sim.force("y") as ReturnType<typeof forceY>).strength(0.01 + st.center * 0.19);
  (sim.force("collide") as ReturnType<typeof forceCollide<SimNode>>).radius((d) => radiusOf(d, st.nodeSize, compact) + 3);
}

const forcesKey = (st: GraphSettings, compact?: boolean) => [st.center, st.repel, st.linkForce, st.linkDistance, st.nodeSize, compact].join("|");

/**
 * A force-directed map of how everything in the book connects. Hover a dot to light up its
 * neighbours, drag a dot to move it, drag the background to pan, scroll to zoom, click to open,
 * double-click the background to frame everything again.
 */
export function GraphView({ nodes, edges, settings, focus, compact, fitSignal, onOpen }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({
    sim: null as Simulation<SimNode, SimLink> | null,
    nodes: [] as SimNode[],
    links: [] as SimLink[],
    k: 1,
    tx: 0,
    ty: 0,
    hover: null as string | null,
    touched: false,
    forceKey: "",
    width: 300,
    height: 200,
    draw: () => undefined as void,
    fit: () => undefined as void,
  });
  const live = useRef({ onOpen, focus, compact, settings });
  live.current = { onOpen, focus, compact, settings };

  // (Re)build the simulation when the data changes, keeping the positions already found.
  useEffect(() => {
    const s = state.current;
    const previous = new Map(s.nodes.map((n) => [n.id, n]));
    s.nodes = nodes.map((n) => ({ ...n, x: previous.get(n.id)?.x, y: previous.get(n.id)?.y }));
    s.links = edges.map((e) => ({ source: e.source, target: e.target, kind: e.kind }));
    s.sim?.stop();
    s.fit = () => {
      if (!s.nodes.length) return;
      const xs = s.nodes.map((n) => n.x ?? 0);
      const ys = s.nodes.map((n) => n.y ?? 0);
      const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const pad = live.current.compact ? 56 : 110;
      const fit = Math.min((s.width - pad) / Math.max(maxX - minX, 1), (s.height - pad) / Math.max(maxY - minY, 1));
      s.k = clamp(fit, 0.2, live.current.compact ? 1.6 : 2.2);
      s.tx = -((minX + maxX) / 2) * s.k;
      s.ty = -((minY + maxY) / 2) * s.k;
    };
    const sim = forceSimulation(s.nodes)
      .force("link", forceLink<SimNode, SimLink>(s.links).id((d) => d.id))
      .force("charge", forceManyBody())
      .force("x", forceX(0))
      .force("y", forceY(0))
      .force("collide", forceCollide<SimNode>())
      .alphaDecay(0.03)
      .on("tick", () => {
        if (!s.touched) s.fit();
        s.draw();
      });
    applyForces(sim, live.current.settings, compact);
    s.forceKey = forcesKey(live.current.settings, compact);
    s.sim = sim;
    // Settle most of the layout up front so the view opens already framed.
    sim.stop();
    sim.tick(160);
    if (!s.touched) s.fit();
    s.draw();
    sim.alpha(0.12).restart();
    return () => void sim.stop();
  }, [nodes, edges, compact]);

  // Sliders reshape the same simulation instead of starting over.
  useEffect(() => {
    const s = state.current;
    const key = forcesKey(settings, compact);
    if (!s.sim || key === s.forceKey) return;
    s.forceKey = key;
    applyForces(s.sim, settings, compact);
    s.sim.alpha(0.6).restart();
  }, [settings, compact]);

  useEffect(() => {
    if (fitSignal === undefined) return;
    const s = state.current;
    s.touched = false;
    s.fit();
    s.draw();
  }, [fitSignal]);

  // Display-only settings (colours, sizes, arrows, label fade) just need a repaint.
  useEffect(() => {
    state.current.draw();
  }, [settings, focus, nodes]);

  useEffect(() => {
    const el = canvas.current!;
    const s = state.current;
    const ctx = el.getContext("2d")!;
    const world = (x: number, y: number) => ({ x: (x - s.width / 2 - s.tx) / s.k, y: (y - s.height / 2 - s.ty) / s.k });

    s.draw = () => {
      const { settings: st, focus: focusId, compact: small } = live.current;
      const css = getComputedStyle(el);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const ink = v("--ink", "#222");
      const muted = v("--muted", "#888");
      const accent = v("--accent", "#c0392b");
      const surface = v("--page", "#fff");

      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.width, s.height);

      // What is lit up: the hovered dot, or the open page in the local graph.
      const spot = s.hover ?? focusId ?? null;
      const near = new Set<string>();
      if (spot) {
        near.add(spot);
        for (const l of s.links) {
          const a = (l.source as SimNode).id;
          const b = (l.target as SimNode).id;
          if (a === spot) near.add(b);
          if (b === spot) near.add(a);
        }
      }
      const dim = s.hover !== null;

      ctx.translate(s.width / 2 + s.tx, s.height / 2 + s.ty);
      ctx.scale(s.k, s.k);
      const px = 1 / s.k;

      // Links
      for (const l of s.links) {
        const a = l.source as SimNode;
        const b = l.target as SimNode;
        const lit = spot !== null && (a.id === spot || b.id === spot);
        ctx.globalAlpha = dim ? (lit ? 0.95 : 0.06) : lit ? 0.85 : 0.32;
        ctx.strokeStyle = lit ? accent : muted;
        ctx.lineWidth = px * (lit ? 1.6 : 1) * st.linkWidth;
        ctx.setLineDash(l.kind === "appears" ? [4 * px, 4 * px] : []);
        const [x1, y1, x2, y2] = [a.x ?? 0, a.y ?? 0, b.x ?? 0, b.y ?? 0];
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        if (st.arrows && l.kind === "link") {
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const gap = radiusOf(b, st.nodeSize, small) + 2 * px;
          const size = (5 + st.linkWidth * 2) * px;
          const tipX = x2 - Math.cos(angle) * gap;
          const tipY = y2 - Math.sin(angle) * gap;
          ctx.setLineDash([]);
          ctx.fillStyle = lit ? accent : muted;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - Math.cos(angle - 0.45) * size, tipY - Math.sin(angle - 0.45) * size);
          ctx.lineTo(tipX - Math.cos(angle + 0.45) * size, tipY - Math.sin(angle + 0.45) * size);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.setLineDash([]);

      // Dots
      for (const n of s.nodes) {
        const lit = !dim || near.has(n.id);
        const r = radiusOf(n, st.nodeSize, small);
        const color = n.ghost ? muted : SECTION_COLOR[n.section];
        ctx.globalAlpha = lit ? 1 : 0.22;
        ctx.beginPath();
        ctx.arc(n.x ?? 0, n.y ?? 0, r, 0, Math.PI * 2);
        if (n.ghost) {
          ctx.fillStyle = surface;
          ctx.fill();
          ctx.setLineDash([2.5 * px, 2.5 * px]);
          ctx.strokeStyle = muted;
          ctx.lineWidth = 1.2 * px;
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.save();
          if (n.id === s.hover) {
            ctx.shadowColor = color;
            ctx.shadowBlur = 18 * dpr;
          }
          ctx.fillStyle = color;
          ctx.fill();
          ctx.restore();
        }
        if (n.id === focusId) {
          ctx.beginPath();
          ctx.arc(n.x ?? 0, n.y ?? 0, r + 3 * px, 0, Math.PI * 2);
          ctx.lineWidth = 1.6 * px;
          ctx.strokeStyle = accent;
          ctx.stroke();
        }
      }

      // Labels fade in as you zoom, like Obsidian's "text fade threshold".
      const fadeAt = 0.25 + st.textFade * 2.2;
      const zoomAlpha = small ? 1 : clamp((s.k - fadeAt + 0.35) / 0.35, 0, 1);
      ctx.font = `${(small ? 11 : 12) * px}px "Source Sans 3 Variable", "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      for (const n of s.nodes) {
        const isSpot = n.id === s.hover || n.id === focusId;
        const lit = !dim || near.has(n.id);
        const alpha = isSpot ? 1 : !lit ? 0 : dim ? 0.9 : zoomAlpha * 0.85;
        if (alpha < 0.03) continue;
        const y = (n.y ?? 0) + radiusOf(n, st.nodeSize, small) + 13 * px;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3.5 * px;
        ctx.strokeStyle = surface;
        ctx.strokeText(n.label, n.x ?? 0, y);
        ctx.fillStyle = n.ghost && !isSpot ? muted : ink;
        ctx.fillText(n.label, n.x ?? 0, y);
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const box = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      s.width = box.width;
      s.height = box.height;
      el.width = Math.round(box.width * dpr);
      el.height = Math.round(box.height * dpr);
      if (!s.touched) s.fit();
      s.draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const pick = (x: number, y: number) => {
      const p = world(x, y);
      const { settings: st, compact: small } = live.current;
      let best: SimNode | null = null;
      let bestDistance = Infinity;
      for (const n of s.nodes) {
        const d = Math.hypot((n.x ?? 0) - p.x, (n.y ?? 0) - p.y);
        if (d <= radiusOf(n, st.nodeSize, small) + 4 / s.k && d < bestDistance) {
          best = n;
          bestDistance = d;
        }
      }
      return best;
    };

    let drag: { node: SimNode | null; startX: number; startY: number; lastX: number; lastY: number; moved: boolean } | null = null;
    const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };

    const onDown = (e: PointerEvent) => {
      const p = local(e);
      el.setPointerCapture(e.pointerId);
      drag = { node: pick(p.x, p.y), startX: p.x, startY: p.y, lastX: p.x, lastY: p.y, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (!drag) {
        const id = pick(p.x, p.y)?.id ?? null;
        if (id !== s.hover) {
          s.hover = id;
          el.style.cursor = id ? "pointer" : "grab";
          s.draw();
        }
        return;
      }
      if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 4) {
        drag.moved = true;
        s.touched = true;
        el.style.cursor = "grabbing";
      }
      if (drag.node && drag.moved) {
        const w = world(p.x, p.y);
        drag.node.fx = w.x;
        drag.node.fy = w.y;
        s.hover = drag.node.id;
        s.sim?.alphaTarget(0.25).restart();
      } else if (!drag.node && drag.moved) {
        s.tx += p.x - drag.lastX;
        s.ty += p.y - drag.lastY;
        s.draw();
      }
      drag.lastX = p.x;
      drag.lastY = p.y;
    };
    const onUp = () => {
      if (!drag) return;
      if (drag.node) {
        drag.node.fx = null;
        drag.node.fy = null;
        s.sim?.alphaTarget(0);
        if (!drag.moved) live.current.onOpen(drag.node.id);
      }
      el.style.cursor = s.hover ? "pointer" : "grab";
      drag = null;
    };
    const onLeave = () => {
      if (!drag && s.hover) {
        s.hover = null;
        s.draw();
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      s.touched = true;
      const p = local(e);
      const before = world(p.x, p.y);
      s.k = clamp(s.k * (e.deltaY < 0 ? 1.14 : 1 / 1.14), 0.15, 5);
      s.tx = p.x - s.width / 2 - before.x * s.k;
      s.ty = p.y - s.height / 2 - before.y * s.k;
      s.draw();
    };
    const onDouble = (e: MouseEvent) => {
      const p = local(e);
      if (pick(p.x, p.y)) return;
      s.touched = false;
      s.fit();
      s.draw();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("dblclick", onDouble);
    return () => {
      observer.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("dblclick", onDouble);
    };
  }, []);

  return <canvas ref={canvas} className="graph-canvas" role="img" aria-label="Graph of how notes, characters and places connect" />;
}
