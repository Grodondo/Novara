// @vitest-environment happy-dom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCanvas, parseMap } from "./boards";
import { buildLinkIndex } from "./links";
import { buildTree, emptyCharacter } from "./project";
import { SAMPLE_FOLDER, sampleFiles } from "./sample";
import { collect } from "./tree";
import type { Character } from "./types";
import type { ScanEntry } from "./api";

function toEntries(paths: string[]): ScanEntry[] {
  const root: ScanEntry = { name: "", is_dir: true, children: [] };
  // Like the real folder scan, leave out hidden files (the cover, for one).
  for (const path of paths.filter((p) => !p.split("/").some((part) => part.startsWith(".")))) {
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
  const files = sampleFiles();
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

  it("keeps the board files readable", () => {
    const map = parseMap(boards["Places/Map of the Salt Coast/Map.map.json"]);
    expect(map.pins.length).toBeGreaterThanOrEqual(5);
    expect(files.some((f) => f.path === `Places/Map of the Salt Coast/${map.image}`)).toBe(true);
    const canvas = parseCanvas(boards["Notes/Story board.canvas.json"]);
    expect(canvas.cards.length).toBeGreaterThan(5);
    expect(canvas.edges.length).toBeGreaterThan(4);
  });

  it("matches the copy kept in samples/ (run `npm run sample` after changing the sample)", () => {
    const stale = files.filter((f) => {
      const onDisk = join(process.cwd(), "samples", SAMPLE_FOLDER, ...f.path.split("/"));
      return !existsSync(onDisk) || readFileSync(onDisk, "utf8").replace(/\r\n/g, "\n") !== f.text.replace(/\r\n/g, "\n");
    });
    expect(stale.map((f) => f.path)).toEqual([]);
  });
});
