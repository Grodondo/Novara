/** Draws a map made in the built-in map maker onto a canvas. Browser-only; the data and geometry live in mapDraw.ts. */
import { alpha, mix } from "./mapColor";
import { hashId, labelHalfSize, MAP_THEMES, SYMBOL_BOX, type Drawing, type LandStroke, type MapLabel, type MapPath, type MapStyle, type MapTheme, type Pick, type RegionStroke } from "./mapDraw";
import { seededRandom } from "./mapGenerate";
import { drawSymbol } from "./mapSymbols";
import { TerrainShaper } from "./mapTerrain";
import { t } from "../i18n";

export { drawSymbol, mix };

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
  const random = seededRandom(7);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = random() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(random() * 38);
  }
  ctx.putImageData(img, 0, 0);
  return (grainTile = c);
}

/** Smooths a drawn line by cutting its corners. */
function smoothLine(pts: number[], rounds = 2): number[] {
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

/** Makes a river wander: the points are pushed sideways by slow waves, more towards the mouth. */
function meander(pts: number[], width: number, id: string): number[] {
  const n = pts.length / 2;
  if (n < 6) return pts;
  const phase = (hashId(id) % 1000) / 160;
  const out = pts.slice();
  for (let i = 1; i < n - 1; i++) {
    const dx = pts[(i + 1) * 2] - pts[(i - 1) * 2];
    const dy = pts[(i + 1) * 2 + 1] - pts[(i - 1) * 2 + 1];
    const len = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1);
    const wave = Math.sin(i * 0.23 + phase) * 0.62 + Math.sin(i * 0.57 + phase * 1.7) * 0.38;
    const push = wave * width * (0.9 + t * 1.6) * Math.min(1, i / 8) * Math.min(1, (n - 1 - i) / 4);
    out[i * 2] += (-dy / len) * push;
    out[i * 2 + 1] += (dx / len) * push;
  }
  return out;
}

function drawPath(ctx: CanvasRenderingContext2D, p: MapPath, theme: MapTheme, highlight: boolean) {
  let pts = smoothLine(p.pts, p.kind === "river" ? 3 : 2);
  if (p.kind === "river") pts = meander(pts, p.width, p.id);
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
        ctx.lineWidth = p.width * (0.3 + 0.7 * t) + extra;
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
    } else if (p.kind === "sea") {
      ctx.strokeStyle = alpha(mix(theme.ink, theme.water, 0.25), 0.8);
      ctx.setLineDash([p.width * 6, p.width * 3.2]);
      ctx.lineCap = "butt";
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
  const spacing = (l.style === "region" ? 0.28 : l.style === "water" ? 0.1 : 0.02) * l.size;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const text = l.style === "region" ? l.text.toUpperCase() : l.text;
  const halo = alpha(l.style === "water" ? theme.water : theme.land, 0.8);
  const ink = l.style === "water" ? mix(theme.ink, theme.water, 0.3) : theme.ink;
  ctx.lineWidth = l.size * 0.3;

  if (Math.abs(l.curve) < 0.02) {
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
    ctx.strokeStyle = halo;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = ink;
    ctx.fillText(text, 0, 0);
    ctx.restore();
    return;
  }

  // Text on an arc: each letter sits on the circle and turns with it.
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0);
  const radius = total / (Math.abs(l.curve) * 1.7);
  const dir = l.curve > 0 ? 1 : -1;
  let at = -total / 2;
  chars.forEach((ch, i) => {
    const mid = at + widths[i] / 2;
    at += widths[i];
    const a = (mid / radius) * dir;
    ctx.save();
    ctx.translate(Math.sin(a) * radius * dir, dir * radius * (1 - Math.cos(a)));
    ctx.rotate(a);
    ctx.strokeStyle = halo;
    ctx.lineWidth = l.size * 0.3;
    ctx.strokeText(ch, 0, 0);
    ctx.fillStyle = ink;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, d: Drawing, theme: MapTheme, s: number) {
  const size = d.style.gridSize;
  ctx.save();
  ctx.strokeStyle = alpha(theme.ink, 0.28);
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  if (d.style.grid === "square") {
    for (let x = size; x < d.width; x += size) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, d.height);
    }
    for (let y = size; y < d.height; y += size) {
      ctx.moveTo(0, y);
      ctx.lineTo(d.width, y);
    }
  } else {
    // Hexagons with flat tops, `size` wide from point to point.
    const r = size / 2;
    const h = Math.sqrt(3) * r;
    for (let col = -1, x = 0; x < d.width + size; col++, x = col * r * 1.5) {
      for (let y = (col % 2 ? h / 2 : 0) - h; y < d.height + h; y += h) {
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const px = x + r * Math.cos(a);
          const py = y + h / 2 + r * Math.sin(a);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawFrame(ctx: CanvasRenderingContext2D, d: Drawing, theme: MapTheme, s: number) {
  ctx.save();
  ctx.strokeStyle = theme.ink;
  const inset = 20 * s;
  ctx.lineWidth = 7 * s;
  ctx.strokeRect(inset, inset, d.width - inset * 2, d.height - inset * 2);
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(inset + 14 * s, inset + 14 * s, d.width - (inset + 14 * s) * 2, d.height - (inset + 14 * s) * 2);
  ctx.fillStyle = theme.ink;
  for (const [x, y] of [[inset, inset], [d.width - inset, inset], [inset, d.height - inset], [d.width - inset, d.height - inset]]) {
    ctx.beginPath();
    ctx.arc(x, y, 12 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.land;
    ctx.beginPath();
    ctx.arc(x, y, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.ink;
  }
  ctx.restore();
}

export interface DrawOptions {
  /** Layers switched off while working: "regions", "paths", "symbols", "labels". */
  hidden?: ReadonlySet<string>;
  selection?: Pick | null;
  /** While painting: skip the slow soft edges so the brush keeps up. */
  draft?: boolean;
  /** A land or region stroke being drawn right now; it is shown as it will look when finished. */
  live?: { kind: "land" | "region" | "relief"; stroke: LandStroke | RegionStroke } | null;
}

/**
 * One layer of brush strokes (land, or region colour). It paints only what is new, and keeps a copy from just before the
 * last stroke so a single undo or redo is instant; anything else repaints the layer from the start.
 */
class StrokeLayer<T extends LandStroke> {
  private applied: T[] = [];
  private snapshot: HTMLCanvasElement | null = null;
  private snapshotStrokes: T[] | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {}

  resize(w: number, h: number) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.snapshot = null;
    this.snapshotStrokes = null;
    this.applied = [];
  }

  private keep() {
    if (!this.snapshot) this.snapshot = makeCanvas(this.canvas.width, this.canvas.height);
    const c = this.snapshot.getContext("2d")!;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.drawImage(this.canvas, 0, 0);
    this.snapshotStrokes = this.applied.slice();
  }

  /** Brings the layer up to date with `strokes`. Returns whether anything changed. */
  sync(strokes: T[], paint: (s: T) => void): boolean {
    const a = this.applied;
    let common = 0;
    while (common < a.length && common < strokes.length && a[common] === strokes[common]) common++;
    if (common === a.length && strokes.length === a.length) return false;

    if (common === a.length) {
      for (let i = a.length; i < strokes.length; i++) {
        if (i === strokes.length - 1) this.keep();
        paint(strokes[i]);
        this.applied.push(strokes[i]);
      }
      return true;
    }

    const snap = this.snapshotStrokes;
    if (this.snapshot && snap && snap.length === strokes.length && snap.every((s, i) => s === strokes[i])) {
      const ctx = this.canvas.getContext("2d")!;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.drawImage(this.snapshot, 0, 0);
      this.applied = snap.slice();
      this.snapshotStrokes = null;
      return true;
    }

    this.canvas.getContext("2d")!.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.applied = [];
    this.snapshotStrokes = null;
    strokes.forEach((s, i) => {
      if (i === strokes.length - 1) this.keep();
      paint(s);
      this.applied.push(s);
    });
    return true;
  }
}

/** Owns the canvas of one map and keeps its layers cached, so only what changed is repainted. */
export class MapPainter {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private scale = 1;
  private shaper = new TerrainShaper();
  private land = new StrokeLayer<LandStroke>(makeCanvas(1, 1));
  private washes = new StrokeLayer<RegionStroke>(makeCanvas(1, 1));
  private relief = new StrokeLayer<LandStroke>(makeCanvas(1, 1));
  private reliefShade = makeCanvas(1, 1);
  private reliefDirty = true;
  private reliefFull = false;
  private preview = makeCanvas(1, 1);
  private bg = makeCanvas(1, 1);
  private terrain = makeCanvas(1, 1);
  private soft = makeCanvas(1, 1);
  private clipped = makeCanvas(1, 1);
  private scratchA = makeCanvas(1, 1);
  private scratchB = makeCanvas(1, 1);
  private bgKey = "";
  private seedKey = "";
  private styleKey = "";
  private terrainDirty = true;
  private terrainFull = false;
  private softDirty = true;
  private softFull = false;
  private liveSig = "";

  constructor(canvas = document.createElement("canvas")) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  private resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.scale = Math.max(0.6, w / 2000);
    for (const c of [this.canvas, this.preview, this.reliefShade, this.bg, this.terrain, this.soft, this.clipped, this.scratchA, this.scratchB]) {
      c.width = w;
      c.height = h;
    }
    this.land.resize(w, h);
    this.washes.resize(w, h);
    this.relief.resize(w, h);
    this.reliefDirty = true;
    this.bgKey = this.seedKey = "";
    this.terrainDirty = this.softDirty = true;
  }

  private drawBackground(d: Drawing, theme: MapTheme) {
    const key = `${d.theme}|${d.seed}|${this.w}x${this.h}|${d.style.grain}|${d.style.vignette}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    this.terrainDirty = true;
    const { w, h, scale: s } = this;
    const grainAmount = theme.grain * d.style.grain;
    const ctx = this.bg.getContext("2d")!;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = theme.water;
    ctx.fillRect(0, 0, w, h);
    const random = seededRandom(d.seed);
    for (let i = 0; i < 28; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = (180 + random() * 420) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.5 ? "#000000" : "#ffffff";
      g.addColorStop(0, alpha(c, Math.min(0.2, 0.07 * grainAmount)));
      g.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = Math.min(1, 0.55 * grainAmount);
    ctx.fillStyle = ctx.createPattern(grain(), "repeat")!;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, `rgba(0,0,0,${Math.min(0.6, 0.28 * Math.max(theme.grain, 0.5) * d.style.vignette)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }

  /** Turns everything drawn on a layer into a flat-coloured silhouette. */
  private tint(canvas: HTMLCanvasElement, color: string) {
    const ctx = canvas.getContext("2d")!;
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "source-over";
  }

  /** Thin wave lines that follow the coast outwards, like the ripples on an engraved sea. */
  private ripples(src: HTMLCanvasElement, theme: MapTheme, style: MapStyle) {
    const { w, h, scale: s } = this;
    const a = this.scratchA.getContext("2d")!;
    const b = this.scratchB.getContext("2d")!;
    const land = src.getContext("2d")!.getImageData(0, 0, w, h).data;
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(mix(theme.outline, theme.water, 0.35).slice(i, i + 2), 16));
    for (const [sigma, level, strength] of [[24, 0.3, 0.55], [42, 0.22, 0.4], [64, 0.16, 0.28]] as const) {
      a.clearRect(0, 0, w, h);
      a.filter = `blur(${sigma * s * style.shallows}px)`;
      a.drawImage(src, 0, 0);
      a.filter = "none";
      const field = a.getImageData(0, 0, w, h);
      const out = field.data;
      for (let i = 3; i < out.length; i += 4) {
        const v = out[i] / 255;
        let line = 1 - Math.abs(v - level) / 0.02;
        if (line < 0 || land[i] > 8) line = 0;
        out[i - 3] = r;
        out[i - 2] = g;
        out[i - 1] = bl;
        out[i] = line * strength * 255;
      }
      b.putImageData(field, 0, 0);
      this.terrain.getContext("2d")!.drawImage(this.scratchB, 0, 0);
    }
  }

  /** Altitude: wherever ground has been raised, mountains rise out of it, bigger where it is higher, over a slightly darker tone. */
  private buildRelief(theme: MapTheme, relief: HTMLCanvasElement, land: HTMLCanvasElement, seed: number) {
    const { w, h, scale: s } = this;
    const shade = this.reliefShade.getContext("2d")!;
    shade.clearRect(0, 0, w, h);
    const a = this.scratchA.getContext("2d")!;
    a.clearRect(0, 0, w, h);
    a.filter = `blur(${12 * s}px)`;
    a.drawImage(relief, 0, 0);
    a.filter = "none";
    const field = a.getImageData(0, 0, w, h).data;

    // A tone under the range, so raised ground reads even between peaks.
    const b = this.scratchB.getContext("2d")!;
    b.clearRect(0, 0, w, h);
    b.drawImage(this.scratchA, 0, 0);
    this.tint(this.scratchB, theme.outline);
    shade.globalAlpha = 0.2;
    shade.drawImage(this.scratchB, 0, 0);
    shade.globalAlpha = 1;

    const random = seededRandom(seed * 13 + 3);
    const cell = 40 * s;
    const peaks: { x: number; y: number; size: number; variant: number }[] = [];
    for (let gy = 0; gy * cell < h; gy++) {
      for (let gx = 0; gx * cell < w; gx++) {
        const x = (gx + 0.15 + random() * 0.7) * cell;
        const y = (gy + 0.15 + random() * 0.7) * cell;
        const size = random();
        const variant = Math.floor(random() * 6);
        if (x >= w || y >= h) continue;
        const height = field[((y | 0) * w + (x | 0)) * 4 + 3] / 255;
        if (height < 0.32) continue;
        peaks.push({ x, y, size: (44 + 60 * Math.min(1, height * 1.25)) * s * (0.85 + size * 0.3), variant });
      }
    }
    peaks.sort((p, q) => p.y - q.y);
    for (const p of peaks) drawSymbol(shade, "mountain", p.x, p.y + p.size * 0.3, p.size, theme, p.variant);

    shade.globalCompositeOperation = "destination-in";
    shade.drawImage(land, 0, 0);
    shade.globalCompositeOperation = "source-over";
  }

  private buildTerrain(theme: MapTheme, style: MapStyle, src: HTMLCanvasElement, hasLand: boolean, draft: boolean) {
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

    if (!draft && style.shallows > 0.02) {
      for (const [blur, times, opacity] of [[38 * s * style.shallows, 1, 0.55], [15 * s * style.shallows, 2, 0.9]] as const) {
        a.clearRect(0, 0, w, h);
        a.filter = `blur(${blur}px)`;
        for (let i = 0; i < times; i++) a.drawImage(src, 0, 0);
        a.filter = "none";
        this.tint(this.scratchA, theme.shallow);
        t.globalAlpha = opacity;
        t.drawImage(this.scratchA, 0, 0);
      }
      t.globalAlpha = 1;
    }
    if (!draft && style.ripples) this.ripples(src, theme, style);

    if (style.outline > 0.02) {
      // A soft bleed of ink, then the line itself. While painting, a lighter version keeps the brush quick.
      const reach = 2.2 * s * style.outline;
      const steps = draft ? 4 : 8;
      if (!draft) {
        a.clearRect(0, 0, w, h);
        a.filter = `blur(${2.6 * s * style.outline}px)`;
        a.drawImage(src, 0, 0);
        a.filter = "none";
        this.tint(this.scratchA, theme.outline);
        t.globalAlpha = 0.4;
        t.drawImage(this.scratchA, 0, 0);
      }
      a.clearRect(0, 0, w, h);
      for (let k = 0; k < steps; k++) a.drawImage(src, Math.cos((k / steps) * Math.PI * 2) * reach, Math.sin((k / steps) * Math.PI * 2) * reach);
      this.tint(this.scratchA, theme.outline);
      t.globalAlpha = 1;
      t.drawImage(this.scratchA, 0, 0);
    }

    a.clearRect(0, 0, w, h);
    a.drawImage(src, 0, 0);
    this.tint(this.scratchA, theme.land);
    a.globalCompositeOperation = "source-atop";
    a.globalAlpha = Math.min(1, 0.7 * theme.grain * style.grain);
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
      a.drawImage(src, 0, 0);
      a.globalCompositeOperation = "source-over";
      b.clearRect(0, 0, w, h);
      b.filter = `blur(${11 * s}px)`;
      b.drawImage(this.scratchA, 0, 0);
      b.filter = "none";
      b.globalCompositeOperation = "destination-in";
      b.drawImage(src, 0, 0);
      b.globalCompositeOperation = "source-over";
      t.globalAlpha = 0.5;
      t.drawImage(this.scratchB, 0, 0);
      t.globalAlpha = 1;
    }
  }

  /** Builds the terrain noise in the background of the first frame. */
  warm() {
    this.shaper.warm();
  }

  draw(d: Drawing, o: DrawOptions = {}) {
    this.resize(d.width, d.height);
    const theme = MAP_THEMES[d.theme];
    const hidden = o.hidden ?? new Set<string>();
    const draft = Boolean(o.draft);
    this.shaper.configure(this.w, this.h, this.scale, d.seed);
    const seedKey = `${d.seed}`;
    if (seedKey !== this.seedKey) {
      this.seedKey = seedKey;
      this.land.resize(this.w, this.h);
      this.washes.resize(this.w, this.h);
      this.relief.resize(this.w, this.h);
    }
    this.drawBackground(d, theme);

    if (this.land.sync(d.land, (s) => this.shaper.apply(this.land.canvas, s))) this.terrainDirty = this.reliefDirty = true;
    if (this.relief.sync(d.heights, (s) => this.shaper.apply(this.relief.canvas, { ...s, rough: s.rough ?? 0.6 }))) this.reliefDirty = true;
    if (this.washes.sync(d.regions, (s) => this.shaper.apply(this.washes.canvas, { ...s, rough: s.rough ?? 0.45 }, s.color))) {
      this.softDirty = true;
      this.terrainDirty = true;
    }

    // A stroke in progress is shown on a copy of the layer, finished the way it will look when released.
    const live = o.live ?? null;
    const sig = live ? `${live.kind}|${live.stroke.pts.length}` : "";
    let landSrc = this.land.canvas;
    let washSrc = this.washes.canvas;
    let reliefSrc = this.relief.canvas;
    if (live) {
      const target = this.preview.getContext("2d")!;
      const source = live.kind === "land" ? this.land.canvas : live.kind === "relief" ? this.relief.canvas : this.washes.canvas;
      if (sig !== this.liveSig) {
        target.clearRect(0, 0, this.w, this.h);
        target.drawImage(source, 0, 0);
        if (live.kind === "land") this.shaper.apply(this.preview, live.stroke);
        else if (live.kind === "relief") this.shaper.apply(this.preview, { ...live.stroke, rough: live.stroke.rough ?? 0.6 });
        else this.shaper.apply(this.preview, { ...live.stroke, rough: live.stroke.rough ?? 0.45 }, (live.stroke as RegionStroke).color);
        if (live.kind === "land") this.terrainDirty = this.reliefDirty = true;
        else if (live.kind === "relief") this.reliefDirty = true;
        else this.softDirty = true;
      }
      if (live.kind === "land") landSrc = this.preview;
      else if (live.kind === "relief") reliefSrc = this.preview;
      else washSrc = this.preview;
    } else if (this.liveSig) {
      this.terrainDirty = this.softDirty = this.reliefDirty = true;
    }
    this.liveSig = sig;

    const styleKey = `${d.theme}|${d.style.shallows}|${d.style.outline}|${d.style.ripples}|${d.style.grain}|${d.style.regionsOnLand}`;
    if (styleKey !== this.styleKey) {
      this.styleKey = styleKey;
      this.terrainDirty = this.softDirty = true;
    }

    const hasLand = d.land.some((s) => (s.mode ?? "raise") !== "lower") || live?.kind === "land";
    if (this.terrainDirty || (!draft && !this.terrainFull)) {
      this.buildTerrain(theme, d.style, landSrc, hasLand, draft);
      this.softDirty = true;
    }
    if (!draft && (this.reliefDirty || !this.reliefFull)) {
      this.buildRelief(theme, reliefSrc, landSrc, d.seed);
      this.reliefDirty = false;
      this.reliefFull = true;
    } else if (draft && this.terrainDirty) {
      this.reliefFull = false;
    }
    if (this.softDirty || (!draft && !this.softFull)) {
      const c = this.soft.getContext("2d")!;
      c.clearRect(0, 0, this.w, this.h);
      if (!draft) c.filter = `blur(${3 * this.scale}px)`;
      c.drawImage(washSrc, 0, 0);
      c.filter = "none";
      if (d.style.regionsOnLand) {
        // Colour stays on the land, the way a map's regions do.
        const k = this.clipped.getContext("2d")!;
        k.clearRect(0, 0, this.w, this.h);
        k.drawImage(this.soft, 0, 0);
        k.globalCompositeOperation = "destination-in";
        k.drawImage(landSrc, 0, 0);
        k.globalCompositeOperation = "source-over";
      }
      this.softDirty = false;
      this.softFull = !draft;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.drawImage(this.terrain, 0, 0);
    if (!hidden.has("relief") && (d.heights.length || live?.kind === "relief")) ctx.drawImage(this.reliefShade, 0, 0);
    if (!hidden.has("regions")) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(d.style.regionsOnLand ? this.clipped : this.soft, 0, 0);
      ctx.globalAlpha = 1;
    }
    if (d.style.grid !== "none") drawGrid(ctx, d, theme, this.scale);
    const picked = o.selection;
    if (!hidden.has("paths")) for (const p of d.paths) drawPath(ctx, p, theme, picked?.type === "path" && picked.id === p.id);
    if (!hidden.has("symbols")) {
      for (const sym of [...d.symbols].sort((p, q) => p.y - q.y)) drawSymbol(ctx, sym.kind, sym.x, sym.y, sym.size, theme, hashId(sym.id));
    }
    if (!hidden.has("labels")) for (const l of d.labels) drawLabel(ctx, l, theme);
    if (d.style.frame) drawFrame(ctx, d, theme, this.scale);

    if (picked && picked.type !== "path") {
      ctx.save();
      ctx.strokeStyle = "#3b82e6";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      if (picked.type === "symbol") {
        const sym = d.symbols.find((x) => x.id === picked.id);
        if (sym) ctx.strokeRect(sym.x + SYMBOL_BOX.left * sym.size, sym.y + SYMBOL_BOX.top * sym.size, (SYMBOL_BOX.right - SYMBOL_BOX.left) * sym.size, (SYMBOL_BOX.bottom - SYMBOL_BOX.top) * sym.size);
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
  if (!blob) throw new Error(t("The map could not be turned into a picture."));
  return new Uint8Array(await blob.arrayBuffer());
}
