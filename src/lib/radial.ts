export interface Point {
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MARGIN = 14;
const GAP = 10;
const CENTER_CLEARANCE = 54;

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x && a.y < b.y + b.h + GAP && a.y + a.h + GAP > b.y;

const inside = (r: Rect, viewport: Size) =>
  r.x >= MARGIN && r.y >= MARGIN && r.x + r.w <= viewport.w - MARGIN && r.y + r.h <= viewport.h - MARGIN;

const touchesCenter = (r: Rect, center: Point) => {
  const nx = Math.max(r.x, Math.min(center.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(center.y, r.y + r.h));
  return Math.hypot(nx - center.x, ny - center.y) < CENTER_CLEARANCE;
};

/**
 * Places cards in a fan around `center`, opening toward the middle of the viewport so nothing
 * leaves the screen. Returns each card's centre, in the same order as `sizes` (most important first).
 */
export function layoutRadial(center: Point, sizes: Size[], viewport: Size, radius = 175): Point[] {
  const toward = Math.atan2(viewport.h / 2 - center.y, viewport.w / 2 - center.x);
  const rings = [1, 1.3, 1.6, 1.9, 2.25, 2.65].map((k) => radius * k);

  const slots: Point[] = [];
  const preference = new Map<Point, number>();
  rings.forEach((r, ring) => {
    for (let k = 0; k < 48; k++) {
      const angle = (k * Math.PI) / 24;
      let diff = Math.abs(angle - toward) % (2 * Math.PI);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      const slot = { x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) };
      slots.push(slot);
      preference.set(slot, ring * 10 + diff);
    }
  });
  slots.sort((a, b) => preference.get(a)! - preference.get(b)!);

  const placed: Rect[] = [];
  return sizes.map((size) => {
    const rectAt = (p: Point): Rect => ({ x: p.x - size.w / 2, y: p.y - size.h / 2, w: size.w, h: size.h });
    const fit = slots.find((slot) => {
      const r = rectAt(slot);
      return inside(r, viewport) && !touchesCenter(r, center) && !placed.some((p) => overlaps(r, p));
    });
    // Crowded screens: keep the card visible even if it has to sit close to another.
    const point = fit ?? {
      x: Math.min(viewport.w - MARGIN - size.w / 2, Math.max(MARGIN + size.w / 2, center.x + radius * Math.cos(toward))),
      y: Math.min(viewport.h - MARGIN - size.h / 2, Math.max(MARGIN + size.h / 2, center.y + radius * Math.sin(toward))),
    };
    placed.push(rectAt(point));
    return point;
  });
}
