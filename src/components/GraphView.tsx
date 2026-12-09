import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { useEffect, useRef } from "react";
import type { GraphEdge, GraphNode, Section } from "../lib/links";

export const SECTION_COLOR: Record<Section, string> = {
  manuscript: "#7a8ba6",
  characters: "#d1623f",
  places: "#3f9b72",
  notes: "#d4a93a",
  research: "#9172c4",
  other: "#9a9a9a",
};

interface SimNode extends SimulationNodeDatum, GraphNode {}
type SimLink = SimulationLinkDatum<SimNode> & { kind: GraphEdge["kind"] };

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Highlighted item (the open note in the local graph). */
  focus?: string;
  /** Smaller nodes and fewer labels, for the side panel. */
  compact?: boolean;
  onOpen: (id: string) => void;
}

const radiusOf = (n: GraphNode, compact?: boolean) => (compact ? 4 : 5) + Math.min(10, Math.sqrt(n.degree) * 2.2);

/**
 * A force-directed map of how everything in the book connects. Drag a dot to move it, drag the
 * background to pan, scroll to zoom, click a dot to open it.
 */
export function GraphView({ nodes, edges, focus, compact, onOpen }: Props) {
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
    width: 300,
    height: 200,
    draw: () => undefined as void,
    fit: () => undefined as void,
  });
  const callbacks = useRef({ onOpen, focus, compact });
  callbacks.current = { onOpen, focus, compact };

  // (Re)build the simulation when the data changes, keeping the positions already found.
  useEffect(() => {
    const s = state.current;
    const previous = new Map(s.nodes.map((n) => [n.id, n]));
    s.nodes = nodes.map((n) => ({ ...n, x: previous.get(n.id)?.x, y: previous.get(n.id)?.y }));
    s.links = edges.map((e) => ({ source: e.source, target: e.target, kind: e.kind }));
    s.sim?.stop();
    s.fit = () => {
      if (s.touched || !s.nodes.length) return;
      const xs = s.nodes.map((n) => n.x ?? 0);
      const ys = s.nodes.map((n) => n.y ?? 0);
      const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const fit = Math.min((s.width - 100) / Math.max(maxX - minX, 1), (s.height - 100) / Math.max(maxY - minY, 1));
      s.k = Math.min(compact ? 1.6 : 2.4, Math.max(0.3, fit));
      s.tx = -((minX + maxX) / 2) * s.k;
      s.ty = -((minY + maxY) / 2) * s.k;
    };
    s.sim = forceSimulation(s.nodes)
      .force("link", forceLink<SimNode, SimLink>(s.links).id((d) => d.id).distance(compact ? 38 : 62).strength(0.55))
      .force("charge", forceManyBody().strength(compact ? -90 : -130))
      .force("x", forceX(0).strength(0.06))
      .force("y", forceY(0).strength(0.06))
      .force("collide", forceCollide<SimNode>((d) => radiusOf(d, compact) + 3))
      .alphaDecay(0.035)
      .on("tick", () => s.draw());
    // Settle most of the layout up front so the view opens already framed.
    s.sim.stop();
    s.sim.tick(150);
    s.fit();
    s.draw();
    s.sim.alpha(0.1).restart();
    return () => void s.sim?.stop();
  }, [nodes, edges, compact]);

  useEffect(() => {
    const el = canvas.current!;
    const s = state.current;
    const ctx = el.getContext("2d")!;
    const world = (x: number, y: number) => ({ x: (x - s.width / 2 - s.tx) / s.k, y: (y - s.height / 2 - s.ty) / s.k });
    const css = (name: string) => getComputedStyle(el).getPropertyValue(name).trim() || "#888";

    const neighbours = () => {
      const set = new Set<string>();
      if (!s.hover) return set;
      set.add(s.hover);
      s.links.forEach((l) => {
        const a = (l.source as SimNode).id;
        const b = (l.target as SimNode).id;
        if (a === s.hover) set.add(b);
        if (b === s.hover) set.add(a);
      });
      return set;
    };

    s.draw = () => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.width, s.height);
      ctx.translate(s.width / 2 + s.tx, s.height / 2 + s.ty);
      ctx.scale(s.k, s.k);
      const near = neighbours();
      const dim = s.hover !== null;
      const { focus: focusId, compact: small } = callbacks.current;
      const ink = css("--ink");
      const line = css("--muted");

      for (const l of s.links) {
        const a = l.source as SimNode;
        const b = l.target as SimNode;
        const lit = !dim || (near.has(a.id) && near.has(b.id));
        ctx.globalAlpha = lit ? 0.55 : 0.08;
        ctx.strokeStyle = line;
        ctx.setLineDash(l.kind === "appears" ? [3, 3] : []);
        ctx.lineWidth = 1 / s.k + 0.4;
        ctx.beginPath();
        ctx.moveTo(a.x ?? 0, a.y ?? 0);
        ctx.lineTo(b.x ?? 0, b.y ?? 0);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.font = `${12 / Math.max(s.k, 0.8)}px sans-serif`;
      ctx.textAlign = "center";
      for (const n of s.nodes) {
        const lit = !dim || near.has(n.id);
        const r = radiusOf(n, small);
        ctx.globalAlpha = lit ? 1 : 0.18;
        ctx.fillStyle = SECTION_COLOR[n.section];
        ctx.beginPath();
        ctx.arc(n.x ?? 0, n.y ?? 0, r, 0, Math.PI * 2);
        ctx.fill();
        if (n.id === focusId || n.id === s.hover) {
          ctx.lineWidth = 2 / s.k;
          ctx.strokeStyle = ink;
          ctx.stroke();
        }
        const showLabel = n.id === s.hover || n.id === focusId || (lit && dim) || (!small && (s.k > 1.15 || n.degree >= 4));
        if (showLabel) {
          ctx.globalAlpha = lit ? 0.95 : 0.2;
          ctx.fillStyle = ink;
          ctx.fillText(n.label, n.x ?? 0, (n.y ?? 0) + r + 12 / Math.max(s.k, 0.8));
        }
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
      s.fit();
      s.draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const pick = (x: number, y: number) => {
      const p = world(x, y);
      let best: SimNode | null = null;
      let bestDistance = Infinity;
      for (const n of s.nodes) {
        const d = Math.hypot((n.x ?? 0) - p.x, (n.y ?? 0) - p.y);
        if (d <= radiusOf(n, callbacks.current.compact) + 4 / s.k && d < bestDistance) {
          best = n;
          bestDistance = d;
        }
      }
      return best;
    };

    let drag: { node: SimNode | null; startX: number; startY: number; lastX: number; lastY: number; moved: boolean } | null = null;
    const local = (e: PointerEvent | WheelEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };

    const onDown = (e: PointerEvent) => {
      const p = local(e);
      el.setPointerCapture(e.pointerId);
      s.touched = true;
      drag = { node: pick(p.x, p.y), startX: p.x, startY: p.y, lastX: p.x, lastY: p.y, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (!drag) {
        const hit = pick(p.x, p.y);
        const id = hit?.id ?? null;
        if (id !== s.hover) {
          s.hover = id;
          el.style.cursor = id ? "pointer" : "grab";
          s.draw();
        }
        return;
      }
      if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 4) drag.moved = true;
      if (drag.node && drag.moved) {
        const w = world(p.x, p.y);
        drag.node.fx = w.x;
        drag.node.fy = w.y;
        s.sim?.alphaTarget(0.25).restart();
      } else if (!drag.node) {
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
        if (!drag.moved) callbacks.current.onOpen(drag.node.id);
      }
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
      s.k = Math.min(4, Math.max(0.25, s.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      s.tx = p.x - s.width / 2 - before.x * s.k;
      s.ty = p.y - s.height / 2 - before.y * s.k;
      s.draw();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  return <canvas ref={canvas} className="graph-canvas" role="img" aria-label="Graph of how notes, characters and places connect" />;
}
