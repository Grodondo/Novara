/**
 * Natural-looking coasts for the map maker.
 *
 * Land is painted with a plain brush (or filled from an outline), then "beautified" the way Wonderdraft does it: the shape is
 * blurred into a soft height field, fractal noise is added near the edge, and the result is cut at one level. Where the noise
 * pushes the field above the cut you get headlands, and where it dips below you get bays and, a little offshore, islets.
 * The noise is fixed for a map, so redrawing it never changes a coastline, and erasing gets the same ragged edge as painting.
 */
import { DEFAULT_ROUGH, type LandStroke } from "./mapDraw";
import { seededRandom } from "./mapGenerate";

/** Wavelength in pixels (on a 2000 px map) and weight of each layer of noise, from broad bays to fine crinkles. */
const OCTAVES: [number, number][] = [
  [150, 1],
  [70, 0.62],
  [34, 0.4],
  [16, 0.26],
  [8, 0.16],
];

/** Smooth fractal noise over the whole map, made once per map and kept as one byte per pixel. */
export class NoiseField {
  readonly data: Uint8Array;

  constructor(
    seed: number,
    readonly width: number,
    readonly height: number,
    scale: number,
  ) {
    const random = seededRandom(seed * 31 + 5);
    const layers = OCTAVES.map(([wavelength, weight]) => {
      const cell = Math.max(2, wavelength * scale);
      const gw = Math.ceil(width / cell) + 2;
      const gh = Math.ceil(height / cell) + 2;
      const grid = new Float32Array(gw * gh);
      for (let i = 0; i < grid.length; i++) grid[i] = random();
      const xi = new Int32Array(width);
      const xf = new Float32Array(width);
      for (let x = 0; x < width; x++) {
        const g = x / cell;
        const i = Math.floor(g);
        const f = g - i;
        xi[x] = i;
        xf[x] = f * f * (3 - 2 * f);
      }
      return { cell, gw, grid, xi, xf, weight };
    });
    const total = layers.reduce((sum, l) => sum + l.weight, 0);
    const n = layers.length;
    const data = new Uint8Array(width * height);
    const rowA = new Int32Array(n);
    const rowB = new Int32Array(n);
    const fy = new Float32Array(n);
    for (let y = 0; y < height; y++) {
      for (let k = 0; k < n; k++) {
        const g = y / layers[k].cell;
        const i = Math.floor(g);
        const f = g - i;
        fy[k] = f * f * (3 - 2 * f);
        rowA[k] = i * layers[k].gw;
        rowB[k] = rowA[k] + layers[k].gw;
      }
      const base = y * width;
      for (let x = 0; x < width; x++) {
        let v = 0;
        for (let k = 0; k < n; k++) {
          const l = layers[k];
          const i = l.xi[x];
          const f = l.xf[x];
          const top = l.grid[rowA[k] + i] * (1 - f) + l.grid[rowA[k] + i + 1] * f;
          const bottom = l.grid[rowB[k] + i] * (1 - f) + l.grid[rowB[k] + i + 1] * f;
          v += (top * (1 - fy[k]) + bottom * fy[k]) * l.weight;
        }
        // Layered noise bunches around the middle; stretch it so it uses the whole range.
        const s = (v / total - 0.5) * 2.1 + 0.5;
        data[base + x] = s <= 0 ? 0 : s >= 1 ? 255 : (s * 255) | 0;
      }
    }
    this.data = data;
  }
}

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const parseColor = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** How strongly noise bends the edge, per unit of roughness. */
const GAIN = 3;

/** Paints strokes onto land and region layers with ragged, natural edges. One per map. */
export class TerrainShaper {
  private noise: NoiseField | null = null;
  private noiseKey = "";
  private plain = makeCanvas(1, 1);
  private soft = makeCanvas(1, 1);
  private result = makeCanvas(1, 1);

  constructor(
    private width = 1,
    private height = 1,
    private scale = 1,
    private seed = 1,
  ) {}

  /** Call when the map's size or seed changes. The noise itself is only made when something rough is first painted. */
  configure(width: number, height: number, scale: number, seed: number) {
    if (width !== this.width || height !== this.height) {
      for (const c of [this.plain, this.soft, this.result]) {
        c.width = width;
        c.height = height;
      }
    }
    this.width = width;
    this.height = height;
    this.scale = scale;
    this.seed = seed;
  }

  /** Makes the noise ahead of time, so the first stroke doesn't have to wait for it. */
  warm() {
    this.noiseField();
  }

  private noiseField(): NoiseField {
    const key = `${this.seed}|${this.width}x${this.height}`;
    if (!this.noise || this.noiseKey !== key) {
      this.noise = new NoiseField(this.seed, this.width, this.height, this.scale);
      this.noiseKey = key;
    }
    return this.noise;
  }

  /** The area a stroke can touch, with room for the blur and the noise. */
  private bounds(s: LandStroke) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < s.pts.length; i += 2) {
      minX = Math.min(minX, s.pts[i]);
      maxX = Math.max(maxX, s.pts[i]);
      minY = Math.min(minY, s.pts[i + 1]);
      maxY = Math.max(maxY, s.pts[i + 1]);
    }
    const pad = Math.ceil((s.fill ? 46 * this.scale : s.r * (1.9 + (s.feather ?? 0) * 1.2)) + 18 * this.scale);
    const x0 = Math.max(0, Math.floor(minX - pad));
    const y0 = Math.max(0, Math.floor(minY - pad));
    const x1 = Math.min(this.width, Math.ceil(maxX + pad));
    const y1 = Math.min(this.height, Math.ceil(maxY + pad));
    return { x0, y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }

  private drawPlain(s: LandStroke, x0: number, y0: number, w: number, h: number) {
    const ctx = this.plain.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, -x0, -y0);
    ctx.clearRect(x0, y0, w, h);
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    if (s.fill) {
      if (s.pts.length < 6) return;
      ctx.beginPath();
      ctx.moveTo(s.pts[0], s.pts[1]);
      for (let i = 2; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i], s.pts[i + 1]);
      ctx.closePath();
      ctx.fill();
      return;
    }
    ctx.lineWidth = s.r * 2;
    ctx.beginPath();
    ctx.arc(s.pts[0], s.pts[1], s.r, 0, Math.PI * 2);
    ctx.fill();
    if (s.pts.length >= 4) {
      ctx.beginPath();
      ctx.moveTo(s.pts[0], s.pts[1]);
      for (let i = 2; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i], s.pts[i + 1]);
      ctx.stroke();
    }
  }

  /** Blurs the plain shape (and optionally something else) into the soft canvas. */
  private blurInto(sigma: number, source: CanvasImageSource, sx: number, sy: number, w: number, h: number) {
    const ctx = this.soft.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.filter = `blur(${sigma}px)`;
    ctx.drawImage(source, sx, sy, w, h, 0, 0, w, h);
    ctx.filter = "none";
  }

  /**
   * Applies one stroke to a layer. `color` tints what is painted (regions); land layers are painted white and tinted later.
   * Raising adds, lowering takes away, smoothing evens out the coast under the brush.
   */
  apply(layer: HTMLCanvasElement, s: LandStroke, color?: string) {
    if (s.pts.length < 2) return;
    const { x0, y0, w, h } = this.bounds(s);
    if (w < 1 || h < 1) return;
    const mode = s.mode ?? "raise";
    const rough = s.rough ?? DEFAULT_ROUGH;
    const sc = this.scale;
    const lctx = layer.getContext("2d")!;
    this.drawPlain(s, x0, y0, w, h);

    if (mode === "smooth") {
      // Round off spikes and close narrow cracks: blur what is there and cut it again, but only under the brush.
      const sigma = Math.max(3 * sc, s.r * 0.3);
      this.blurInto(sigma, layer, x0, y0, w, h);
      const sm = this.soft.getContext("2d")!.getImageData(0, 0, w, h).data;
      const original = lctx.getImageData(x0, y0, w, h);
      const o = original.data;
      this.blurInto(Math.max(2, s.r * 0.25), this.plain, 0, 0, w, h);
      const weight = this.soft.getContext("2d")!.getImageData(0, 0, w, h).data;
      for (let i = 3; i < o.length; i += 4) {
        const target = smooth(0.42, 0.58, sm[i] / 255) * 255;
        o[i] = o[i] + (target - o[i]) * Math.min(1, (weight[i] / 255) * 1.4);
      }
      lctx.putImageData(original, x0, y0);
      return;
    }

    const rctx = this.result.getContext("2d")!;
    const img = rctx.createImageData(w, h);
    const out = img.data;
    const [cr, cg, cb] = color ? parseColor(color) : [255, 255, 255];
    if (rough > 0) {
      const feather = s.feather ?? 0;
      const sigma = (s.fill ? 13 * sc * (0.6 + rough * 0.4) : Math.max(2.5 * sc, s.r * 0.3)) * (1 + feather * 1.4);
      const lo = 0.485 - 0.45 * feather;
      const hi = 0.515 + 0.45 * feather;
      this.blurInto(sigma, this.plain, 0, 0, w, h);
      const field = this.soft.getContext("2d")!.getImageData(0, 0, w, h).data;
      const noise = this.noiseField().data;
      const gain = GAIN * rough;
      for (let y = 0; y < h; y++) {
        const nrow = (y0 + y) * this.width + x0;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const a = field[i + 3] / 255;
          if (a < 0.004) continue;
          // Noise only matters near the edge: deep inside it would punch lakes, far outside it would sprinkle dots.
          const near = Math.sqrt(4 * a * (1 - a));
          const f = a + (noise[nrow + x] / 255 - 0.5) * gain * near;
          const t = smooth(lo, hi, f);
          if (t <= 0) continue;
          out[i] = cr;
          out[i + 1] = cg;
          out[i + 2] = cb;
          out[i + 3] = (t * 255) | 0;
        }
      }
    } else {
      const sharp = this.plain.getContext("2d")!.getImageData(0, 0, w, h).data;
      for (let i = 0; i < out.length; i += 4) {
        if (sharp[i + 3] === 0) continue;
        out[i] = cr;
        out[i + 1] = cg;
        out[i + 2] = cb;
        out[i + 3] = sharp[i + 3];
      }
    }
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.putImageData(img, 0, 0);
    lctx.save();
    lctx.globalCompositeOperation = mode === "lower" ? "destination-out" : "source-over";
    lctx.drawImage(this.result, 0, 0, w, h, x0, y0, w, h);
    lctx.restore();
  }
}
