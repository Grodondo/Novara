import { describe, expect, it } from "vitest";
import { layoutPages, type BlockBox, type PageGeometry } from "./pagination";

const geo: PageGeometry = { sheet: 1000, gap: 20, margin: 100 };

/** n blocks of equal height stacked from y = 100 (the top margin). */
const stack = (n: number, height: number, start = 100): BlockBox[] =>
  Array.from({ length: n }, (_, i) => ({ top: start + i * height, bottom: start + (i + 1) * height, collapse: 0 }));

describe("layoutPages", () => {
  it("keeps a short document on one page", () => {
    const layout = layoutPages(stack(5, 100), geo);
    expect(layout.pages).toBe(1);
    expect(layout.breaks).toEqual({});
  });

  it("moves a block that would cross the page end to the next sheet", () => {
    // Content area is 100..900: blocks 0-7 fit, block 8 would end at 1000.
    const layout = layoutPages(stack(9, 100), geo);
    expect(layout.breaks).toEqual({ 8: 220 });
    expect(layout.pages).toBe(2);
  });

  it("repeats for every sheet", () => {
    const layout = layoutPages(stack(20, 100), geo);
    expect(Object.keys(layout.breaks)).toEqual(["8", "16"]);
    expect(layout.pages).toBe(3);
    expect(layout.labels).toHaveLength(3);
  });

  it("lets a block taller than a whole sheet flow on instead of looping", () => {
    const blocks: BlockBox[] = [
      { top: 100, bottom: 200, collapse: 0 },
      { top: 200, bottom: 1300, collapse: 0 },
      { top: 1300, bottom: 1400, collapse: 0 },
    ];
    const layout = layoutPages(blocks, geo);
    expect(layout.breaks[1]).toBeUndefined();
    expect(layout.breaks[2]).toBeUndefined();
    expect(layout.pages).toBe(2);
  });

  it("accounts for the margin a spacer adds", () => {
    const blocks = stack(9, 100).map((b) => ({ ...b, collapse: 8 }));
    const layout = layoutPages(blocks, geo);
    expect(layout.breaks[8]).toBe(212);
  });
});
