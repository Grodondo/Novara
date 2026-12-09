import { describe, expect, it } from "vitest";
import { applyPositions, layoutOverview, moveNodes, neighbours, overviewEdges } from "./overview";
import type { Character, TreeNode } from "./types";

const doc = (path: string): TreeNode => ({ path, name: `${path.split("/").pop()}.html`, title: path.split("/").pop()!, kind: "document" });
const folder = (path: string, children: TreeNode[]): TreeNode => ({ path, name: path.split("/").pop()!, title: path.split("/").pop()!, kind: "folder", children });
const card = (path: string): TreeNode => ({ path, name: "Character card.character.json", title: "Character card", kind: "character" });
const character = (id: string, name: string) => ({ id, name, aliases: [], role: "", age: "", summary: "", appearance: "", personality: "", backstory: "", notes: "", color: "#fff", highlight: true, gallery: [], fields: [] }) as Character;

const tree: TreeNode[] = [
  folder("Manuscript", [folder("Manuscript/One", [doc("Manuscript/One/A"), doc("Manuscript/One/B")]), folder("Manuscript/Two", [doc("Manuscript/Two/C")])]),
  folder("Characters", [folder("Characters/Elena", [card("Characters/Elena/Character card")]), folder("Characters/Voss", [card("Characters/Voss/Character card")])]),
  folder("Places", [doc("Places/Harbour"), folder("Places/Coast", [{ path: "Places/Coast/Map", name: "Map.map.json", title: "Map", kind: "map" }])]),
  folder("Notes", [doc("Notes/Plot"), { path: "Notes/Board", name: "Board.canvas.json", title: "Board", kind: "canvas" }]),
  folder("Research", [doc("Research/Salt")]),
];
const characters = [character("Characters/Elena/Character card", "Elena"), character("Characters/Voss/Character card", "Voss")];

describe("overview layout", () => {
  const { nodes, bands } = layoutOverview(tree, characters);

  it("has a card for each thing in the book, grouped in bands from top to bottom", () => {
    expect(nodes.filter((n) => n.kind === "character").map((n) => n.title)).toEqual(["Elena", "Voss"]);
    expect(nodes.filter((n) => n.kind === "scene")).toHaveLength(3);
    expect(nodes.filter((n) => n.kind === "chapter").map((n) => n.title)).toEqual(["One", "Two"]);
    expect(nodes.find((n) => n.kind === "map")?.title).toBe("Coast");
    expect(nodes.find((n) => n.kind === "canvas")?.title).toBe("Board");
    expect(bands.map((b) => b.section)).toEqual(["characters", "manuscript", "places", "notes", "research"]);
    expect(bands.map((b) => b.y)).toEqual([...bands.map((b) => b.y)].sort((a, b) => a - b));
  });

  it("never overlaps two cards", () => {
    for (const a of nodes) {
      for (const b of nodes) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.id} / ${b.id}`).toBe(true);
      }
    }
  });

  it("puts a chapter's scenes under it, in order, and moves them together", () => {
    const head = nodes.find((n) => n.id === "Manuscript/One")!;
    const [a, b] = ["Manuscript/One/A", "Manuscript/One/B"].map((id) => nodes.find((n) => n.id === id)!);
    expect(a.x).toBe(head.x);
    expect(a.y).toBeGreaterThan(head.y);
    expect(b.y).toBeGreaterThan(a.y);
    const moved = moveNodes(nodes, head.id, 50, -20);
    expect(Object.keys(moved).sort()).toEqual(["Manuscript/One", "Manuscript/One/A", "Manuscript/One/B"]);
    expect(moved["Manuscript/One/A"]).toEqual({ x: a.x + 50, y: a.y - 20 });
  });

  it("keeps the writer's own positions and still places new cards automatically", () => {
    const placed = applyPositions({ nodes, bands }, { "Notes/Plot": { x: 999, y: 888 } });
    expect(placed.find((n) => n.id === "Notes/Plot")).toMatchObject({ x: 999, y: 888 });
    expect(placed.find((n) => n.id === "Research/Salt")).toEqual(nodes.find((n) => n.id === "Research/Salt"));
  });
});

describe("overview edges", () => {
  const visible = new Set(["a", "b", "c"]);
  it("joins linked cards, adds appearances, and skips unknown or duplicate pairs", () => {
    const edges = overviewEdges(visible, new Map([["a", ["b", "zzz"]], ["b", ["a"]]]), new Map([["a", ["b", "c"]]]));
    expect(edges.map((e) => `${e.kind}:${e.from}>${e.to}`)).toEqual(["link:a>b", "appears:a>c"]);
    expect([...neighbours(edges, "a")].sort()).toEqual(["a", "b", "c"]);
    expect([...neighbours(edges, "c")].sort()).toEqual(["a", "c"]);
  });
});
