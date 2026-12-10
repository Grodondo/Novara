/** Data shapes and pure helpers for canvases (Obsidian-style) and maps (World Anvil-style). */
import { parseDrawing, type Drawing } from "./mapDraw";

export interface CanvasCard {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** "text" is typed right on the canvas; "page" shows a page, character, place or map of the book; "image" shows a picture. */
  kind: "text" | "page" | "image";
  text?: string;
  /** Name of the page or image (resolved like a [[link]], so renames in folders never break it). */
  target?: string;
  color?: string;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
}

export interface CanvasData {
  version: 1;
  cards: CanvasCard[];
  edges: CanvasEdge[];
  view: { x: number; y: number; k: number };
}

export interface MapPin {
  id: string;
  /** Position as a fraction of the image, so it survives swapping in a sharper copy. */
  x: number;
  y: number;
  title: string;
  text: string;
  /** Page this pin leads to (by name). */
  target?: string;
  color: string;
  /** Pictures shown in the pin's card: file names in the map's folder. Optional. */
  images?: string[];
}

export interface MapData {
  version: 1;
  /** File name of the map image, in the same folder as the map file. For a drawn map this is the picture of the drawing, kept up to date. */
  image: string;
  pins: MapPin[];
  /** Present when the map was drawn in the app rather than imported as an image. */
  drawing?: Drawing;
}

export const PIN_COLORS = ["#3b82c4", "#c0392b", "#2f9e6b", "#d68b1f", "#8e5cc7", "#3d3d3d"];

export const emptyCanvas = (): CanvasData => ({ version: 1, cards: [], edges: [], view: { x: 0, y: 0, k: 1 } });

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export function parseCanvas(text: string | undefined): CanvasData {
  try {
    const raw = JSON.parse(text || "{}") as Partial<CanvasData>;
    const cards = (Array.isArray(raw.cards) ? raw.cards : []).flatMap((c): CanvasCard[] => {
      if (!c || typeof c.id !== "string") return [];
      const kind = c.kind === "page" || c.kind === "image" ? c.kind : "text";
      return [{ id: c.id, x: num(c.x, 0), y: num(c.y, 0), w: Math.max(80, num(c.w, 260)), h: Math.max(48, num(c.h, 160)), kind, text: str(c.text), target: str(c.target), color: str(c.color) }];
    });
    const ids = new Set(cards.map((c) => c.id));
    const edges = (Array.isArray(raw.edges) ? raw.edges : []).filter((e) => e && typeof e.id === "string" && ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
    const view = raw.view ?? { x: 0, y: 0, k: 1 };
    return { version: 1, cards, edges, view: { x: num(view.x, 0), y: num(view.y, 0), k: Math.min(4, Math.max(0.1, num(view.k, 1))) } };
  } catch {
    return emptyCanvas();
  }
}

export function parseMap(text: string | undefined): MapData {
  try {
    const raw = JSON.parse(text || "{}") as Partial<MapData>;
    const pins = (Array.isArray(raw.pins) ? raw.pins : []).flatMap((p): MapPin[] =>
      p && typeof p.id === "string"
        ? [
            {
              id: p.id,
              x: Math.min(1, Math.max(0, num(p.x, 0.5))),
              y: Math.min(1, Math.max(0, num(p.y, 0.5))),
              title: str(p.title) ?? "",
              text: str(p.text) ?? "",
              target: str(p.target),
              color: str(p.color) ?? PIN_COLORS[0],
              ...(Array.isArray(p.images) && p.images.some((i) => typeof i === "string") ? { images: p.images.filter((i): i is string => typeof i === "string") } : {}),
            },
          ]
        : [],
    );
    const drawing = parseDrawing(raw.drawing);
    return { version: 1, image: str(raw.image) ?? "", pins, ...(drawing ? { drawing } : {}) };
  } catch {
    return { version: 1, image: "", pins: [] };
  }
}

/** Names of pages a canvas or map points at, for backlinks. */
export function boardLinks(kind: "canvas" | "map", text: string | undefined): string[] {
  const found = new Set<string>();
  if (kind === "canvas") {
    for (const c of parseCanvas(text).cards) {
      if (c.target) found.add(c.target.trim());
      for (const m of (c.text ?? "").matchAll(/\[\[([^[\]|]+)(?:\|[^[\]]*)?\]\]/g)) found.add(m[1].trim());
    }
  } else {
    for (const p of parseMap(text).pins) if (p.target) found.add(p.target.trim());
  }
  found.delete("");
  return [...found];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A curved connector between the facing sides of two cards, plus where its arrowhead points. */
export function edgePath(a: Rect, b: Rect): { d: string; end: { x: number; y: number }; angle: number } {
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;
  const horizontal = Math.abs(dx) / (a.w / 2 + b.w / 2) > Math.abs(dy) / (a.h / 2 + b.h / 2);
  let p1: { x: number; y: number };
  let p2: { x: number; y: number };
  let n1: { x: number; y: number };
  let n2: { x: number; y: number };
  if (horizontal) {
    const right = dx > 0;
    p1 = { x: right ? a.x + a.w : a.x, y: acy };
    p2 = { x: right ? b.x : b.x + b.w, y: bcy };
    n1 = { x: right ? 1 : -1, y: 0 };
    n2 = { x: right ? -1 : 1, y: 0 };
  } else {
    const down = dy > 0;
    p1 = { x: acx, y: down ? a.y + a.h : a.y };
    p2 = { x: bcx, y: down ? b.y : b.y + b.h };
    n1 = { x: 0, y: down ? 1 : -1 };
    n2 = { x: 0, y: down ? -1 : 1 };
  }
  const reach = Math.max(40, Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2.2);
  const c1 = { x: p1.x + n1.x * reach, y: p1.y + n1.y * reach };
  const c2 = { x: p2.x + n2.x * reach, y: p2.y + n2.y * reach };
  return { d: `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`, end: p2, angle: Math.atan2(p2.y - c2.y, p2.x - c2.x) };
}
