/** The drawn map: pure data and geometry for the built-in map maker (no canvas code in here). */

export type MapThemeId = "parchment" | "atlas" | "ink" | "night";

export interface MapTheme {
  id: MapThemeId;
  label: string;
  water: string;
  shallow: string;
  land: string;
  outline: string;
  ink: string;
  river: string;
  road: string;
  /** Fill of tree and forest symbols. */
  leaf: string;
  /** How strong the paper grain and stains are (0 to 1). */
  grain: number;
}

export const MAP_THEMES: Record<MapThemeId, MapTheme> = {
  parchment: { id: "parchment", label: "Parchment", water: "#b9b49a", shallow: "#d3cdb0", land: "#f0e4bf", outline: "#6b4b23", ink: "#4a3418", river: "#8aa5a3", road: "#7a5a33", leaf: "#c9c690", grain: 1 },
  atlas: { id: "atlas", label: "Atlas", water: "#6fa3c7", shallow: "#9cc9de", land: "#d5dfa8", outline: "#4d6a3a", ink: "#34482a", river: "#4f8db9", road: "#8a6a3a", leaf: "#9fba7a", grain: 0.45 },
  ink: { id: "ink", label: "Ink", water: "#f4f0e6", shallow: "#e6e0d1", land: "#ffffff", outline: "#222222", ink: "#222222", river: "#7d7d7d", road: "#444444", leaf: "#e9e9e9", grain: 0.35 },
  night: { id: "night", label: "Night", water: "#1d2938", shallow: "#2a3c52", land: "#4a5560", outline: "#a9bdd1", ink: "#d3e2f0", river: "#4f7ea8", road: "#c9b27a", leaf: "#5d7467", grain: 0.5 },
};

export interface LandStroke {
  /** Brush radius in map pixels. */
  r: number;
  erase?: boolean;
  /** x0, y0, x1, y1, … in map pixels. */
  pts: number[];
}

export interface RegionStroke extends LandStroke {
  color: string;
}

export type PathKind = "river" | "road" | "trail" | "border";
export const PATH_KINDS: { id: PathKind; label: string; width: number }[] = [
  { id: "river", label: "River", width: 7 },
  { id: "road", label: "Road", width: 3 },
  { id: "trail", label: "Trail", width: 3 },
  { id: "border", label: "Border", width: 3 },
];

export interface MapPath {
  id: string;
  kind: PathKind;
  width: number;
  pts: number[];
}

export type SymbolKind = "mountain" | "hill" | "tree" | "pine" | "village" | "city" | "castle" | "cave";
export const SYMBOLS: { id: SymbolKind; label: string; scatter: boolean; size: number }[] = [
  { id: "mountain", label: "Mountain", scatter: true, size: 46 },
  { id: "hill", label: "Hill", scatter: true, size: 38 },
  { id: "tree", label: "Tree", scatter: true, size: 26 },
  { id: "pine", label: "Pine", scatter: true, size: 30 },
  { id: "village", label: "Village", scatter: false, size: 34 },
  { id: "city", label: "City", scatter: false, size: 46 },
  { id: "castle", label: "Castle", scatter: false, size: 48 },
  { id: "cave", label: "Cave", scatter: false, size: 34 },
];

export interface MapSymbol {
  id: string;
  kind: SymbolKind;
  /** The base of the symbol. */
  x: number;
  y: number;
  size: number;
}

export type LabelStyle = "place" | "region" | "water";
export const LABEL_STYLES: { id: LabelStyle; label: string; size: number }[] = [
  { id: "place", label: "Place", size: 30 },
  { id: "region", label: "Region", size: 44 },
  { id: "water", label: "Water", size: 34 },
];

export interface MapLabel {
  id: string;
  text: string;
  /** The middle of the text. */
  x: number;
  y: number;
  size: number;
  style: LabelStyle;
  /** Degrees. */
  rotation: number;
}

export interface Drawing {
  version: 1;
  width: number;
  height: number;
  theme: MapThemeId;
  /** Makes the paper stains of one map differ from another's. */
  seed: number;
  /** Coastlines are roughened with noise, like real ones. */
  rugged: boolean;
  land: LandStroke[];
  regions: RegionStroke[];
  paths: MapPath[];
  symbols: MapSymbol[];
  labels: MapLabel[];
}

export const MAP_SIZES = {
  small: { w: 1400, h: 900, label: "Small (1400 × 900)" },
  medium: { w: 2000, h: 1300, label: "Medium (2000 × 1300)" },
  large: { w: 3000, h: 1950, label: "Large (3000 × 1950)" },
} as const;
export type MapSizeId = keyof typeof MAP_SIZES;

export const REGION_COLORS = ["#c0392b", "#d68b1f", "#2f9e6b", "#3b82c4", "#8e5cc7", "#a0522d"];

export const emptyDrawing = (size: MapSizeId = "medium", theme: MapThemeId = "parchment"): Drawing => ({
  version: 1,
  width: MAP_SIZES[size].w,
  height: MAP_SIZES[size].h,
  theme,
  seed: Math.floor(Math.random() * 1e6),
  rugged: true,
  land: [],
  regions: [],
  paths: [],
  symbols: [],
  labels: [],
});

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const points = (v: unknown): number[] => {
  if (!Array.isArray(v)) return [];
  const clean = v.filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  return clean.slice(0, clean.length - (clean.length % 2));
};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

/** Reads a saved drawing, repairing anything missing or malformed. Returns undefined for maps that are just an image. */
export function parseDrawing(raw: unknown): Drawing | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const d = raw as Record<string, unknown>;
  const stroke = (s: Record<string, unknown>): LandStroke => ({ r: Math.max(1, num(s.r, 20)), ...(s.erase ? { erase: true } : {}), pts: points(s.pts) });
  const ids = new Set<string>();
  const id = (v: unknown) => {
    let value = str(v) || Math.random().toString(36).slice(2, 10);
    while (ids.has(value)) value += "x";
    ids.add(value);
    return value;
  };
  return {
    version: 1,
    width: Math.min(6000, Math.max(200, num(d.width, MAP_SIZES.medium.w))),
    height: Math.min(6000, Math.max(200, num(d.height, MAP_SIZES.medium.h))),
    theme: oneOf(d.theme, Object.keys(MAP_THEMES) as MapThemeId[], "parchment"),
    seed: num(d.seed, 1),
    rugged: d.rugged !== false,
    land: list(d.land).map(stroke),
    regions: list(d.regions).map((s) => ({ ...stroke(s), color: str(s.color, REGION_COLORS[0]) })),
    paths: list(d.paths).map((p) => ({ id: id(p.id), kind: oneOf(p.kind, PATH_KINDS.map((k) => k.id), "road"), width: Math.max(1, num(p.width, 3)), pts: points(p.pts) })),
    symbols: list(d.symbols).map((s) => ({ id: id(s.id), kind: oneOf(s.kind, SYMBOLS.map((k) => k.id), "tree"), x: num(s.x, 0), y: num(s.y, 0), size: Math.max(6, num(s.size, 36)) })),
    labels: list(d.labels).map((l) => ({
      id: id(l.id),
      text: str(l.text),
      x: num(l.x, 0),
      y: num(l.y, 0),
      size: Math.max(8, num(l.size, 30)),
      style: oneOf(l.style, LABEL_STYLES.map((s) => s.id), "place"),
      rotation: num(l.rotation, 0),
    })),
  };
}

/** Drops points closer together than `gap` (always keeping the last), so a long drag doesn't save thousands of numbers. */
export function thin(pts: number[], gap: number): number[] {
  if (pts.length <= 4) return pts;
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length - 2; i += 2) {
    if (Math.hypot(pts[i] - out[out.length - 2], pts[i + 1] - out[out.length - 1]) >= gap) out.push(pts[i], pts[i + 1]);
  }
  out.push(pts[pts.length - 2], pts[pts.length - 1]);
  return out;
}

export function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distanceToLine(px: number, py: number, pts: number[]): number {
  if (pts.length < 4) return pts.length === 2 ? Math.hypot(px - pts[0], py - pts[1]) : Infinity;
  let best = Infinity;
  for (let i = 0; i + 3 < pts.length; i += 2) best = Math.min(best, distanceToSegment(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]));
  return best;
}

/** A rough box around a label's text; the real glyphs are measured when drawing, this only has to feel right when clicking. */
export function labelHalfSize(label: MapLabel): { hw: number; hh: number } {
  const spacing = label.style === "region" ? 1.3 : label.style === "water" ? 1.12 : 1;
  return { hw: Math.max(0.5, label.text.length) * label.size * 0.3 * spacing + 4, hh: label.size * 0.6 };
}

export type Pick = { type: "symbol" | "label" | "path"; id: string };

/** What is under a point, preferring things drawn on top (labels, then symbols, then paths). */
export function pickAt(d: Drawing, x: number, y: number, tolerance = 8): Pick | null {
  for (let i = d.labels.length - 1; i >= 0; i--) {
    const l = d.labels[i];
    const a = (-l.rotation * Math.PI) / 180;
    const dx = x - l.x;
    const dy = y - l.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    const { hw, hh } = labelHalfSize(l);
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return { type: "label", id: l.id };
  }
  const symbols = [...d.symbols].sort((a, b) => b.y - a.y);
  for (const s of symbols) {
    if (Math.abs(x - s.x) <= s.size * 0.5 && y >= s.y - s.size * 0.95 && y <= s.y + s.size * 0.1) return { type: "symbol", id: s.id };
  }
  let best: { id: string; d: number } | null = null;
  for (const p of d.paths) {
    const dist = distanceToLine(x, y, p.pts);
    if (dist <= Math.max(tolerance, p.width / 2 + 3) && (!best || dist < best.d)) best = { id: p.id, d: dist };
  }
  return best ? { type: "path", id: best.id } : null;
}

/** The drawing with one item moved. */
export function moveItem(d: Drawing, pick: Pick, dx: number, dy: number): Drawing {
  if (pick.type === "symbol") return { ...d, symbols: d.symbols.map((s) => (s.id === pick.id ? { ...s, x: s.x + dx, y: s.y + dy } : s)) };
  if (pick.type === "label") return { ...d, labels: d.labels.map((l) => (l.id === pick.id ? { ...l, x: l.x + dx, y: l.y + dy } : l)) };
  return { ...d, paths: d.paths.map((p) => (p.id === pick.id ? { ...p, pts: p.pts.map((v, i) => v + (i % 2 === 0 ? dx : dy)) } : p)) };
}

export function removeItem(d: Drawing, pick: Pick): Drawing {
  if (pick.type === "symbol") return { ...d, symbols: d.symbols.filter((s) => s.id !== pick.id) };
  if (pick.type === "label") return { ...d, labels: d.labels.filter((l) => l.id !== pick.id) };
  return { ...d, paths: d.paths.filter((p) => p.id !== pick.id) };
}

export const newItemId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
