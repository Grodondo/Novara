import { describe, expect, it } from "vitest";
import { generateLand, LAND_PRESETS } from "./mapGenerate";

describe("land generator", () => {
  it("makes the same land from the same seed, and different land from another", () => {
    expect(generateLand(2000, 1300, "continent", 5)).toEqual(generateLand(2000, 1300, "continent", 5));
    expect(generateLand(2000, 1300, "continent", 5)).not.toEqual(generateLand(2000, 1300, "continent", 6));
  });

  it.each(LAND_PRESETS.map((p) => p.id))("keeps %s inside the page", (preset) => {
    const land = generateLand(2000, 1300, preset, 11);
    expect(land.length).toBeGreaterThan(3);
    for (const stroke of land) {
      expect(stroke.fill).toBe(true);
      expect(stroke.pts.length).toBeGreaterThanOrEqual(36 * 2);
      for (let i = 0; i < stroke.pts.length; i += 2) {
        expect(stroke.pts[i]).toBeGreaterThan(-200);
        expect(stroke.pts[i]).toBeLessThan(2200);
        expect(stroke.pts[i + 1]).toBeGreaterThan(-200);
        expect(stroke.pts[i + 1]).toBeLessThan(1500);
      }
    }
  });
});
