/** Makes starting landmasses for the map maker: random but repeatable shapes, as outlines that the terrain engine then roughens. */
import type { LandStroke } from "./mapDraw";

export type LandPreset = "continent" | "islands" | "archipelago";
export const LAND_PRESETS: { id: LandPreset; label: string; hint: string }[] = [
  { id: "continent", label: "Continent", hint: "One large landmass with bays, lobes and a scatter of islets" },
  { id: "islands", label: "Islands", hint: "A handful of medium islands" },
  { id: "archipelago", label: "Archipelago", hint: "A long chain of small islands" },
];

/** A small repeatable random sequence. */
export function seededRandom(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A closed, irregular outline around (cx, cy): a circle bent by a few random waves, then stretched and turned. */
export function blobOutline(cx: number, cy: number, radius: number, random: () => number, stretch = 1, angle = 0, count = 72): number[] {
  const waves = Array.from({ length: 6 }, (_, i) => ({ k: i + 2, amp: (0.36 / Math.pow(i + 2, 0.85)) * (0.5 + random()), phase: random() * Math.PI * 2 }));
  const pts: number[] = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const r = radius * Math.max(0.4, 1 + waves.reduce((sum, w) => sum + w.amp * Math.cos(w.k * t + w.phase), 0));
    const x = Math.cos(t) * r * stretch;
    const y = (Math.sin(t) * r) / stretch;
    pts.push(cx + x * cos - y * sin, cy + x * sin + y * cos);
  }
  return pts;
}

const fillStroke = (pts: number[], rough = 1): LandStroke => ({ r: 1, fill: true, rough, pts: pts.map((v) => Math.round(v)) });

/** Land for a new map: a continent, a few islands, or an archipelago, fitted inside the page. */
export function generateLand(width: number, height: number, preset: LandPreset, seed: number): LandStroke[] {
  const random = seededRandom(seed * 7919 + 13);
  const small = Math.min(width, height);
  const inside = (r: number) => ({ x: r * 1.3 + random() * Math.max(1, width - r * 2.6), y: r * 1.3 + random() * Math.max(1, height - r * 2.6) });
  const out: LandStroke[] = [];

  if (preset === "continent") {
    const R = small * (0.24 + random() * 0.05);
    const cx = width / 2 + (random() - 0.5) * width * 0.1;
    const cy = height / 2 + (random() - 0.5) * height * 0.1;
    out.push(fillStroke(blobOutline(cx, cy, R, random, 1.15 + random() * 0.3, random() * Math.PI)));
    const lobes = 3 + Math.floor(random() * 3);
    for (let i = 0; i < lobes; i++) {
      const a = random() * Math.PI * 2;
      const d = R * (0.55 + random() * 0.55);
      const r = R * (0.32 + random() * 0.3);
      out.push(fillStroke(blobOutline(cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d, r, random, 1 + random() * 0.4, random() * Math.PI)));
    }
    const islets = 7 + Math.floor(random() * 8);
    for (let i = 0; i < islets; i++) {
      const a = random() * Math.PI * 2;
      const d = R * (1.35 + random() * 0.7);
      const r = small * (0.012 + random() * 0.03);
      const x = Math.min(width - r * 2, Math.max(r * 2, cx + Math.cos(a) * d * 1.3));
      const y = Math.min(height - r * 2, Math.max(r * 2, cy + Math.sin(a) * d));
      out.push(fillStroke(blobOutline(x, y, r, random, 1 + random() * 0.5, random() * Math.PI, 36)));
    }
    return out;
  }

  const placed: { x: number; y: number; r: number }[] = [];
  const count = preset === "islands" ? 5 + Math.floor(random() * 4) : 18 + Math.floor(random() * 10);
  for (let i = 0; i < count; i++) {
    const r = small * (preset === "islands" ? 0.06 + random() * 0.09 : 0.018 + random() * 0.04);
    for (let attempt = 0; attempt < 40; attempt++) {
      let p = inside(r);
      if (preset === "archipelago") {
        // A loose chain running across the page.
        const t = random();
        p = { x: width * (0.1 + 0.8 * t), y: height * (0.5 + 0.22 * Math.sin(t * Math.PI * 1.6 + seed)) + (random() - 0.5) * small * 0.28 };
      }
      if (placed.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > (q.r + r) * (preset === "islands" ? 1.35 : 1.2))) {
        placed.push({ ...p, r });
        out.push(fillStroke(blobOutline(p.x, p.y, r, random, 1 + random() * 0.6, random() * Math.PI, r > small * 0.05 ? 72 : 40)));
        break;
      }
    }
  }
  return out;
}
