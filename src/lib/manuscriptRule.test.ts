import { describe, expect, it } from "vitest";
import { inManuscript, onlyWritten, planMove } from "./tree";
import type { TreeNode } from "./types";

const doc = (path: string): TreeNode => ({ path, name: path.split("/").pop()!, title: "d", kind: "document" });
const folder = (path: string, children: TreeNode[] = []): TreeNode => ({ path, name: path.split("/").pop()!, title: "f", kind: "folder", children });

const tree = [
  folder("Manuscript", [folder("Manuscript/Ch", [doc("Manuscript/Ch/a.html")])]),
  folder("Characters", [folder("Characters/Elena", [{ path: "Characters/Elena/card.character.json", name: "card.character.json", title: "c", kind: "character" }]), folder("Characters/Notes", [doc("Characters/Notes/n.html")])]),
];

describe("the Manuscript only holds written pages", () => {
  it("knows what counts as written", () => {
    expect(inManuscript("Manuscript/Ch")).toBe(true);
    expect(inManuscript("Manuscripts")).toBe(false);
    expect(onlyWritten(tree[0])).toBe(true);
    expect(onlyWritten(tree[1].children![0])).toBe(false);
  });

  it("refuses to drop characters into it, but accepts plain folders and documents", () => {
    expect(planMove(tree, "Characters/Elena", "Manuscript/Ch", "inside")).toBeNull();
    expect(planMove(tree, "Characters/Notes", "Manuscript/Ch", "inside")).not.toBeNull();
  });
});
