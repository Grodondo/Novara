import { t } from "../i18n";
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
  /** Roofs of buildings. */
  roof: string;
  /** How strong the paper grain and stains are (0 to 1). */
  grain: number;
}

export const MAP_THEMES: Record<MapThemeId, MapTheme> = {
  parchment: { id: "parchment", label: t("Parchment"), water: "#b9b49a", shallow: "#d3cdb0", land: "#f0e4bf", outline: "#6b4b23", ink: "#4a3418", river: "#8aa5a3", road: "#7a5a33", leaf: "#c9c690", roof: "#b0654a", grain: 1 },
  atlas: { id: "atlas", label: t("Atlas"), water: "#6fa3c7", shallow: "#9cc9de", land: "#d5dfa8", outline: "#4d6a3a", ink: "#34482a", river: "#4f8db9", road: "#8a6a3a", leaf: "#9fba7a", roof: "#b8664b", grain: 0.45 },
  ink: { id: "ink", label: t("Ink"), water: "#f4f0e6", shallow: "#e6e0d1", land: "#ffffff", outline: "#222222", ink: "#222222", river: "#7d7d7d", road: "#444444", leaf: "#e9e9e9", roof: "#c9c9c9", grain: 0.35 },
  night: { id: "night", label: t("Night"), water: "#1d2938", shallow: "#2a3c52", land: "#4a5560", outline: "#a9bdd1", ink: "#d3e2f0", river: "#4f7ea8", road: "#c9b27a", leaf: "#5d7467", roof: "#8a6a6a", grain: 0.5 },
};

export type LandMode = "raise" | "lower" | "smooth";

/** A brush stroke, or a filled shape when `fill` is set (then `pts` is its outline and `r` is unused). */
export interface LandStroke {
  /** Brush radius in map pixels. */
  r: number;
  /** Raise adds land (the default), lower removes it, smooth rounds off spikes and fills in cracks. */
  mode?: LandMode;
  /** How ragged the new edge is: 0 is a clean curve, 1 is a natural coast, up to 2 for fjords and islets. */
  rough?: number;
  fill?: boolean;
  /** Softens the edge into a gradient (0 to 1), so overlapping colours blend into each other. */
  feather?: number;
  /** x0, y0, x1, y1, … in map pixels. */
  pts: number[];
}

export interface RegionStroke extends LandStroke {
  color: string;
}

export const DEFAULT_ROUGH = 1;

export type PathKind = "river" | "road" | "trail" | "border" | "sea";
export const PATH_KINDS: { id: PathKind; label: string; width: number }[] = [
  { id: "river", label: t("River"), width: 7 },
  { id: "road", label: t("Road"), width: 3 },
  { id: "trail", label: t("Trail"), width: 3 },
  { id: "border", label: t("Border"), width: 3 },
  { id: "sea", label: t("Sea route"), width: 3 },
];

export interface MapPath {
  id: string;
  kind: PathKind;
  width: number;
  pts: number[];
}

export type SymbolKind =
  | "mountain"
  | "mountains"
  | "hill"
  | "volcano"
  | "tree"
  | "pine"
  | "palm"
  | "swamp"
  | "dune"
  | "village"
  | "town"
  | "city"
  | "castle"
  | "fort"
  | "tower"
  | "ruins"
  | "temple"
  | "port"
  | "lighthouse"
  | "mine"
  | "cave"
  | "camp"
  | "bridge"
  | "stones"
  | "windmill"
  | "ship"
  | "compass"
  | "hamlet"
  | "farm"
  | "fishing"
  | "inn"
  | "walledtown"
  | "monastery"
  | "keep"
  | "fortress"
  | "stockade"
  | "watchtower"
  | "gatehouse"
  | "palace"
  | "dungeon"
  | "grotto"
  | "graveyard"
  | "battlefield";

export type SymbolGroup = "nature" | "places" | "sites" | "sea";
export const SYMBOL_GROUPS: { id: SymbolGroup; label: string }[] = [
  { id: "nature", label: t("Nature") },
  { id: "places", label: t("Places") },
  { id: "sites", label: t("Sites") },
  { id: "sea", label: t("Sea") },
];

export const SYMBOLS: { id: SymbolKind; label: string; group: SymbolGroup; scatter: boolean; size: number }[] = [
  { id: "mountain", label: t("Mountain"), group: "nature", scatter: true, size: 62 },
  { id: "mountains", label: t("Mountain range"), group: "nature", scatter: false, size: 100 },
  { id: "hill", label: t("Hill"), group: "nature", scatter: true, size: 48 },
  { id: "volcano", label: t("Volcano"), group: "nature", scatter: false, size: 78 },
  { id: "tree", label: t("Tree"), group: "nature", scatter: true, size: 36 },
  { id: "pine", label: t("Pine"), group: "nature", scatter: true, size: 42 },
  { id: "palm", label: t("Palm"), group: "nature", scatter: true, size: 42 },
  { id: "swamp", label: t("Swamp"), group: "nature", scatter: true, size: 42 },
  { id: "dune", label: t("Dunes"), group: "nature", scatter: true, size: 52 },
  { id: "village", label: t("Village"), group: "places", scatter: false, size: 50 },
  { id: "town", label: t("Town"), group: "places", scatter: false, size: 62 },
  { id: "city", label: t("City"), group: "places", scatter: false, size: 80 },
  { id: "castle", label: t("Castle"), group: "places", scatter: false, size: 72 },
  { id: "fort", label: t("Fort"), group: "places", scatter: false, size: 60 },
  { id: "tower", label: t("Tower"), group: "places", scatter: false, size: 56 },
  { id: "temple", label: t("Temple"), group: "places", scatter: false, size: 58 },
  { id: "ruins", label: t("Ruins"), group: "places", scatter: false, size: 52 },
  { id: "port", label: t("Port"), group: "sites", scatter: false, size: 66 },
  { id: "lighthouse", label: t("Lighthouse"), group: "sites", scatter: false, size: 60 },
  { id: "mine", label: t("Mine"), group: "sites", scatter: false, size: 52 },
  { id: "cave", label: t("Cave"), group: "sites", scatter: false, size: 48 },
  { id: "camp", label: t("Camp"), group: "sites", scatter: false, size: 46 },
  { id: "bridge", label: t("Bridge"), group: "sites", scatter: false, size: 56 },
  { id: "stones", label: t("Standing stones"), group: "sites", scatter: false, size: 50 },
  { id: "windmill", label: t("Windmill"), group: "sites", scatter: false, size: 54 },
  { id: "ship", label: t("Ship"), group: "sea", scatter: false, size: 66 },
  { id: "compass", label: t("Compass rose"), group: "sea", scatter: false, size: 170 },
  { id: "hamlet", label: t("Hamlet"), group: "places", scatter: false, size: 46 },
  { id: "farm", label: t("Farm"), group: "places", scatter: false, size: 56 },
  { id: "inn", label: t("Inn"), group: "places", scatter: false, size: 52 },
  { id: "walledtown", label: t("Walled town"), group: "places", scatter: false, size: 70 },
  { id: "monastery", label: t("Monastery"), group: "places", scatter: false, size: 66 },
  { id: "keep", label: t("Keep"), group: "places", scatter: false, size: 64 },
  { id: "fortress", label: t("Fortress"), group: "places", scatter: false, size: 76 },
  { id: "stockade", label: t("Wooden fort"), group: "places", scatter: false, size: 62 },
  { id: "watchtower", label: t("Watchtower"), group: "places", scatter: false, size: 58 },
  { id: "gatehouse", label: t("Gatehouse"), group: "places", scatter: false, size: 64 },
  { id: "palace", label: t("Palace"), group: "places", scatter: false, size: 74 },
  { id: "fishing", label: t("Fishing village"), group: "sites", scatter: false, size: 60 },
  { id: "dungeon", label: t("Dungeon"), group: "sites", scatter: false, size: 54 },
  { id: "grotto", label: t("Grotto"), group: "sites", scatter: false, size: 54 },
  { id: "graveyard", label: t("Graveyard"), group: "sites", scatter: false, size: 54 },
  { id: "battlefield", label: t("Battlefield"), group: "sites", scatter: false, size: 54 },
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
  { id: "place", label: t("Place"), size: 30 },
  { id: "region", label: t("Region"), size: 44 },
  { id: "water", label: t("Water"), size: 34 },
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
  /** Bends the text along an arc: -1 to 1, 0 is straight. */
  curve: number;
}

/** The look of the water, coast and page, adjustable at any time. */
export interface MapStyle {
  /** Width of the pale shallows around land (0 to 2). */
  shallows: number;
  /** Weight of the coastline ink (0 to 2). */
  outline: number;
  /** Wave lines running along the coast. */
  ripples: boolean;
  /** Paper grain and stains (0 to 1.5). */
  grain: number;
  /** Darkening towards the edges of the page (0 to 1.5). */
  vignette: number;
  /** Region colour only shows on land. */
  regionsOnLand: boolean;
  grid: "none" | "square" | "hex";
  /** Size of a grid cell in map pixels. */
  gridSize: number;
  frame: boolean;
}

export const DEFAULT_STYLE: MapStyle = { shallows: 1, outline: 1, ripples: true, grain: 1, vignette: 1, regionsOnLand: true, grid: "none", gridSize: 120, frame: false };

export interface Drawing {
  version: 1;
  width: number;
  height: number;
  theme: MapThemeId;
  /** Makes the paper stains and the coastline noise of one map differ from another's. */
  seed: number;
  style: MapStyle;
  land: LandStroke[];
  regions: RegionStroke[];
  /** Altitude: raised ground is shaded like relief, lowered ground is flattened again. */
  heights: LandStroke[];
  paths: MapPath[];
  symbols: MapSymbol[];
  labels: MapLabel[];
}

/** Ready-made colours for the climate brush. */
export const CLIMATES: { id: string; label: string; color: string }[] = [
  { id: "desert", label: t("Desert"), color: "#e3c07a" },
  { id: "arid", label: t("Arid"), color: "#d09a52" },
  { id: "savanna", label: t("Savanna"), color: "#b9b25a" },
  { id: "green", label: t("Green"), color: "#6fae4f" },
  { id: "forest", label: t("Forest"), color: "#3f8a4a" },
  { id: "jungle", label: t("Jungle"), color: "#2a7a55" },
  { id: "tundra", label: t("Tundra"), color: "#a9bfb0" },
  { id: "cold", label: t("Cold"), color: "#cfe3ee" },
  { id: "snow", label: t("Snow"), color: "#ffffff" },
];

export const MAP_SIZES = {
  small: { w: 1400, h: 900, label: t("Small (1400 × 900)") },
  medium: { w: 2000, h: 1300, label: t("Medium (2000 × 1300)") },
  large: { w: 3000, h: 1950, label: t("Large (3000 × 1950)") },
} as const;
export type MapSizeId = keyof typeof MAP_SIZES;

export const REGION_COLORS = ["#c0392b", "#d68b1f", "#2f9e6b", "#3b82c4", "#8e5cc7", "#a0522d"];

export const emptyDrawing = (size: MapSizeId = "medium", theme: MapThemeId = "parchment"): Drawing => ({
  version: 1,
  width: MAP_SIZES[size].w,
  height: MAP_SIZES[size].h,
  theme,
  seed: Math.floor(Math.random() * 1e6),
  style: { ...DEFAULT_STYLE },
  land: [],
  regions: [],
  heights: [],
  paths: [],
  symbols: [],
  labels: [],
});

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const points = (v: unknown): number[] => {
  if (!Array.isArray(v)) return [];
  const clean = v.filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  return clean.slice(0, clean.length - (clean.length % 2));
};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

function parseStroke(s: Record<string, unknown>): LandStroke {
  // Early drawings marked erasing with `erase`, and a global "rugged" switch instead of a roughness per stroke.
  const mode = oneOf<LandMode>(s.mode ?? (s.erase ? "lower" : "raise"), ["raise", "lower", "smooth"], "raise");
  return {
    r: Math.max(1, num(s.r, 20)),
    ...(mode !== "raise" ? { mode } : {}),
    ...(typeof s.rough === "number" ? { rough: clamp(s.rough, 0, 2) } : {}),
    ...(s.fill ? { fill: true } : {}),
    ...(typeof s.feather === "number" && s.feather > 0 ? { feather: clamp(s.feather, 0, 1) } : {}),
    pts: points(s.pts),
  };
}

function parseStyle(raw: unknown): MapStyle {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    shallows: clamp(num(s.shallows, 1), 0, 2),
    outline: clamp(num(s.outline, 1), 0, 2),
    ripples: s.ripples !== false,
    grain: clamp(num(s.grain, 1), 0, 1.5),
    vignette: clamp(num(s.vignette, 1), 0, 1.5),
    regionsOnLand: s.regionsOnLand !== false,
    grid: oneOf(s.grid, ["none", "square", "hex"], "none"),
    gridSize: clamp(num(s.gridSize, 120), 30, 600),
    frame: s.frame === true,
  };
}

/** Reads a saved drawing, repairing anything missing or malformed. Returns undefined for maps that are just an image. */
export function parseDrawing(raw: unknown): Drawing | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const d = raw as Record<string, unknown>;
  const ids = new Set<string>();
  const id = (v: unknown) => {
    let value = str(v) || Math.random().toString(36).slice(2, 10);
    while (ids.has(value)) value += "x";
    ids.add(value);
    return value;
  };
  return {
    version: 1,
    width: clamp(num(d.width, MAP_SIZES.medium.w), 200, 6000),
    height: clamp(num(d.height, MAP_SIZES.medium.h), 200, 6000),
    theme: oneOf(d.theme, Object.keys(MAP_THEMES) as MapThemeId[], "parchment"),
    seed: num(d.seed, 1),
    style: parseStyle(d.style),
    land: list(d.land).map(parseStroke),
    regions: list(d.regions).map((s) => ({ ...parseStroke(s), color: str(s.color, REGION_COLORS[0]) })),
    heights: list(d.heights).map(parseStroke),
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
      curve: clamp(num(l.curve, 0), -1, 1),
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

/** The box every symbol is drawn inside, in units of its size, measured from its base point. */
export const SYMBOL_BOX = { left: -0.62, right: 0.62, top: -1.15, bottom: 0.14 };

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
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh + Math.abs(l.curve) * hw * 0.5) return { type: "label", id: l.id };
  }
  const symbols = [...d.symbols].sort((a, b) => b.y - a.y);
  for (const s of symbols) {
    if (x >= s.x + SYMBOL_BOX.left * s.size && x <= s.x + SYMBOL_BOX.right * s.size && y >= s.y + SYMBOL_BOX.top * s.size && y <= s.y + SYMBOL_BOX.bottom * s.size) return { type: "symbol", id: s.id };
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

/** A small stable number from an id, to give each placed symbol its own look. */
export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
