import { describe, expect, it } from "vitest";
import { layoutRadial, type Size } from "./radial";

const viewport = { w: 1200, h: 800 };
const cards: Size[] = [
  { w: 150, h: 170 },
  { w: 190, h: 60 },
  { w: 210, h: 110 },
  { w: 190, h: 60 },
  { w: 210, h: 110 },
  { w: 160, h: 70 },
];

function rects(points: { x: number; y: number }[]) {
  return points.map((p, i) => ({ x: p.x - cards[i].w / 2, y: p.y - cards[i].h / 2, w: cards[i].w, h: cards[i].h }));
}

describe("layoutRadial", () => {
  it("keeps every card on screen and apart from the others", () => {
    for (const center of [{ x: 600, y: 400 }, { x: 40, y: 30 }, { x: 1180, y: 790 }, { x: 600, y: 20 }]) {
      const placed = rects(layoutRadial(center, cards, viewport));
      for (const r of placed) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(viewport.w);
        expect(r.y + r.h).toBeLessThanOrEqual(viewport.h);
      }
      placed.forEach((a, i) =>
        placed.slice(i + 1).forEach((b) => {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }),
      );
    }
  });

  it("opens toward the middle of the screen", () => {
    const [first] = layoutRadial({ x: 60, y: 400 }, cards, viewport);
    expect(first.x).toBeGreaterThan(60);
  });
});
