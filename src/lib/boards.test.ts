import { describe, expect, it } from "vitest";
import { boardLinks, edgePath, parseCanvas, parseMap } from "./boards";

describe("boards", () => {
  it("reads damaged files as empty boards and drops orphan edges", () => {
    expect(parseCanvas("not json").cards).toEqual([]);
    expect(parseMap(undefined).pins).toEqual([]);
    const canvas = parseCanvas(JSON.stringify({ cards: [{ id: "a", kind: "text", x: 1, y: 2 }, { id: "b" }], edges: [{ id: "e1", from: "a", to: "b" }, { id: "e2", from: "a", to: "zzz" }, { id: "e3", from: "a", to: "a" }] }));
    expect(canvas.cards).toHaveLength(2);
    expect(canvas.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("clamps pins to the image and keeps their pictures", () => {
    const map = parseMap(JSON.stringify({ image: "m.png", pins: [{ id: "p", x: 3, y: -1, title: "Port", images: ["a.png", 7, "b.jpg"] }, { id: "q" }] }));
    expect(map.pins[0]).toMatchObject({ x: 1, y: 0, title: "Port", images: ["a.png", "b.jpg"] });
    expect(map.pins[1].images).toBeUndefined();
  });

  it("collects the pages a board points at", () => {
    const canvas = JSON.stringify({ cards: [{ id: "a", kind: "page", target: "Elena Marsh" }, { id: "b", kind: "text", text: "see [[The Harbour|port]]" }] });
    expect(boardLinks("canvas", canvas).sort()).toEqual(["Elena Marsh", "The Harbour"]);
    expect(boardLinks("map", JSON.stringify({ pins: [{ id: "p", target: "Old Mill" }, { id: "q" }] }))).toEqual(["Old Mill"]);
  });

  it("joins the facing sides of two cards", () => {
    const right = edgePath({ x: 0, y: 0, w: 100, h: 100 }, { x: 300, y: 0, w: 100, h: 100 });
    expect(right.d.startsWith("M 100 50")).toBe(true);
    expect(right.end).toEqual({ x: 300, y: 50 });
    const below = edgePath({ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 300, w: 100, h: 100 });
    expect(below.end).toEqual({ x: 50, y: 300 });
  });
});
