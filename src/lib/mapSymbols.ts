/**
 * The map maker's symbols, drawn like pen sketches: a little hand wobble, hatching on the shaded side, roofs and stonework.
 * Each symbol is drawn once into a small cached picture (per kind, size and one of a few variants), so a map with hundreds of
 * symbols still repaints instantly while you paint land.
 */
import { alpha, mix } from "./mapColor";
import { SYMBOL_BOX, type MapTheme, type SymbolKind } from "./mapDraw";

interface Pen {
  ctx: CanvasRenderingContext2D;
  t: MapTheme;
  random: () => number;
  /** Line width in symbol units. */
  lw: number;
  paper: string;
  stone: string;
  roof: string;
  wood: string;
  shade: string;
}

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

type Pts = number[];

/** Draws a closed shape with a slight wobble on its corners, filled and inked. */
function poly(p: Pen, pts: Pts, fill: string | null, ink = true, wobble = 0.01) {
  const { ctx } = p;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] + (p.random() - 0.5) * wobble;
    const y = pts[i + 1] + (p.random() - 0.5) * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (ink) {
    ctx.lineWidth = p.lw;
    ctx.stroke();
  }
}

function line(p: Pen, pts: Pts, weight = 1, color?: string) {
  const { ctx } = p;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineWidth = p.lw * weight;
  if (color) ctx.strokeStyle = color;
  ctx.stroke();
  if (color) ctx.strokeStyle = p.t.ink;
}

function circle(p: Pen, x: number, y: number, r: number, fill: string | null, ink = true) {
  const { ctx } = p;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (ink) {
    ctx.lineWidth = p.lw;
    ctx.stroke();
  }
}

/** Parallel pen strokes inside a shape: the shading of a sketch. */
function hatch(p: Pen, clip: () => void, box: [number, number, number, number], angle = -60, gap = 0.05, opacity = 0.55) {
  const { ctx } = p;
  ctx.save();
  ctx.beginPath();
  clip();
  ctx.clip();
  ctx.strokeStyle = alpha(p.t.ink, opacity);
  ctx.lineWidth = p.lw * 0.5;
  const [x0, y0, x1, y1] = box;
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const reach = Math.hypot(x1 - x0, y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  ctx.beginPath();
  for (let o = -reach / 2; o <= reach / 2; o += gap) {
    const px = cx - dy * o;
    const py = cy + dx * o;
    ctx.moveTo(px - dx * reach, py - dy * reach);
    ctx.lineTo(px + dx * reach, py + dy * reach);
  }
  ctx.stroke();
  ctx.restore();
}

const clipPoly = (p: Pen, pts: Pts) => () => {
  p.ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.ctx.lineTo(pts[i], pts[i + 1]);
  p.ctx.closePath();
};
const boxOf = (pts: Pts): [number, number, number, number] => {
  const xs = pts.filter((_, i) => i % 2 === 0);
  const ys = pts.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** A shape with its right-hand side shaded in pen hatching, the way every solid thing in the set is lit from the left. */
function shaded(p: Pen, pts: Pts, fill: string | null, side: Pts, gap = 0.05) {
  poly(p, pts, fill);
  p.ctx.fillStyle = p.shade;
  p.ctx.beginPath();
  clipPoly(p, side)();
  p.ctx.fill();
  hatch(p, clipPoly(p, side), boxOf(side), -60, gap);
}

function groundShadow(p: Pen, cx: number, rx: number) {
  p.ctx.beginPath();
  p.ctx.ellipse(cx, 0.03, rx, 0.06, 0, 0, Math.PI * 2);
  p.ctx.fillStyle = alpha(p.t.ink, 0.13);
  p.ctx.fill();
}

function house(p: Pen, cx: number, base: number, w: number, h: number, roofH: number, chimney = false) {
  const left = cx - w / 2;
  const right = cx + w / 2;
  if (chimney) poly(p, [right - w * 0.28, base - h - roofH * 0.7, right - w * 0.28, base - h - roofH - 0.07, right - w * 0.1, base - h - roofH - 0.07, right - w * 0.1, base - h - roofH * 0.4], p.stone);
  poly(p, [left, base, left, base - h, right, base - h, right, base], p.paper);
  p.ctx.fillStyle = p.shade;
  p.ctx.fillRect(cx + w * 0.12, base - h, w * 0.38, h);
  poly(p, [left - 0.025, base - h, cx, base - h - roofH, right + 0.025, base - h], p.roof);
  hatch(p, clipPoly(p, [cx, base - h - roofH, right + 0.025, base - h, cx, base - h]), [cx, base - h - roofH, right + 0.03, base - h], -50, 0.035);
  poly(p, [cx - w * 0.12, base, cx - w * 0.12, base - h * 0.5, cx + w * 0.02, base - h * 0.5, cx + w * 0.02, base], alpha(p.t.ink, 0.7), false);
  if (w > 0.22) poly(p, [left + w * 0.12, base - h * 0.85, left + w * 0.12, base - h * 0.6, left + w * 0.28, base - h * 0.6, left + w * 0.28, base - h * 0.85], alpha(p.t.ink, 0.55), false);
}

function crenels(p: Pen, x0: number, x1: number, y: number, tooth = 0.075, height = 0.06) {
  const n = Math.max(2, Math.round((x1 - x0) / tooth / 2));
  const step = (x1 - x0) / (n * 2 - 1);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * 2 * step;
    poly(p, [a, y, a, y - height, a + step, y - height, a + step, y], p.stone, true, 0.004);
  }
}

function cone(p: Pen, cx: number, base: number, half: number, apex: number) {
  poly(p, [cx - half, base, cx, apex, cx + half, base], p.roof);
  hatch(p, clipPoly(p, [cx, apex, cx + half, base, cx, base]), [cx, apex, cx + half, base], -55, 0.035);
}

function roundTower(p: Pen, cx: number, base: number, w: number, h: number, roofH: number) {
  const l = cx - w / 2;
  const r = cx + w / 2;
  shaded(p, [l, base, l, base - h, r, base - h, r, base], p.stone, [cx + w * 0.1, base - h, r, base - h, r, base, cx + w * 0.1, base], 0.04);
  poly(p, [l - 0.02, base - h, l - 0.02, base - h - 0.035, r + 0.02, base - h - 0.035, r + 0.02, base - h], p.stone, true, 0.004);
  cone(p, cx, base - h - 0.035, w * 0.62, base - h - 0.035 - roofH);
  poly(p, [cx - w * 0.07, base - h * 0.6, cx - w * 0.07, base - h * 0.78, cx + w * 0.07, base - h * 0.78, cx + w * 0.07, base - h * 0.6], alpha(p.t.ink, 0.75), false);
}

function flag(p: Pen, x: number, y: number, size = 0.2) {
  line(p, [x, y, x, y - size]);
  poly(p, [x, y - size, x + size * 0.7, y - size * 0.82, x, y - size * 0.62], p.t.roof, true, 0.004);
}

function peak(p: Pen, ox: number, oy: number, k: number) {
  const { ctx } = p;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);
  const body = [-0.55, 0, -0.36, -0.34, -0.25, -0.28, -0.04, -0.9, 0.1, -0.6, 0.2, -0.68, 0.55, 0];
  poly(p, body, p.paper, false, 0.02);
  const side = [-0.04, -0.9, 0.1, -0.6, 0.2, -0.68, 0.55, 0, 0.02, 0, -0.06, -0.15, 0, -0.35, -0.1, -0.58];
  ctx.fillStyle = p.shade;
  ctx.beginPath();
  clipPoly(p, side)();
  ctx.fill();
  hatch(p, clipPoly(p, side), boxOf(side), -62, 0.05);
  poly(p, [-0.04, -0.9, -0.17, -0.6, -0.1, -0.64, -0.04, -0.54, 0.03, -0.64, 0.1, -0.6], "#ffffff", false, 0.01);
  ctx.lineWidth = p.lw / k;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(body[0], body[1]);
  for (let i = 2; i < body.length; i += 2) ctx.lineTo(body[i], body[i + 1]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.3);
  ctx.lineTo(-0.22, -0.08);
  ctx.moveTo(-0.17, -0.5);
  ctx.lineTo(-0.13, -0.26);
  ctx.moveTo(-0.04, -0.9);
  ctx.lineTo(-0.1, -0.58);
  ctx.lineTo(0, -0.35);
  ctx.stroke();
  ctx.restore();
}

/** The newer symbols: more villages, forts, castles and caves. Same pen set as the originals; (0, 0) is the base, y is up as negative. */
function paintMore(kind: SymbolKind, p: Pen) {
  const { ctx, t } = p;
  const door = (cx: number, base: number, w: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - w, base);
    ctx.lineTo(cx - w, base - h);
    ctx.arc(cx, base - h, w, Math.PI, 0);
    ctx.lineTo(cx + w, base);
    ctx.fillStyle = alpha(t.ink, 0.85);
    ctx.fill();
  };
  const cross = (x: number, base: number, h: number) => {
    line(p, [x, base, x, base - h], 0.9);
    line(p, [x - h * 0.3, base - h * 0.68, x + h * 0.3, base - h * 0.68], 0.9);
  };
  const hill = (half: number, height: number) => {
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.bezierCurveTo(-half * 0.8, -height, half * 0.5, -height * 1.05, half, 0);
    ctx.closePath();
    ctx.fillStyle = p.paper;
    ctx.fill();
    ctx.lineWidth = p.lw;
    ctx.stroke();
    const side = () => {
      ctx.moveTo(half * 0.15, -height * 0.85);
      ctx.bezierCurveTo(half * 0.6, -height * 0.7, half * 0.9, -height * 0.3, half, 0);
      ctx.lineTo(half * 0.4, 0);
      ctx.bezierCurveTo(half * 0.5, -height * 0.3, half * 0.4, -height * 0.6, half * 0.15, -height * 0.85);
    };
    ctx.fillStyle = p.shade;
    ctx.beginPath();
    side();
    ctx.fill();
    hatch(p, side, [0, -height, half, 0], -62, 0.045);
  };
  const water = (x0: number, x1: number, ys: number[]) => {
    ctx.strokeStyle = alpha(t.river, 0.9);
    ctx.lineWidth = p.lw * 1.2;
    for (const y of ys) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, y - 0.04, x0 + (x1 - x0) * 0.6, y + 0.04, x1, y);
      ctx.stroke();
    }
    ctx.strokeStyle = t.ink;
  };

  switch (kind) {
    case "hamlet":
      groundShadow(p, 0.45, 0.55);
      house(p, -0.3, -0.02, 0.26, 0.17, 0.15);
      house(p, 0.3, 0.02, 0.28, 0.19, 0.15, true);
      cone(p, 0.0, 0.1, 0.1, -0.16);
      line(p, [0, 0.1, 0, -0.04], 0.7);
      break;
    case "farm": {
      groundShadow(p, 0.5, 0.62);
      house(p, -0.28, -0.04, 0.3, 0.2, 0.16, true);
      poly(p, [0.08, -0.02, 0.08, -0.24, 0.5, -0.24, 0.5, -0.02], p.paper);
      p.ctx.fillStyle = p.shade;
      p.ctx.fillRect(0.34, -0.24, 0.16, 0.22);
      poly(p, [0.04, -0.24, 0.29, -0.46, 0.54, -0.24], p.roof);
      line(p, [0.2, -0.02, 0.2, -0.16, 0.38, -0.16, 0.38, -0.02], 0.7);
      line(p, [0.2, -0.02, 0.38, -0.16], 0.5);
      line(p, [0.38, -0.02, 0.2, -0.16], 0.5);
      for (let x = -0.6; x <= 0.6; x += 0.12) line(p, [x, 0.12, x, 0.04], 0.8);
      line(p, [-0.6, 0.07, 0.6, 0.07], 0.6);
      break;
    }
    case "fishing": {
      water(-0.62, 0.62, [0.08, 0.0]);
      for (const [x, w] of [[-0.28, 0.26], [0.22, 0.24]] as const) {
        house(p, x, -0.14, w, 0.16, 0.14);
        for (const dx of [-w * 0.4, w * 0.4]) line(p, [x + dx, -0.14, x + dx, 0.1], 0.9);
      }
      line(p, [-0.14, -0.1, 0.08, -0.06], 0.7);
      ctx.beginPath();
      ctx.moveTo(0.36, 0.1);
      ctx.lineTo(0.6, 0.1);
      ctx.lineTo(0.55, 0.15);
      ctx.lineTo(0.42, 0.15);
      ctx.closePath();
      ctx.fillStyle = p.wood;
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [-0.6, -0.3, -0.6, 0.1], 0.8);
      line(p, [-0.5, -0.3, -0.5, 0.1], 0.8);
      line(p, [-0.6, -0.26, -0.5, -0.26, -0.5, -0.1, -0.6, -0.1], 0.4);
      break;
    }
    case "inn": {
      groundShadow(p, 0.45, 0.56);
      house(p, 0, 0.02, 0.5, 0.3, 0.22, true);
      line(p, [0.25, -0.2, 0.46, -0.2], 0.8);
      poly(p, [0.38, -0.2, 0.38, -0.1, 0.5, -0.1, 0.5, -0.2], p.wood, true, 0.004);
      for (const x of [-0.5, -0.42]) {
        poly(p, [x - 0.03, 0.06, x - 0.03, -0.06, x + 0.03, -0.06, x + 0.03, 0.06], p.wood, true, 0.004);
      }
      cone(p, 0.52, 0.06, 0.07, -0.2);
      break;
    }
    case "walledtown": {
      groundShadow(p, 0.55, 0.66);
      house(p, -0.34, -0.26, 0.2, 0.18, 0.15);
      house(p, 0.34, -0.26, 0.2, 0.18, 0.15, true);
      poly(p, [-0.09, -0.26, -0.09, -0.66, 0.09, -0.66, 0.09, -0.26], p.stone);
      poly(p, [-0.11, -0.66, 0, -0.98, 0.11, -0.66], p.roof);
      line(p, [0, -0.98, 0, -1.08]);
      const wall = [-0.5, 0.02, -0.5, -0.3, 0.5, -0.3, 0.5, 0.02];
      shaded(p, wall, p.stone, [0.2, -0.3, 0.5, -0.3, 0.5, 0.02, 0.2, 0.02], 0.045);
      crenels(p, -0.48, 0.48, -0.3, 0.085, 0.06);
      for (const x of [-0.5, 0.5]) roundTower(p, x, 0.02, 0.14, 0.42, 0.14);
      door(0, 0.02, 0.1, 0.14);
      break;
    }
    case "monastery": {
      groundShadow(p, 0.5, 0.64);
      shaded(p, [-0.62, 0.02, -0.62, -0.2, -0.3, -0.2, -0.3, 0.02], p.paper, [-0.46, -0.2, -0.3, -0.2, -0.3, 0.02, -0.46, 0.02], 0.04);
      poly(p, [-0.66, -0.2, -0.46, -0.34, -0.26, -0.2], p.roof);
      shaded(p, [-0.2, 0.02, -0.2, -0.36, 0.2, -0.36, 0.2, 0.02], p.paper, [0.04, -0.36, 0.2, -0.36, 0.2, 0.02, 0.04, 0.02], 0.04);
      poly(p, [-0.25, -0.36, 0, -0.62, 0.25, -0.36], p.roof);
      door(0, 0.02, 0.07, 0.1);
      shaded(p, [0.3, 0.02, 0.3, -0.7, 0.52, -0.7, 0.52, 0.02], p.stone, [0.41, -0.7, 0.52, -0.7, 0.52, 0.02, 0.41, 0.02], 0.04);
      poly(p, [0.27, -0.7, 0.41, -1.0, 0.55, -0.7], p.roof);
      poly(p, [0.37, -0.6, 0.37, -0.46, 0.45, -0.46, 0.45, -0.6], alpha(t.ink, 0.8), false);
      cross(0.41, -1.0, 0.16);
      break;
    }
    case "keep": {
      groundShadow(p, 0.4, 0.5);
      const body = [-0.3, 0.02, -0.3, -0.82, 0.3, -0.82, 0.3, 0.02];
      shaded(p, body, p.stone, [0.04, -0.82, 0.3, -0.82, 0.3, 0.02, 0.04, 0.02], 0.04);
      for (const y of [-0.2, -0.36, -0.52, -0.68]) line(p, [-0.28, y, 0.0, y], 0.35);
      crenels(p, -0.3, 0.3, -0.82, 0.08, 0.07);
      for (const x of [-0.3, 0.3]) {
        poly(p, [x - 0.07, -0.82, x - 0.07, -0.98, x + 0.07, -0.98, x + 0.07, -0.82], p.stone, true, 0.004);
        cone(p, x, -0.98, 0.09, -1.14);
      }
      flag(p, 0, -0.9, 0.24);
      poly(p, [-0.05, -0.62, -0.05, -0.46, 0.05, -0.46, 0.05, -0.62], alpha(t.ink, 0.8), false);
      door(0, 0.02, 0.09, 0.14);
      break;
    }
    case "fortress": {
      groundShadow(p, 0.55, 0.68);
      const keepBody = [-0.2, -0.2, -0.2, -0.78, 0.2, -0.78, 0.2, -0.2];
      shaded(p, keepBody, p.stone, [0.02, -0.78, 0.2, -0.78, 0.2, -0.2, 0.02, -0.2], 0.04);
      crenels(p, -0.2, 0.2, -0.78, 0.07, 0.06);
      flag(p, 0, -0.84, 0.28);
      for (const x of [-0.3, 0.3]) roundTower(p, x, -0.2, 0.14, 0.4, 0.16);
      const wall = [-0.52, 0.02, -0.52, -0.3, 0.52, -0.3, 0.52, 0.02];
      shaded(p, wall, p.stone, [0.2, -0.3, 0.52, -0.3, 0.52, 0.02, 0.2, 0.02], 0.045);
      crenels(p, -0.5, 0.5, -0.3, 0.08, 0.06);
      for (const x of [-0.52, 0.52]) roundTower(p, x, 0.04, 0.2, 0.56, 0.2);
      door(0, 0.02, 0.1, 0.14);
      line(p, [-0.08, -0.06, 0.08, -0.06], 0.5);
      break;
    }
    case "stockade": {
      groundShadow(p, 0.5, 0.6);
      for (const [x, s] of [[-0.14, 0.2], [0.1, 0.24], [0.3, 0.18]] as const) cone(p, x, -0.28, s, -0.28 - s * 1.5);
      for (let x = -0.4; x <= 0.36; x += 0.072) poly(p, [x, 0.04, x, -0.32, x + 0.036, -0.38, x + 0.072, -0.32, x + 0.072, 0.04], p.wood, true, 0.004);
      p.ctx.fillStyle = p.shade;
      p.ctx.fillRect(0.2, -0.38, 0.32, 0.42);
      for (const x of [-0.45, 0.4]) {
        poly(p, [x - 0.06, 0.04, x - 0.05, -0.56, x + 0.11, -0.56, x + 0.12, 0.04], p.wood, true, 0.004);
        poly(p, [x - 0.1, -0.56, x - 0.1, -0.62, x + 0.16, -0.62, x + 0.16, -0.56], p.wood, true, 0.004);
        poly(p, [x - 0.08, -0.62, x + 0.03, -0.78, x + 0.14, -0.62], p.roof);
      }
      flag(p, 0.03, -0.38, 0.22);
      door(-0.02, 0.04, 0.07, 0.12);
      break;
    }
    case "watchtower": {
      groundShadow(p, 0.2, 0.34);
      for (const [x0, x1] of [[-0.22, -0.14], [0.22, 0.14]] as const) line(p, [x0, 0.02, x1, -0.62], 1.2);
      line(p, [-0.2, -0.1, 0.17, -0.4], 0.6);
      line(p, [0.2, -0.1, -0.17, -0.4], 0.6);
      line(p, [-0.18, -0.32, 0.18, -0.32], 0.6);
      poly(p, [-0.26, -0.62, -0.26, -0.68, 0.26, -0.68, 0.26, -0.62], p.wood, true, 0.004);
      poly(p, [-0.18, -0.68, -0.18, -0.9, 0.18, -0.9, 0.18, -0.68], p.paper);
      p.ctx.fillStyle = p.shade;
      p.ctx.fillRect(0.02, -0.9, 0.16, 0.22);
      poly(p, [-0.24, -0.9, 0, -1.12, 0.24, -0.9], p.roof);
      poly(p, [-0.05, -0.84, -0.05, -0.74, 0.05, -0.74, 0.05, -0.84], alpha(t.ink, 0.8), false);
      line(p, [-0.26, -0.62, -0.26, -0.7], 0.6);
      line(p, [0.26, -0.62, 0.26, -0.7], 0.6);
      break;
    }
    case "gatehouse": {
      groundShadow(p, 0.5, 0.66);
      for (const [a, b] of [[-0.56, -0.24], [0.24, 0.56]] as const) {
        shaded(p, [a, 0.02, a, -0.3, b, -0.3, b, 0.02], p.stone, [(a + b) / 2, -0.3, b, -0.3, b, 0.02, (a + b) / 2, 0.02], 0.045);
        crenels(p, a, b, -0.3, 0.08, 0.06);
      }
      shaded(p, [-0.22, 0.02, -0.22, -0.46, 0.22, -0.46, 0.22, 0.02], p.stone, [0.04, -0.46, 0.22, -0.46, 0.22, 0.02, 0.04, 0.02], 0.04);
      for (const x of [-0.22, 0.22]) roundTower(p, x, 0.04, 0.18, 0.66, 0.2);
      door(0, 0.02, 0.13, 0.2);
      for (let x = -0.1; x <= 0.1; x += 0.05) line(p, [x, 0.02, x, -0.2], 0.4);
      line(p, [-0.12, -0.08, 0.12, -0.08], 0.4);
      line(p, [-0.12, -0.16, 0.12, -0.16], 0.4);
      flag(p, 0, -0.46, 0.2);
      break;
    }
    case "palace": {
      groundShadow(p, 0.55, 0.68);
      for (let i = 0; i < 2; i++) poly(p, [-0.6 - i * 0.03, 0.04 - i * 0.04, -0.6 - i * 0.03, 0.0 - i * 0.04, 0.6 + i * 0.03, 0.0 - i * 0.04, 0.6 + i * 0.03, 0.04 - i * 0.04], p.stone, true, 0.004);
      shaded(p, [-0.6, -0.08, -0.6, -0.34, 0.6, -0.34, 0.6, -0.08], p.paper, [0.2, -0.34, 0.6, -0.34, 0.6, -0.08, 0.2, -0.08], 0.045);
      shaded(p, [-0.26, -0.08, -0.26, -0.6, 0.26, -0.6, 0.26, -0.08], p.paper, [0.04, -0.6, 0.26, -0.6, 0.26, -0.08, 0.04, -0.08], 0.04);
      for (const x of [-0.18, -0.06, 0.06, 0.18]) line(p, [x, -0.08, x, -0.34], 0.7);
      door(0, -0.08, 0.06, 0.1);
      for (const x of [-0.46, 0.46]) {
        ctx.beginPath();
        ctx.arc(x, -0.34, 0.1, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = p.roof;
        ctx.fill();
        ctx.lineWidth = p.lw;
        ctx.stroke();
        line(p, [x, -0.44, x, -0.56], 0.7);
      }
      poly(p, [-0.2, -0.6, -0.2, -0.68, 0.2, -0.68, 0.2, -0.6], p.stone, true, 0.004);
      ctx.beginPath();
      ctx.arc(0, -0.68, 0.2, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = p.roof;
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [0, -0.88, 0, -1.08], 0.8);
      circle(p, 0, -0.9, 0.025, t.ink);
      break;
    }
    case "dungeon": {
      groundShadow(p, 0.4, 0.52);
      hill(0.58, 0.64);
      poly(p, [-0.24, 0.02, -0.24, -0.3, -0.12, -0.42, 0.12, -0.42, 0.24, -0.3, 0.24, 0.02], p.stone);
      door(0, 0.02, 0.15, 0.22);
      for (let x = -0.1; x <= 0.1; x += 0.05) line(p, [x, 0.02, x, -0.22], 0.4);
      line(p, [-0.14, -0.1, 0.14, -0.1], 0.4);
      line(p, [-0.14, -0.2, 0.14, -0.2], 0.4);
      for (const x of [-0.34, 0.34]) {
        line(p, [x, 0.02, x, -0.18], 1.2);
        circle(p, x, -0.22, 0.035, mix(t.roof, "#ffcc66", 0.5));
      }
      circle(p, -0.46, 0.04, 0.03, p.stone);
      circle(p, 0.5, 0.05, 0.025, p.stone);
      break;
    }
    case "grotto": {
      groundShadow(p, 0.4, 0.52);
      hill(0.58, 0.66);
      ctx.beginPath();
      ctx.moveTo(-0.22, 0.0);
      ctx.bezierCurveTo(-0.24, -0.38, 0.24, -0.38, 0.22, 0.0);
      ctx.closePath();
      ctx.fillStyle = alpha(t.ink, 0.9);
      ctx.fill();
      for (const x of [-0.12, -0.02, 0.1]) poly(p, [x - 0.03, -0.3, x, -0.2, x + 0.03, -0.3], p.paper, true, 0.004);
      ctx.beginPath();
      ctx.ellipse(0.0, 0.08, 0.34, 0.07, 0, 0, Math.PI * 2);
      ctx.fillStyle = alpha(t.river, 0.75);
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [-0.14, 0.08, -0.04, 0.06], 0.4);
      line(p, [0.04, 0.1, 0.16, 0.08], 0.4);
      circle(p, -0.46, 0.04, 0.03, p.stone);
      break;
    }
    case "graveyard": {
      groundShadow(p, 0.45, 0.6);
      for (let x = -0.6; x <= 0.6; x += 0.12) line(p, [x, 0.12, x, 0.04], 0.8);
      line(p, [-0.6, 0.07, 0.6, 0.07], 0.6);
      for (const [x, h] of [[-0.42, 0.2], [-0.16, 0.26], [0.1, 0.18], [0.36, 0.24]] as const) {
        ctx.beginPath();
        ctx.moveTo(x - 0.07, 0.0);
        ctx.lineTo(x - 0.07, -h);
        ctx.arc(x, -h, 0.07, Math.PI, 0);
        ctx.lineTo(x + 0.07, 0.0);
        ctx.closePath();
        ctx.fillStyle = p.stone;
        ctx.fill();
        ctx.lineWidth = p.lw;
        ctx.stroke();
        line(p, [x - 0.03, -h * 0.7, x + 0.03, -h * 0.7], 0.4);
      }
      cross(0.54, 0.0, 0.34);
      line(p, [-0.56, 0, -0.52, -0.3, -0.44, -0.42], 1);
      line(p, [-0.52, -0.3, -0.62, -0.4], 0.7);
      break;
    }
    case "battlefield": {
      groundShadow(p, 0.45, 0.6);
      for (const s of [-1, 1]) {
        line(p, [s * 0.4, 0.04, -s * 0.34, -0.7], 1.6);
        line(p, [s * 0.4 - 0.02, -0.04, s * 0.4 + 0.14, -0.12], 1.2);
        line(p, [s * 0.3, -0.05, s * 0.18, -0.16], 1.0);
      }
      for (const x of [-0.5, 0.5]) {
        line(p, [x, 0.04, x, -0.5]);
        poly(p, [x, -0.5, x + (x < 0 ? 0.2 : -0.2), -0.42, x, -0.34], p.roof, true, 0.004);
      }
      for (const [x, y] of [[-0.12, 0.08], [0.16, 0.1], [0, 0.04]] as const) circle(p, x, y, 0.025, p.stone);
      break;
    }
    default:
      break;
  }
}

function paintSymbol(kind: SymbolKind, p: Pen) {
  const { ctx, t } = p;
  switch (kind) {
    case "mountain":
      groundShadow(p, 0.4, 0.5);
      peak(p, 0, 0, 1);
      break;
    case "mountains":
      groundShadow(p, 0.5, 0.62);
      peak(p, -0.36, 0.0, 0.62);
      peak(p, 0.36, 0.0, 0.7);
      peak(p, 0, 0.03, 1);
      break;
    case "hill": {
      groundShadow(p, 0.4, 0.5);
      ctx.beginPath();
      ctx.moveTo(-0.55, 0);
      ctx.bezierCurveTo(-0.38, -0.6, 0.28, -0.64, 0.55, 0);
      ctx.closePath();
      ctx.fillStyle = p.paper;
      ctx.fill();
      const shade = () => {
        ctx.moveTo(0.02, -0.5);
        ctx.bezierCurveTo(0.3, -0.42, 0.45, -0.2, 0.55, 0);
        ctx.lineTo(0.1, 0);
        ctx.bezierCurveTo(0.14, -0.2, 0.1, -0.38, 0.02, -0.5);
      };
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      shade();
      ctx.fill();
      hatch(p, shade, [0, -0.5, 0.55, 0], -62, 0.05);
      ctx.lineWidth = p.lw;
      ctx.beginPath();
      ctx.moveTo(-0.55, 0);
      ctx.bezierCurveTo(-0.38, -0.6, 0.28, -0.64, 0.55, 0);
      ctx.stroke();
      line(p, [-0.5, 0, -0.45, -0.05, -0.4, 0], 0.7);
      line(p, [0.3, 0.01, 0.34, -0.04, 0.38, 0.01], 0.7);
      break;
    }
    case "volcano": {
      groundShadow(p, 0.4, 0.62);
      const cone = [-0.64, 0, -0.22, -0.62, 0.22, -0.62, 0.64, 0];
      poly(p, cone, p.paper, false, 0.02);
      const side = [0.0, -0.62, 0.22, -0.62, 0.64, 0, 0.05, 0];
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      clipPoly(p, side)();
      ctx.fill();
      hatch(p, clipPoly(p, side), boxOf(side), -62, 0.05);
      ctx.beginPath();
      ctx.ellipse(0, -0.62, 0.22, 0.05, 0, 0, Math.PI * 2);
      ctx.fillStyle = alpha(t.ink, 0.8);
      ctx.fill();
      ctx.lineWidth = p.lw * 1.4;
      ctx.strokeStyle = t.roof;
      ctx.beginPath();
      ctx.moveTo(0.04, -0.58);
      ctx.bezierCurveTo(0.12, -0.4, 0.04, -0.3, 0.14, -0.12);
      ctx.stroke();
      ctx.strokeStyle = t.ink;
      poly(p, cone, null);
      ctx.strokeStyle = alpha(t.ink, 0.6);
      for (const [x, y, r] of [[0.05, -0.76, 0.07], [-0.02, -0.9, 0.09], [0.08, -1.06, 0.11]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = t.ink;
      break;
    }
    case "tree": {
      groundShadow(p, 0.2, 0.36);
      poly(p, [-0.045, 0, -0.03, -0.3, 0.03, -0.3, 0.05, 0], p.wood);
      const blobs: [number, number, number][] = [[-0.2, -0.5, 0.22], [0.2, -0.5, 0.22], [0, -0.74, 0.27], [0, -0.46, 0.27]];
      for (const [x, y, r] of blobs) circle(p, x, y, r, t.leaf);
      for (const [x, y, r] of blobs) circle(p, x, y, r - p.lw * 0.6, t.leaf, false);
      const canopy = () => {
        for (const [x, y, r] of blobs) {
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
      };
      hatch(p, canopy, [0.05, -1, 0.5, -0.2], -60, 0.05, 0.4);
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      ctx.arc(0.2, -0.46, 0.2, -1, 1.2);
      ctx.fill();
      break;
    }
    case "pine": {
      groundShadow(p, 0.2, 0.36);
      poly(p, [-0.04, 0, -0.03, -0.18, 0.03, -0.18, 0.04, 0], p.wood);
      for (let i = 0; i < 4; i++) {
        const base = -0.14 - i * 0.21;
        const half = 0.34 - i * 0.07;
        const tier = [-half, base, -half * 0.45, base - 0.07, 0, base - 0.33, half * 0.45, base - 0.07, half, base];
        poly(p, tier, t.leaf);
        const side = [0, base - 0.33, half * 0.45, base - 0.07, half, base, 0, base - 0.02];
        ctx.fillStyle = p.shade;
        ctx.beginPath();
        clipPoly(p, side)();
        ctx.fill();
        hatch(p, clipPoly(p, side), boxOf(side), -62, 0.04, 0.45);
      }
      break;
    }
    case "palm": {
      groundShadow(p, 0.2, 0.34);
      const frond = mix(t.leaf, t.ink, 0.3);
      ctx.lineCap = "round";
      ctx.strokeStyle = t.ink;
      ctx.lineWidth = p.lw * 2.6;
      ctx.beginPath();
      ctx.moveTo(-0.03, 0);
      ctx.bezierCurveTo(-0.08, -0.3, 0.1, -0.55, 0.12, -0.76);
      ctx.stroke();
      ctx.strokeStyle = p.wood;
      ctx.lineWidth = p.lw * 1.6;
      ctx.stroke();
      ctx.strokeStyle = t.ink;
      const hub = { x: 0.12, y: -0.76 };
      for (const [dx, dy, bend] of [[-0.46, 0.04, -0.2], [-0.4, -0.22, -0.34], [-0.1, -0.38, -0.26], [0.3, -0.3, -0.2], [0.46, 0.0, -0.18], [0.18, 0.12, 0.1], [-0.2, 0.14, 0.1]] as const) {
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.quadraticCurveTo(hub.x + dx * 0.5, hub.y + dy * 0.5 + bend * 0.6, hub.x + dx, hub.y + dy + 0.12);
        ctx.strokeStyle = frond;
        ctx.lineWidth = p.lw * 2.4;
        ctx.stroke();
        ctx.strokeStyle = t.ink;
        ctx.lineWidth = p.lw * 0.6;
        ctx.stroke();
      }
      circle(p, 0.1, -0.72, 0.035, p.wood);
      circle(p, 0.15, -0.71, 0.035, p.wood);
      ctx.lineCap = "butt";
      break;
    }
    case "swamp": {
      ctx.strokeStyle = alpha(t.river, 0.9);
      ctx.lineWidth = p.lw * 1.2;
      for (const y of [0.02, -0.08]) {
        ctx.beginPath();
        ctx.moveTo(-0.5, y);
        ctx.bezierCurveTo(-0.3, y - 0.05, -0.2, y + 0.05, 0, y);
        ctx.bezierCurveTo(0.2, y - 0.05, 0.3, y + 0.05, 0.5, y);
        ctx.stroke();
      }
      ctx.strokeStyle = t.ink;
      for (const cx of [-0.28, -0.02, 0.26]) {
        for (let k = -1; k <= 1; k++) {
          const top = -0.42 - Math.abs(k) * 0.08 - ((cx * 7) % 0.06);
          line(p, [cx + k * 0.035, 0, cx + k * 0.05, top * 0.55, cx + k * 0.09, top], 0.8);
          if (k === 0) {
            ctx.beginPath();
            ctx.ellipse(cx + k * 0.09, top - 0.04, 0.02, 0.06, 0, 0, Math.PI * 2);
            ctx.fillStyle = p.wood;
            ctx.fill();
            ctx.stroke();
          }
        }
      }
      break;
    }
    case "dune": {
      for (const [x, y, w, h] of [[-0.22, -0.04, 0.42, 0.3], [0.2, 0.0, 0.4, 0.4]] as const) {
        ctx.beginPath();
        ctx.moveTo(x - w, y);
        ctx.bezierCurveTo(x - w * 0.5, y - h * 1.1, x + w * 0.1, y - h, x + w, y);
        ctx.closePath();
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.lineWidth = p.lw;
        ctx.stroke();
        const lee = () => {
          ctx.moveTo(x + w * 0.1, y - h * 0.8);
          ctx.bezierCurveTo(x + w * 0.35, y - h * 0.6, x + w * 0.7, y - h * 0.3, x + w, y);
          ctx.lineTo(x + w * 0.25, y);
          ctx.bezierCurveTo(x + w * 0.3, y - h * 0.3, x + w * 0.25, y - h * 0.6, x + w * 0.1, y - h * 0.8);
        };
        ctx.fillStyle = p.shade;
        ctx.beginPath();
        lee();
        ctx.fill();
        hatch(p, lee, [x, y - h, x + w, y], -20, 0.045, 0.45);
      }
      break;
    }
    case "village":
      groundShadow(p, 0.5, 0.6);
      house(p, -0.36, -0.02, 0.26, 0.17, 0.15);
      house(p, 0.36, -0.01, 0.26, 0.18, 0.14, true);
      house(p, 0, 0.04, 0.3, 0.2, 0.18, true);
      line(p, [-0.6, 0.06, -0.48, 0.05], 0.7);
      line(p, [0.5, 0.07, 0.6, 0.06], 0.7);
      break;
    case "town":
      groundShadow(p, 0.5, 0.62);
      house(p, -0.42, -0.1, 0.22, 0.16, 0.14);
      house(p, 0.42, -0.1, 0.22, 0.16, 0.14);
      poly(p, [-0.09, -0.12, -0.09, -0.46, 0.09, -0.46, 0.09, -0.12], p.stone);
      poly(p, [-0.11, -0.46, 0, -0.84, 0.11, -0.46], p.roof);
      line(p, [0, -0.84, 0, -0.96]);
      line(p, [-0.04, -0.92, 0.04, -0.92]);
      house(p, -0.25, 0.02, 0.26, 0.2, 0.17, true);
      house(p, 0.07, 0.05, 0.28, 0.22, 0.18);
      house(p, 0.42, 0.02, 0.24, 0.17, 0.15, true);
      break;
    case "city": {
      groundShadow(p, 0.55, 0.66);
      for (const [x, h] of [[-0.4, 0.26], [-0.2, 0.34], [0.2, 0.3], [0.42, 0.24]] as const) house(p, x, -0.2, 0.2, h * 0.5, 0.14);
      poly(p, [-0.12, -0.2, -0.12, -0.66, 0.12, -0.66, 0.12, -0.2], p.stone);
      poly(p, [-0.14, -0.66, 0, -1.04, 0.14, -0.66], p.roof);
      hatch(p, clipPoly(p, [0, -1.04, 0.14, -0.66, 0, -0.66]), [0, -1.04, 0.14, -0.66], -55, 0.035);
      line(p, [0, -1.04, 0, -1.14]);
      roundTower(p, -0.52, 0, 0.16, 0.5, 0.18);
      roundTower(p, 0.52, 0, 0.16, 0.5, 0.18);
      const wall = [-0.62, 0, -0.62, -0.26, 0.62, -0.26, 0.62, 0];
      shaded(p, wall, p.stone, [0.15, -0.26, 0.62, -0.26, 0.62, 0, 0.15, 0], 0.045);
      crenels(p, -0.6, 0.6, -0.26, 0.085, 0.06);
      ctx.beginPath();
      ctx.moveTo(-0.08, 0);
      ctx.lineTo(-0.08, -0.12);
      ctx.arc(0, -0.12, 0.08, Math.PI, 0);
      ctx.lineTo(0.08, 0);
      ctx.fillStyle = alpha(t.ink, 0.85);
      ctx.fill();
      break;
    }
    case "castle": {
      groundShadow(p, 0.5, 0.66);
      poly(p, [-0.2, -0.3, -0.2, -0.74, 0.2, -0.74, 0.2, -0.3], p.stone);
      hatch(p, clipPoly(p, [0.02, -0.74, 0.2, -0.74, 0.2, -0.3, 0.02, -0.3]), [0.02, -0.74, 0.2, -0.3], -60, 0.04);
      crenels(p, -0.2, 0.2, -0.74, 0.07, 0.06);
      poly(p, [-0.04, -0.56, -0.04, -0.46, 0.04, -0.46, 0.04, -0.56], alpha(t.ink, 0.75), false);
      flag(p, 0.0, -0.8, 0.26);
      roundTower(p, -0.46, -0.04, 0.2, 0.52, 0.22);
      roundTower(p, 0.46, -0.04, 0.2, 0.52, 0.22);
      const wall = [-0.5, 0.02, -0.5, -0.3, 0.5, -0.3, 0.5, 0.02];
      shaded(p, wall, p.stone, [0.18, -0.3, 0.5, -0.3, 0.5, 0.02, 0.18, 0.02], 0.045);
      crenels(p, -0.4, 0.4, -0.3, 0.075, 0.06);
      ctx.beginPath();
      ctx.moveTo(-0.09, 0.02);
      ctx.lineTo(-0.09, -0.12);
      ctx.arc(0, -0.12, 0.09, Math.PI, 0);
      ctx.lineTo(0.09, 0.02);
      ctx.fillStyle = alpha(t.ink, 0.85);
      ctx.fill();
      line(p, [-0.07, -0.04, 0.07, -0.04], 0.6);
      break;
    }
    case "fort": {
      groundShadow(p, 0.45, 0.58);
      const wall = [-0.42, 0, -0.42, -0.26, 0.42, -0.26, 0.42, 0];
      shaded(p, wall, p.stone, [0.12, -0.26, 0.42, -0.26, 0.42, 0, 0.12, 0], 0.045);
      crenels(p, -0.34, 0.34, -0.26, 0.075, 0.055);
      for (const x of [-0.42, 0.42]) {
        const l = x - 0.1;
        const r = x + 0.1;
        shaded(p, [l, 0.02, l, -0.46, r, -0.46, r, 0.02], p.stone, [x, -0.46, r, -0.46, r, 0.02, x, 0.02], 0.04);
        crenels(p, l, r, -0.46, 0.065, 0.055);
      }
      flag(p, 0.42, -0.52, 0.26);
      ctx.beginPath();
      ctx.moveTo(-0.08, 0);
      ctx.lineTo(-0.08, -0.1);
      ctx.arc(0, -0.1, 0.08, Math.PI, 0);
      ctx.lineTo(0.08, 0);
      ctx.fillStyle = alpha(t.ink, 0.85);
      ctx.fill();
      for (let x = -0.58; x <= 0.58; x += 0.065) poly(p, [x, 0.08, x, -0.02, x + 0.03, -0.07, x + 0.06, -0.02, x + 0.06, 0.08], p.wood, true, 0.004);
      break;
    }
    case "tower": {
      groundShadow(p, 0.2, 0.34);
      const body = [-0.2, 0.02, -0.14, -0.72, 0.14, -0.72, 0.2, 0.02];
      shaded(p, body, p.stone, [0.02, -0.72, 0.14, -0.72, 0.2, 0.02, 0.02, 0.02], 0.04);
      for (const y of [-0.14, -0.3, -0.46, -0.6]) line(p, [-0.18 + (y + 0.72) * -0.05, y, 0.0, y], 0.4);
      poly(p, [-0.22, -0.72, -0.22, -0.8, 0.22, -0.8, 0.22, -0.72], p.stone, true, 0.004);
      crenels(p, -0.22, 0.22, -0.8, 0.07, 0.05);
      poly(p, [-0.17, -0.84, 0, -1.12, 0.17, -0.84], p.roof);
      hatch(p, clipPoly(p, [0, -1.12, 0.17, -0.84, 0, -0.84]), [0, -1.12, 0.17, -0.84], -55, 0.035);
      poly(p, [-0.03, -0.55, -0.03, -0.4, 0.03, -0.4, 0.03, -0.55], alpha(t.ink, 0.8), false);
      ctx.beginPath();
      ctx.moveTo(-0.06, 0.02);
      ctx.lineTo(-0.06, -0.1);
      ctx.arc(0, -0.1, 0.06, Math.PI, 0);
      ctx.lineTo(0.06, 0.02);
      ctx.fillStyle = alpha(t.ink, 0.85);
      ctx.fill();
      break;
    }
    case "ruins": {
      groundShadow(p, 0.4, 0.55);
      shaded(p, [-0.52, 0, -0.52, -0.3, -0.42, -0.38, -0.36, -0.22, -0.28, -0.42, -0.2, -0.2, -0.2, 0], p.stone, [-0.28, -0.42, -0.2, -0.2, -0.2, 0, -0.3, 0], 0.045);
      shaded(p, [0.1, 0, 0.1, -0.5, 0.18, -0.55, 0.22, -0.38, 0.3, -0.6, 0.4, -0.32, 0.44, 0], p.stone, [0.3, -0.6, 0.4, -0.32, 0.44, 0, 0.3, 0], 0.045);
      ctx.lineWidth = p.lw;
      ctx.beginPath();
      ctx.moveTo(-0.14, 0);
      ctx.lineTo(-0.14, -0.22);
      ctx.arc(-0.02, -0.22, 0.12, Math.PI, Math.PI * 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.1, 0);
      ctx.lineTo(0.1, -0.24);
      ctx.stroke();
      for (const [x, y, s] of [[-0.12, 0.05, 0.05], [0.02, 0.06, 0.04], [0.5, 0.05, 0.045], [-0.58, 0.05, 0.04]] as const) poly(p, [x, y, x + s * 0.4, y - s, x + s * 1.3, y - s * 0.7, x + s * 1.5, y], p.stone, true, 0.006);
      line(p, [0.4, -0.32, 0.38, -0.2, 0.42, -0.1], 0.6, mix(t.leaf, t.ink, 0.5));
      break;
    }
    case "temple": {
      groundShadow(p, 0.5, 0.62);
      for (let i = 0; i < 3; i++) poly(p, [-0.5 - i * 0.04, 0.02 - i * 0.04, -0.5 - i * 0.04, -0.02 - i * 0.04 - 0.02, 0.5 + i * 0.04, -0.02 - i * 0.04 - 0.02, 0.5 + i * 0.04, 0.02 - i * 0.04], p.stone, true, 0.004);
      for (const x of [-0.36, -0.12, 0.12, 0.36]) {
        shaded(p, [x - 0.04, -0.12, x - 0.04, -0.5, x + 0.04, -0.5, x + 0.04, -0.12], p.paper, [x, -0.5, x + 0.04, -0.5, x + 0.04, -0.12, x, -0.12], 0.035);
      }
      poly(p, [-0.48, -0.5, -0.48, -0.58, 0.48, -0.58, 0.48, -0.5], p.stone, true, 0.004);
      poly(p, [-0.52, -0.58, 0, -0.86, 0.52, -0.58], p.paper);
      hatch(p, clipPoly(p, [0, -0.86, 0.52, -0.58, 0, -0.58]), [0, -0.86, 0.52, -0.58], -30, 0.04);
      circle(p, 0, -0.68, 0.04, alpha(t.ink, 0.6), false);
      break;
    }
    case "port": {
      ctx.strokeStyle = alpha(t.river, 0.9);
      ctx.lineWidth = p.lw * 1.2;
      for (const y of [0.1, 0.01]) {
        ctx.beginPath();
        ctx.moveTo(0.05, y);
        ctx.bezierCurveTo(0.2, y - 0.04, 0.35, y + 0.04, 0.6, y);
        ctx.stroke();
      }
      ctx.strokeStyle = t.ink;
      poly(p, [-0.62, -0.1, -0.62, -0.04, 0.1, -0.04, 0.1, -0.1], p.wood, true, 0.004);
      for (let x = -0.58; x <= 0.06; x += 0.12) line(p, [x, -0.04, x, 0.1], 0.8);
      line(p, [-0.55, -0.1, -0.55, -0.42, -0.2, -0.42], 1.1);
      line(p, [-0.2, -0.42, -0.2, -0.3], 0.7);
      poly(p, [-0.42, -0.2, -0.42, -0.1, -0.3, -0.1, -0.3, -0.2], p.wood, true, 0.004);
      ctx.beginPath();
      ctx.moveTo(0.22, -0.2);
      ctx.lineTo(0.6, -0.2);
      ctx.lineTo(0.5, -0.06);
      ctx.quadraticCurveTo(0.4, -0.03, 0.3, -0.06);
      ctx.closePath();
      ctx.fillStyle = p.wood;
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [0.4, -0.2, 0.4, -0.7]);
      poly(p, [0.4, -0.68, 0.4, -0.28, 0.2, -0.32], p.paper);
      poly(p, [0.42, -0.62, 0.42, -0.3, 0.56, -0.32], p.paper);
      break;
    }
    case "lighthouse": {
      groundShadow(p, 0.4, 0.5);
      poly(p, [-0.5, 0.04, -0.3, -0.08, -0.12, -0.12, 0.1, -0.1, 0.34, -0.06, 0.52, 0.04], p.stone);
      const left = (y: number) => -0.14 + ((y + 0.12) / -0.65) * 0.05;
      const right = (y: number) => -left(y);
      const body = [left(-0.1), -0.1, left(-0.76), -0.76, right(-0.76), -0.76, right(-0.1), -0.1];
      poly(p, body, p.paper);
      for (const [y0, y1] of [[-0.24, -0.38], [-0.52, -0.66]] as const) poly(p, [left(y0), y0, left(y1), y1, right(y1), y1, right(y0), y0], p.roof, false);
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      ctx.moveTo(0.02, -0.76);
      ctx.lineTo(right(-0.76), -0.76);
      ctx.lineTo(right(-0.1), -0.1);
      ctx.lineTo(0.02, -0.1);
      ctx.fill();
      poly(p, body, null);
      poly(p, [-0.18, -0.76, -0.18, -0.82, 0.18, -0.82, 0.18, -0.76], p.stone, true, 0.004);
      poly(p, [-0.09, -0.82, -0.09, -0.94, 0.09, -0.94, 0.09, -0.82], "#f6e3a8");
      poly(p, [-0.13, -0.94, 0, -1.08, 0.13, -0.94], p.roof);
      ctx.strokeStyle = alpha(t.ink, 0.5);
      for (const dy of [-0.06, 0.02]) line(p, [0.12, -0.88, 0.5, -0.88 + dy * 3], 0.5);
      for (const dy of [-0.06, 0.02]) line(p, [-0.12, -0.88, -0.5, -0.88 + dy * 3], 0.5);
      ctx.strokeStyle = t.ink;
      break;
    }
    case "mine": {
      groundShadow(p, 0.4, 0.55);
      ctx.beginPath();
      ctx.moveTo(-0.56, 0);
      ctx.bezierCurveTo(-0.4, -0.62, 0.3, -0.66, 0.56, 0);
      ctx.closePath();
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      poly(p, [-0.16, 0, -0.16, -0.3, 0.16, -0.3, 0.16, 0], alpha(t.ink, 0.88), false);
      poly(p, [-0.2, 0.01, -0.2, -0.34, -0.15, -0.34, -0.15, 0.01], p.wood, true, 0.004);
      poly(p, [0.15, 0.01, 0.15, -0.34, 0.2, -0.34, 0.2, 0.01], p.wood, true, 0.004);
      poly(p, [-0.23, -0.34, -0.23, -0.4, 0.23, -0.4, 0.23, -0.34], p.wood, true, 0.004);
      line(p, [-0.08, 0, -0.14, 0.12], 0.7);
      line(p, [0.08, 0, 0.14, 0.12], 0.7);
      poly(p, [0.3, 0.08, 0.3, 0.0, 0.46, 0.0, 0.44, 0.08], p.wood, true, 0.004);
      circle(p, 0.33, 0.1, 0.02, p.paper);
      circle(p, 0.43, 0.1, 0.02, p.paper);
      for (const [x, y] of [[0.5, -0.02], [0.56, 0.02], [-0.5, 0.04]] as const) circle(p, x, y, 0.025, p.stone);
      break;
    }
    case "cave": {
      groundShadow(p, 0.4, 0.52);
      ctx.beginPath();
      ctx.moveTo(-0.55, 0);
      ctx.bezierCurveTo(-0.45, -0.7, 0.45, -0.7, 0.55, 0);
      ctx.closePath();
      ctx.fillStyle = p.paper;
      ctx.fill();
      const side = () => {
        ctx.moveTo(0.1, -0.56);
        ctx.bezierCurveTo(0.35, -0.46, 0.5, -0.2, 0.55, 0);
        ctx.lineTo(0.2, 0);
        ctx.bezierCurveTo(0.26, -0.2, 0.22, -0.4, 0.1, -0.56);
      };
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      side();
      ctx.fill();
      hatch(p, side, [0.1, -0.56, 0.55, 0], -62, 0.045);
      ctx.lineWidth = p.lw;
      ctx.beginPath();
      ctx.moveTo(-0.55, 0);
      ctx.bezierCurveTo(-0.45, -0.7, 0.45, -0.7, 0.55, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.2, 0);
      ctx.bezierCurveTo(-0.22, -0.34, 0.22, -0.34, 0.2, 0);
      ctx.closePath();
      ctx.fillStyle = alpha(t.ink, 0.9);
      ctx.fill();
      ctx.stroke();
      circle(p, -0.3, 0.01, 0.06, p.stone);
      circle(p, 0.3, 0.03, 0.05, p.stone);
      circle(p, 0.38, 0.0, 0.035, p.stone);
      break;
    }
    case "camp": {
      groundShadow(p, 0.45, 0.58);
      for (const [x, s] of [[-0.38, 0.9], [0.38, 1]] as const) {
        poly(p, [x - 0.24 * s, 0.02, x, -0.46 * s, x + 0.24 * s, 0.02], p.paper);
        ctx.fillStyle = p.shade;
        ctx.beginPath();
        clipPoly(p, [x, -0.46 * s, x + 0.24 * s, 0.02, x, 0.02])();
        ctx.fill();
        poly(p, [x - 0.06, 0.02, x, -0.22 * s, x + 0.06, 0.02], alpha(t.ink, 0.7), false);
        line(p, [x, -0.46 * s, x, -0.58 * s]);
      }
      poly(p, [-0.17, 0.02, 0, -0.52, 0.17, 0.02], p.paper);
      poly(p, [-0.05, 0.02, 0, -0.18, 0.05, 0.02], alpha(t.ink, 0.7), false);
      line(p, [-0.12, 0.08, 0.12, 0.04], 1.3, p.wood);
      line(p, [-0.12, 0.04, 0.12, 0.08], 1.3, p.wood);
      poly(p, [-0.05, 0.05, 0, -0.1, 0.05, 0.05], t.roof, true, 0.004);
      ctx.strokeStyle = alpha(t.ink, 0.45);
      ctx.beginPath();
      ctx.moveTo(0, -0.12);
      ctx.bezierCurveTo(0.08, -0.25, -0.08, -0.35, 0.04, -0.5);
      ctx.stroke();
      ctx.strokeStyle = t.ink;
      break;
    }
    case "bridge": {
      ctx.strokeStyle = alpha(t.river, 0.9);
      ctx.lineWidth = p.lw * 1.2;
      for (const y of [0.06, -0.01]) {
        ctx.beginPath();
        ctx.moveTo(-0.5, y);
        ctx.bezierCurveTo(-0.25, y - 0.04, 0.25, y + 0.04, 0.5, y);
        ctx.stroke();
      }
      ctx.strokeStyle = t.ink;
      const deck = [-0.64, -0.16, -0.32, -0.34, 0.32, -0.34, 0.64, -0.16, 0.64, -0.04, -0.64, -0.04];
      shaded(p, deck, p.stone, [0.1, -0.34, 0.32, -0.34, 0.64, -0.16, 0.64, -0.04, 0.1, -0.04], 0.04);
      ctx.beginPath();
      ctx.moveTo(-0.26, -0.04);
      ctx.arc(0, -0.04, 0.26, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = mix(t.river, t.water, 0.3);
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [-0.62, -0.2, -0.32, -0.38, 0.32, -0.38, 0.62, -0.2], 0.8);
      for (const x of [-0.5, -0.3, 0, 0.3, 0.5]) line(p, [x, -0.34 + Math.abs(x) * 0.2, x, -0.4 + Math.abs(x) * 0.2], 0.7);
      break;
    }
    case "stones": {
      groundShadow(p, 0.45, 0.55);
      const stones: [number, number, number, number][] = [[-0.42, -0.04, 0.1, 0.32], [0.42, -0.04, 0.1, 0.3], [-0.22, -0.12, 0.11, 0.4], [0.22, -0.12, 0.11, 0.38], [0, -0.16, 0.12, 0.44], [-0.3, 0.04, 0.12, 0.34], [0.3, 0.04, 0.12, 0.3]];
      for (const [x, y, w, h] of stones) {
        shaded(p, [x - w, y, x - w * 0.8, y - h, x - w * 0.1, y - h - 0.04, x + w * 0.7, y - h + 0.02, x + w, y], p.stone, [x, y - h - 0.03, x + w * 0.7, y - h + 0.02, x + w, y, x, y], 0.035);
      }
      poly(p, [-0.26, -0.5, -0.26, -0.56, 0.1, -0.58, 0.1, -0.52], p.stone, true, 0.006);
      break;
    }
    case "windmill": {
      groundShadow(p, 0.3, 0.4);
      const body = [-0.22, 0.02, -0.13, -0.52, 0.13, -0.52, 0.22, 0.02];
      shaded(p, body, p.paper, [0.02, -0.52, 0.13, -0.52, 0.22, 0.02, 0.02, 0.02], 0.04);
      poly(p, [-0.17, -0.52, 0, -0.74, 0.17, -0.52], p.roof);
      poly(p, [-0.05, 0.02, -0.05, -0.14, 0.05, -0.14, 0.05, 0.02], alpha(t.ink, 0.8), false);
      ctx.save();
      ctx.translate(0, -0.56);
      ctx.rotate(0.45);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.lineWidth = p.lw;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -0.58);
        ctx.stroke();
        poly(p, [0.02, -0.14, 0.02, -0.56, 0.17, -0.56, 0.17, -0.14], alpha(p.paper, 0.8), true, 0.004);
        for (const y of [-0.26, -0.38, -0.5]) line(p, [0.02, y, 0.17, y], 0.35);
      }
      ctx.restore();
      circle(p, 0, -0.56, 0.035, p.wood);
      break;
    }
    case "ship": {
      ctx.strokeStyle = alpha(t.river, 0.9);
      ctx.lineWidth = p.lw * 1.2;
      for (const y of [0.1, 0.02]) {
        ctx.beginPath();
        ctx.moveTo(-0.55, y);
        ctx.bezierCurveTo(-0.3, y - 0.05, 0.3, y + 0.05, 0.55, y);
        ctx.stroke();
      }
      ctx.strokeStyle = t.ink;
      line(p, [-0.18, -0.2, -0.18, -0.98], 1.2);
      line(p, [0.2, -0.2, 0.2, -0.88], 1.2);
      for (const [mx, top, bottom, half] of [[-0.18, -0.92, -0.42, 0.27], [0.2, -0.82, -0.4, 0.22]] as const) {
        ctx.beginPath();
        ctx.moveTo(mx - half, top);
        ctx.quadraticCurveTo(mx, top + 0.12, mx + half, top);
        ctx.quadraticCurveTo(mx + half + 0.07, (top + bottom) / 2, mx + half - 0.02, bottom);
        ctx.quadraticCurveTo(mx, bottom + 0.1, mx - half + 0.02, bottom);
        ctx.quadraticCurveTo(mx - half - 0.05, (top + bottom) / 2, mx - half, top);
        ctx.closePath();
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.lineWidth = p.lw;
        ctx.stroke();
      }
      poly(p, [-0.18, -0.98, -0.18, -1.08, -0.04, -1.03], t.roof, true, 0.004);
      ctx.beginPath();
      ctx.moveTo(-0.58, -0.26);
      ctx.lineTo(0.56, -0.26);
      ctx.lineTo(0.44, -0.04);
      ctx.quadraticCurveTo(0, 0.08, -0.4, -0.04);
      ctx.closePath();
      ctx.fillStyle = p.wood;
      ctx.fill();
      ctx.lineWidth = p.lw;
      ctx.stroke();
      line(p, [-0.5, -0.17, 0.5, -0.17], 0.5);
      poly(p, [0.44, -0.26, 0.44, -0.38, 0.58, -0.36, 0.56, -0.26], p.wood, true, 0.004);
      break;
    }
    case "compass": {
      const cy = -0.5;
      circle(p, 0, cy, 0.5, alpha(p.paper, 0.55), false);
      ctx.lineWidth = p.lw;
      for (const r of [0.5, 0.45]) {
        ctx.beginPath();
        ctx.arc(0, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      const arm = (angle: number, long: number, wide: number) => {
        const a = angle - Math.PI / 2;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const tip = [dx * long, cy + dy * long];
        const l = [Math.cos(a - Math.PI / 2) * wide, cy + Math.sin(a - Math.PI / 2) * wide];
        const r = [Math.cos(a + Math.PI / 2) * wide, cy + Math.sin(a + Math.PI / 2) * wide];
        poly(p, [l[0], l[1], tip[0], tip[1], 0, cy], p.paper, true, 0.002);
        poly(p, [r[0], r[1], tip[0], tip[1], 0, cy], p.shade, true, 0.002);
        ctx.fillStyle = alpha(t.ink, 0.5);
        ctx.beginPath();
        ctx.moveTo(r[0], r[1]);
        ctx.lineTo(tip[0], tip[1]);
        ctx.lineTo(0, cy);
        ctx.fill();
      };
      for (let k = 0; k < 4; k++) arm(Math.PI / 4 + (k * Math.PI) / 2, 0.34, 0.06);
      for (let k = 0; k < 4; k++) arm((k * Math.PI) / 2, 0.62, 0.075);
      circle(p, 0, cy, 0.05, t.roof);
      ctx.fillStyle = t.ink;
      ctx.save();
      ctx.scale(0.01, 0.01);
      ctx.font = "700 17px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("N", 0, -114);
      ctx.restore();
      break;
    }
    default:
      paintMore(kind, p);
  }
}

// ---------------------------------------------------------------- sprites

const SCALE = 2;
const cache = new Map<string, HTMLCanvasElement>();
const STEP = Math.log(1.08);

/**
 * Draws a symbol with its base point at (x, y). `variant` (any number, e.g. from the symbol's id) gives each placed symbol
 * a slightly different hand and sometimes mirrors it.
 */
export function drawSymbol(ctx: CanvasRenderingContext2D, kind: SymbolKind, x: number, y: number, size: number, theme: MapTheme, variant = 0) {
  const bucket = Math.round(Math.log(Math.max(6, size)) / STEP);
  const drawn = Math.exp(bucket * STEP);
  const v = variant % 6;
  const key = `${kind}|${theme.id}|${bucket}|${v}`;
  let sprite = cache.get(key);
  if (!sprite) {
    if (cache.size > 900) cache.clear();
    const w = Math.ceil((SYMBOL_BOX.right - SYMBOL_BOX.left) * drawn * SCALE);
    const h = Math.ceil((SYMBOL_BOX.bottom - SYMBOL_BOX.top) * drawn * SCALE);
    sprite = document.createElement("canvas");
    sprite.width = w;
    sprite.height = h;
    const c = sprite.getContext("2d")!;
    const unit = drawn * SCALE;
    c.translate(-SYMBOL_BOX.left * unit, -SYMBOL_BOX.top * unit);
    if (v % 2 === 1 && kind !== "compass") c.scale(-1, 1);
    c.scale(unit, unit);
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = theme.ink;
    const paper = mix(theme.land, "#ffffff", 0.45);
    paintSymbol(kind, {
      ctx: c,
      t: theme,
      random: seeded(v * 977 + kind.length * 31 + 7),
      lw: Math.max(0.026, 1.15 / drawn),
      paper,
      stone: mix(paper, theme.ink, 0.14),
      roof: theme.roof,
      wood: mix(theme.ink, theme.land, 0.55),
      shade: alpha(theme.ink, 0.2),
    });
    cache.set(key, sprite);
  }
  const k = size / drawn;
  ctx.drawImage(sprite, x + SYMBOL_BOX.left * size, y + SYMBOL_BOX.top * size, sprite.width / SCALE * k, sprite.height / SCALE * k);
}
