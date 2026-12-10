import { describe, expect, it } from "vitest";
import { parseMap } from "./boards";
import { emptyDrawing, moveItem, parseDrawing, pickAt, removeItem, thin } from "./mapDraw";

describe("drawn maps", () => {
  it("repairs a damaged drawing instead of failing", () => {
    const d = parseDrawing({ width: 99999, land: [{ r: -3, pts: [1, 2, 3] }], symbols: [{ id: "a", kind: "dragon", x: "no" }], paths: [{ kind: "road", pts: [0, 0, 5, 5] }] })!;
    expect(d.width).toBe(6000);
    expect(d.land[0]).toEqual({ r: 1, pts: [1, 2] });
    expect(d.symbols[0]).toMatchObject({ id: "a", kind: "tree", x: 0 });
    expect(d.paths[0].id).toBeTruthy();
  });

  it("reads maps saved before land had modes and roughness", () => {
    const d = parseDrawing({ rugged: true, land: [{ r: 30, pts: [0, 0] }, { r: 30, erase: true, pts: [5, 5] }] })!;
    expect(d.land[0]).toEqual({ r: 30, pts: [0, 0] });
    expect(d.land[1]).toMatchObject({ mode: "lower" });
    expect(d.style.shallows).toBe(1);
  });

  it("keeps roughness, modes and filled shapes", () => {
    const d = parseDrawing({ land: [{ r: 1, fill: true, rough: 9, pts: [0, 0, 10, 0, 10, 10] }, { r: 20, mode: "smooth", pts: [1, 1] }] })!;
    expect(d.land[0]).toMatchObject({ fill: true, rough: 2 });
    expect(d.land[1].mode).toBe("smooth");
  });

  it("is only present on maps that were drawn", () => {
    expect(parseMap(JSON.stringify({ image: "a.png", pins: [] })).drawing).toBeUndefined();
    const drawn = emptyDrawing("small", "ink");
    expect(parseMap(JSON.stringify({ image: "Map.png", pins: [], drawing: drawn })).drawing).toEqual(drawn);
  });

  it("thins a long drag but keeps both ends", () => {
    const pts = Array.from({ length: 200 }, (_, i) => (i % 2 === 0 ? i / 2 : 0));
    const thinned = thin(pts, 10);
    expect(thinned.length).toBeLessThan(pts.length / 4);
    expect(thinned.slice(0, 2)).toEqual([0, 0]);
    expect(thinned.slice(-2)).toEqual(pts.slice(-2));
  });

  it("picks labels over symbols over paths, and moves and removes them", () => {
    const d = {
      ...emptyDrawing(),
      symbols: [{ id: "s", kind: "tree" as const, x: 100, y: 100, size: 40 }],
      labels: [{ id: "l", text: "Harbour", x: 100, y: 80, size: 30, style: "place" as const, rotation: 0, curve: 0 }],
      paths: [{ id: "p", kind: "road" as const, width: 3, pts: [0, 300, 400, 300] }],
    };
    expect(pickAt(d, 100, 80)).toEqual({ type: "label", id: "l" });
    expect(pickAt(d, 100, 102)).toEqual({ type: "symbol", id: "s" });
    expect(pickAt(d, 200, 303)).toEqual({ type: "path", id: "p" });
    expect(pickAt(d, 600, 600)).toBeNull();
    expect(moveItem(d, { type: "path", id: "p" }, 5, 10).paths[0].pts).toEqual([5, 310, 405, 310]);
    expect(removeItem(d, { type: "symbol", id: "s" }).symbols).toHaveLength(0);
  });
});
