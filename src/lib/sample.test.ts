// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { parseCanvas, parseMap } from "./boards";
import { buildLinkIndex } from "./links";
import { buildTree, emptyCharacter } from "./project";
import { sampleFiles } from "./sample";
import { collect } from "./tree";
import type { Character } from "./types";
import type { ScanEntry } from "./api";

function toEntries(paths: string[]): ScanEntry[] {
  const root: ScanEntry = { name: "", is_dir: true, children: [] };
  for (const path of paths) {
    const parts = path.split("/");
    let dir = root;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      let next = dir.children.find((c) => c.name === part);
      if (!next) dir.children.push((next = { name: part, is_dir: !last, children: [] }));
      dir = next;
    });
  }
  return root.children;
}

describe("sample book", () => {
  const files = sampleFiles(new Date("2026-12-09T10:00:00Z"));
  const tree = buildTree(toEntries(files.map((f) => f.path)));
  const text = (path: string) => files.find((f) => f.path === path)?.text ?? "";
  const characters = collect(tree, "character").map((n) => ({ ...emptyCharacter(n.path, n.title), ...(JSON.parse(text(n.path)) as Partial<Character>), id: n.path }));
  const docs = Object.fromEntries(collect(tree, "document").map((n) => [n.path, text(n.path)]));
  const boards = Object.fromEntries([...collect(tree, "canvas"), ...collect(tree, "map")].map((n) => [n.path, text(n.path)]));
  const index = buildLinkIndex({ tree, docs, characters, boards });

  it("has the pieces a writer expects", () => {
    expect(characters.length).toBeGreaterThanOrEqual(6);
    expect(collect(tree, "document").length).toBeGreaterThan(15);
    expect(collect(tree, "canvas")).toHaveLength(1);
    expect(collect(tree, "map")).toHaveLength(1);
  });

  it("links every [[link]], pin and card to something that exists", () => {
    expect([...index.unresolved.values()].map((u) => u.target)).toEqual([]);
  });

  it("keeps the map and canvas readable", () => {
    const map = parseMap(boards["Places/Map of the Salt Coast/Map.map.json"]);
    expect(map.pins.length).toBeGreaterThanOrEqual(5);
    expect(files.some((f) => f.path === `Places/Map of the Salt Coast/${map.image}`)).toBe(true);
    const canvas = parseCanvas(boards["Notes/Story board.canvas.json"]);
    expect(canvas.cards.length).toBeGreaterThan(5);
    expect(canvas.edges.length).toBeGreaterThan(4);
  });
});
