/** Draws a map made in the built-in map maker onto a canvas. Browser-only; the data and geometry live in mapDraw.ts. */
import { labelHalfSize, MAP_THEMES, type Drawing, type LandStroke, type MapLabel, type MapPath, type MapTheme, type Pick, type RegionStroke, type SymbolKind } from "./mapDraw";

const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const part = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${part(ar, br)}${part(ag, bg)}${part(ab, bb)}`;
}
const alpha = (c: string, a: number) => {
  const [r, g, b] = channels(c);
  return `rgba(${r},${g},${b},${a})`;
};

/** A small repeatable random sequence, so a map's paper stains don't change every time it is drawn. */
function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

let grainTile: HTMLCanvasElement | null = null;
/** Fine paper speckle, made once. */
function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(256, 256);
  const random = seeded(7);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = random() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(random() * 38);
  }
  ctx.putImageData(img, 0, 0);
  return (grainTile = c);
}

/** Smooths a drawn line by cutting its corners. */
function smooth(pts: number[], rounds = 2): number[] {
  let p = pts;
  for (let k = 0; k < rounds && p.length >= 6; k++) {
    const q = [p[0], p[1]];
    for (let i = 0; i + 3 < p.length; i += 2) {
      q.push(p[i] * 0.75 + p[i + 2] * 0.25, p[i + 1] * 0.75 + p[i + 3] * 0.25, p[i] * 0.25 + p[i + 2] * 0.75, p[i + 1] * 0.25 + p[i + 3] * 0.75);
    }
    q.push(p[p.length - 2], p[p.length - 1]);
    p = q;
  }
  return p;
}

/** Smooth random values from a position, so a rugged coast is the same every time the map is redrawn. */
function valueNoise(x: number, y: number, salt: number): number {
  const hash = (ix: number, iy: number) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(salt, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi));
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi));
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return top * (1 - v) + bottom * v;
}

/**
 * Paints a brush stroke (from point `from` on, so a stroke in progress only adds its new part).
 * A rugged stroke is a row of overlapping dabs whose size wanders, which gives coasts their lumps and bays.
 */
function paintStroke(ctx: CanvasRenderingContext2D, s: LandStroke, color: string, from = 0, rugged = false, salt = 1) {
  const pts = s.pts;
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = s.r * 2;
  ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
  ctx.strokeStyle = ctx.fillStyle = s.erase ? "#000" : color;
  if (rugged) {
    const coarse = Math.max(14, s.r * 1.3);
    const fine = Math.max(6, s.r * 0.42);
    const finer = Math.max(4, s.r * 0.17);
    const dab = (x: number, y: number) => {
      const n = 0.5 * valueNoise(x / coarse, y / coarse, salt) + 0.32 * valueNoise(x / fine, y / fine, salt + 7) + 0.18 * valueNoise(x / finer, y / finer, salt + 13);
      ctx.beginPath();
      ctx.arc(x, y, s.r * (0.5 + 0.95 * n), 0, Math.PI * 2);
      ctx.fill();
    };
    const step = Math.max(2, s.r * 0.16);
    if (from === 0) dab(pts[0], pts[1]);
    for (let i = Math.max(0, from - 1) * 2; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i];
      const dy = pts[i + 3] - pts[i + 1];
      const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
      for (let k = 1; k <= count; k++) dab(pts[i] + (dx * k) / count, pts[i + 1] + (dy * k) / count);
    }
    ctx.restore();
    return;
  }
  if (from === 0) {
    ctx.beginPath();
    ctx.arc(pts[0], pts[1], s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pts.length >= 4) {
    const start = Math.max(0, from - 1) * 2;
    ctx.beginPath();
    ctx.moveTo(pts[start], pts[start + 1]);
    for (let i = start + 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Symbols ----------

/** Draws one symbol with its base at (x, y). Everything is in units of the symbol's size. */
export function drawSymbol(ctx: CanvasRenderingContext2D, kind: SymbolKind, x: number, y: number, size: number, theme: MapTheme) {
  const paper = mix(theme.land, "#ffffff", 0.35);
  const roof = mix(theme.ink, theme.land, 0.45);
  const line = Math.min(2.4, Math.max(1, size * 0.045));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.lineWidth = line / size;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = theme.ink;
  const shade = alpha(theme.ink, 0.24);
  const poly = (pts: number[], fill: string, stroke = true) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) ctx.stroke();
  };
  const house = (cx: number, base: number, w: number, h: number) => {
    poly([cx - w / 2, base, cx - w / 2, base - h, cx + w / 2, base - h, cx + w / 2, base], paper);
    poly([cx - w / 2 - 0.02, base - h, cx, base - h - w * 0.62, cx + w / 2 + 0.02, base - h], roof);
  };

  switch (kind) {
    case "mountain":
      poly([-0.5, 0, -0.12, -0.8, 0.06, -0.54, 0.2, -0.68, 0.52, 0], paper);
      poly([-0.12, -0.8, 0.06, -0.54, 0.2, -0.68, 0.52, 0, 0, 0], shade, false);
      ctx.beginPath();
      ctx.moveTo(-0.12, -0.8);
      ctx.lineTo(-0.02, 0);
      ctx.moveTo(0.1, -0.35);
      ctx.lineTo(0.2, -0.04);
      ctx.moveTo(0.28, -0.3);
      ctx.lineTo(0.36, -0.06);
      ctx.stroke();
      break;
    case "hill":
      ctx.beginPath();
      ctx.moveTo(-0.5, 0);
      ctx.bezierCurveTo(-0.34, -0.62, 0.34, -0.62, 0.5, 0);
      ctx.closePath();
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.06, -0.36);
      ctx.quadraticCurveTo(0.3, -0.3, 0.38, -0.06);
      ctx.stroke();
      break;
    case "tree":
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -0.5, 0.3, 0.32, 0, 0, Math.PI * 2);
      ctx.fillStyle = theme.leaf;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-0.06, -0.55, 0.14, Math.PI * 1.1, Math.PI * 1.7);
      ctx.stroke();
      break;
    case "pine":
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -0.14);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const base = -0.12 - i * 0.24;
        const half = 0.3 - i * 0.07;
        poly([-half, base, 0, base - 0.4, half, base], theme.leaf);
      }
      break;
    case "village":
      house(-0.3, -0.02, 0.26, 0.18);
      house(0.32, 0, 0.26, 0.18);
      house(0, 0.04, 0.3, 0.22);
      break;
    case "city":
      poly([-0.5, 0, -0.5, -0.12, 0.5, -0.12, 0.5, 0], paper);
      poly([-0.4, -0.12, -0.4, -0.52, -0.16, -0.52, -0.16, -0.12], paper);
      poly([-0.43, -0.52, -0.28, -0.8, -0.13, -0.52], roof);
      poly([-0.12, -0.12, -0.12, -0.74, 0.16, -0.74, 0.16, -0.12], paper);
      poly([-0.15, -0.74, 0.02, -1, 0.19, -0.74], roof);
      poly([0.2, -0.12, 0.2, -0.46, 0.42, -0.46, 0.42, -0.12], paper);
      poly([0.17, -0.46, 0.31, -0.7, 0.45, -0.46], roof);
      break;
    case "castle":
      poly([-0.32, 0, -0.32, -0.42, -0.2, -0.42, -0.2, -0.48, -0.08, -0.48, -0.08, -0.42, 0.08, -0.42, 0.08, -0.48, 0.2, -0.48, 0.2, -0.42, 0.32, -0.42, 0.32, 0], paper);
      for (const tx of [-0.42, 0.42]) {
        poly([tx - 0.12, 0, tx - 0.12, -0.66, tx + 0.12, -0.66, tx + 0.12, 0], paper);
        poly([tx - 0.15, -0.66, tx, -0.96, tx + 0.15, -0.66], roof);
      }
      ctx.beginPath();
      ctx.moveTo(-0.07, 0);
      ctx.lineTo(-0.07, -0.16);
      ctx.arc(0, -0.16, 0.07, Math.PI, 0);
      ctx.lineTo(0.07, 0);
      ctx.fillStyle = theme.ink;
      ctx.fill();
      break;
    case "cave":
      ctx.beginPath();
      ctx.moveTo(-0.5, 0);
      ctx.bezierCurveTo(-0.4, -0.7, 0.4, -0.7, 0.5, 0);
      ctx.closePath();
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.16, 0);
      ctx.quadraticCurveTo(-0.16, -0.32, 0, -0.32);
      ctx.quadraticCurveTo(0.16, -0.32, 0.16, 0);
      ctx.closePath();
      ctx.fillStyle = alpha(theme.ink, 0.85);
      ctx.fill();
      break;
  }
  ctx.restore();
}

function drawPath(ctx: CanvasRenderingContext2D, p: MapPath, theme: MapTheme, highlight: boolean) {
  const pts = smooth(p.pts);
  if (pts.length < 4) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  };
  if (highlight) {
    trace();
    ctx.lineWidth = p.width + 12;
    ctx.strokeStyle = "rgba(60,130,230,0.35)";
    ctx.stroke();
  }
  if (p.kind === "river") {
    // A river widens towards its mouth, so draw it a piece at a time.
    const n = pts.length / 2;
    for (const [extra, color] of [[2.4, mix(theme.river, theme.ink, 0.45)], [0, theme.river]] as const) {
      for (let i = 1; i < n; i++) {
        const t = i / (n - 1);
        ctx.beginPath();
        ctx.moveTo(pts[(i - 1) * 2], pts[(i - 1) * 2 + 1]);
        ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
        ctx.lineWidth = p.width * (0.35 + 0.65 * t) + extra;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
  } else {
    trace();
    ctx.lineWidth = p.width;
    if (p.kind === "road") {
      ctx.strokeStyle = theme.road;
      ctx.setLineDash([p.width * 3.6, p.width * 1.8]);
    } else if (p.kind === "trail") {
      ctx.strokeStyle = theme.road;
      ctx.setLineDash([p.width * 0.1, p.width * 2.6]);
    } else {
      ctx.strokeStyle = alpha(theme.ink, 0.85);
      ctx.setLineDash([p.width * 5, p.width * 1.6, p.width * 0.5, p.width * 1.6]);
      ctx.lineCap = "butt";
    }
    ctx.stroke();
  }
  ctx.restore();
}

const FONT = '"Literata", Georgia, "Times New Roman", serif';

function labelFont(l: MapLabel) {
  return `${l.style === "water" ? "italic 500" : l.style === "region" ? "600" : "700"} ${l.size}px ${FONT}`;
}

function drawLabel(ctx: CanvasRenderingContext2D, l: MapLabel, theme: MapTheme) {
  if (!l.text.trim()) return;
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate((l.rotation * Math.PI) / 180);
  ctx.font = labelFont(l);
  const spacing = l.style === "region" ? 0.28 : l.style === "water" ? 0.1 : 0.02;
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing * l.size}px`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const text = l.style === "region" ? l.text.toUpperCase() : l.text;
  ctx.lineWidth = l.size * 0.3;
  ctx.strokeStyle = alpha(l.style === "water" ? theme.water : theme.land, 0.8);
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = l.style === "water" ? mix(theme.ink, theme.water, 0.3) : theme.ink;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export interface DrawOptions {
  /** Layers switched off while working: "regions", "paths", "symbols", "labels". */
  hidden?: ReadonlySet<string>;
  selection?: Pick | null;
  /** While painting: skip the slow soft edges so the brush keeps up. */
  draft?: boolean;
  /** A land or region stroke being drawn right now; it is added to the layer bit by bit. */
  live?: { kind: "land" | "region"; stroke: LandStroke | RegionStroke } | null;
}

/** Owns the canvas of one map and keeps its layers cached, so only what changed is repainted. */
export class MapPainter {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private scale = 1;
  private mask = makeCanvas(1, 1);
  private bg = makeCanvas(1, 1);
  private terrain = makeCanvas(1, 1);
  private regions = makeCanvas(1, 1);
  private soft = makeCanvas(1, 1);
  private scratchA = makeCanvas(1, 1);
  private scratchB = makeCanvas(1, 1);
  private ruggedKey = "";
  private landRef: LandStroke[] | null = null;
  private regionRef: RegionStroke[] | null = null;
  private bgKey = "";
  private terrainDirty = true;
  private terrainFull = false;
  private softDirty = true;
  private softFull = false;
  private liveStroke: LandStroke | null = null;
  private liveDone = 0;

  constructor(canvas = document.createElement("canvas")) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  private resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.scale = Math.max(0.6, w / 2000);
    for (const c of [this.canvas, this.mask, this.bg, this.terrain, this.regions, this.soft, this.scratchA, this.scratchB]) {
      c.width = w;
      c.height = h;
    }
    this.landRef = this.regionRef = null;
    this.bgKey = "";
    this.terrainDirty = this.softDirty = true;
  }

  private drawBackground(d: Drawing, theme: MapTheme) {
    const key = `${d.theme}|${d.seed}|${this.w}x${this.h}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    this.terrainDirty = true;
    const { w, h, scale: s } = this;
    const ctx = this.bg.getContext("2d")!;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = theme.water;
    ctx.fillRect(0, 0, w, h);
    const random = seeded(d.seed);
    for (let i = 0; i < 28; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = (180 + random() * 420) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.5 ? "#000000" : "#ffffff";
      g.addColorStop(0, alpha(c, 0.07 * theme.grain));
      g.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 0.55 * theme.grain;
    ctx.fillStyle = ctx.createPattern(grain(), "repeat")!;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, `rgba(0,0,0,${0.28 * theme.grain})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }

  private replayLand(land: LandStroke[], rugged: boolean, salt: number) {
    const ctx = this.mask.getContext("2d")!;
    ctx.clearRect(0, 0, this.w, this.h);
    for (const s of land) paintStroke(ctx, s, "#000", 0, rugged, salt);
  }

  private replayRegions(regions: RegionStroke[]) {
    const ctx = this.regions.getContext("2d")!;
    ctx.clearRect(0, 0, this.w, this.h);
    for (const s of regions) paintStroke(ctx, s, s.color);
  }

  /** Turns everything drawn on a layer into a flat-coloured silhouette. */
  private tint(canvas: HTMLCanvasElement, color: string) {
    const ctx = canvas.getContext("2d")!;
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "source-over";
  }

  private buildTerrain(theme: MapTheme, hasLand: boolean, draft: boolean) {
    const { w, h, scale: s } = this;
    const t = this.terrain.getContext("2d")!;
    const a = this.scratchA.getContext("2d")!;
    const b = this.scratchB.getContext("2d")!;
    t.globalAlpha = 1;
    t.clearRect(0, 0, w, h);
    t.drawImage(this.bg, 0, 0);
    this.terrainDirty = false;
    this.terrainFull = !draft;
    if (!hasLand) return;

    const mask = this.mask;

    if (!draft) {
      for (const [blur, times, opacity] of [[36 * s, 1, 0.55], [14 * s, 2, 0.9]] as const) {
        a.clearRect(0, 0, w, h);
        a.filter = `blur(${blur}px)`;
        for (let i = 0; i < times; i++) a.drawImage(mask, 0, 0);
        a.filter = "none";
        this.tint(this.scratchA, theme.shallow);
        t.globalAlpha = opacity;
        t.drawImage(this.scratchA, 0, 0);
      }
      t.globalAlpha = 1;
    }

    a.clearRect(0, 0, w, h);
    const reach = 2.2 * s;
    for (let k = 0; k < 12; k++) a.drawImage(mask, Math.cos((k / 12) * Math.PI * 2) * reach, Math.sin((k / 12) * Math.PI * 2) * reach);
    this.tint(this.scratchA, theme.outline);
    t.drawImage(this.scratchA, 0, 0);

    a.clearRect(0, 0, w, h);
    a.drawImage(mask, 0, 0);
    this.tint(this.scratchA, theme.land);
    a.globalCompositeOperation = "source-atop";
    a.globalAlpha = 0.7 * theme.grain;
    a.fillStyle = a.createPattern(grain(), "repeat")!;
    a.fillRect(0, 0, w, h);
    a.globalAlpha = 1;
    a.globalCompositeOperation = "source-over";
    t.drawImage(this.scratchA, 0, 0);

    if (!draft) {
      a.clearRect(0, 0, w, h);
      a.fillStyle = mix(theme.outline, theme.land, 0.35);
      a.fillRect(0, 0, w, h);
      a.globalCompositeOperation = "destination-out";
      a.drawImage(mask, 0, 0);
      a.globalCompositeOperation = "source-over";
      b.clearRect(0, 0, w, h);
      b.filter = `blur(${10 * s}px)`;
      b.drawImage(this.scratchA, 0, 0);
      b.filter = "none";
      b.globalCompositeOperation = "destination-in";
      b.drawImage(mask, 0, 0);
      b.globalCompositeOperation = "source-over";
      t.globalAlpha = 0.5;
      t.drawImage(this.scratchB, 0, 0);
      t.globalAlpha = 1;
    }
  }

  draw(d: Drawing, o: DrawOptions = {}) {
    this.resize(d.width, d.height);
    const theme = MAP_THEMES[d.theme];
    const hidden = o.hidden ?? new Set<string>();
    const draft = Boolean(o.draft);
    this.drawBackground(d, theme);

    if (this.landRef !== d.land || this.ruggedKey !== `${d.rugged}|${d.seed}`) {
      this.ruggedKey = `${d.rugged}|${d.seed}`;
      this.replayLand(d.land, d.rugged, d.seed);
      this.landRef = d.land;
      this.liveStroke = null;
      this.terrainDirty = true;
    }
    if (this.regionRef !== d.regions) {
      this.replayRegions(d.regions);
      this.regionRef = d.regions;
      this.softDirty = true;
    }
    const live = o.live ?? null;
    if (live) {
      if (this.liveStroke !== live.stroke) {
        this.liveStroke = live.stroke;
        this.liveDone = 0;
      }
      const count = live.stroke.pts.length / 2;
      if (count > this.liveDone) {
        const layer = live.kind === "land" ? this.mask : this.regions;
        paintStroke(layer.getContext("2d")!, live.stroke, "color" in live.stroke ? live.stroke.color : "#000", this.liveDone, live.kind === "land" && d.rugged, d.seed);
        this.liveDone = count;
        if (live.kind === "land") this.terrainDirty = true;
        else this.softDirty = true;
      }
    } else {
      this.liveStroke = null;
    }

    if (this.terrainDirty || (!draft && !this.terrainFull)) this.buildTerrain(theme, d.land.some((s) => !s.erase) || live?.kind === "land", draft);
    if (this.softDirty || (!draft && !this.softFull)) {
      const c = this.soft.getContext("2d")!;
      c.clearRect(0, 0, this.w, this.h);
      if (!draft) c.filter = `blur(${3 * this.scale}px)`;
      c.drawImage(this.regions, 0, 0);
      c.filter = "none";
      this.softDirty = false;
      this.softFull = !draft;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.drawImage(this.terrain, 0, 0);
    if (!hidden.has("regions")) {
      ctx.globalAlpha = 0.36;
      ctx.drawImage(this.soft, 0, 0);
      ctx.globalAlpha = 1;
    }
    const picked = o.selection;
    if (!hidden.has("paths")) for (const p of d.paths) drawPath(ctx, p, theme, picked?.type === "path" && picked.id === p.id);
    if (!hidden.has("symbols")) {
      for (const sym of [...d.symbols].sort((p, q) => p.y - q.y)) drawSymbol(ctx, sym.kind, sym.x, sym.y, sym.size, theme);
    }
    if (!hidden.has("labels")) for (const l of d.labels) drawLabel(ctx, l, theme);

    if (picked && picked.type !== "path") {
      ctx.save();
      ctx.strokeStyle = "#3b82e6";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      if (picked.type === "symbol") {
        const sym = d.symbols.find((x) => x.id === picked.id);
        if (sym) ctx.strokeRect(sym.x - sym.size * 0.55, sym.y - sym.size * 1.02, sym.size * 1.1, sym.size * 1.14);
      } else {
        const l = d.labels.find((x) => x.id === picked.id);
        if (l) {
          const { hw, hh } = labelHalfSize(l);
          ctx.translate(l.x, l.y);
          ctx.rotate((l.rotation * Math.PI) / 180);
          ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
        }
      }
      ctx.restore();
    }
  }
}

/** The finished map as a JPEG, drawn at full quality with no editing marks. */
export async function drawingToImage(d: Drawing): Promise<Uint8Array> {
  const painter = new MapPainter();
  painter.draw(d);
  const blob = await new Promise<Blob | null>((resolve) => painter.canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("The map could not be turned into a picture.");
  return new Uint8Array(await blob.arrayBuffer());
}
