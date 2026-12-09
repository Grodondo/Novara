import { describe, expect, it } from "vitest";
import { planMove, rebase, sanitizeName, totalsByPath, uniqueTitle } from "./tree";
import type { TreeNode } from "./types";

const doc = (path: string): TreeNode => ({ path, name: path.split("/").pop()! + ".md", title: path, kind: "document" });
const folder = (path: string, children: TreeNode[] = []): TreeNode => ({
  path,
  name: path.split("/").pop()!,
  title: path.split("/").pop()!,
  kind: "folder",
  children,
});

const tree = (): TreeNode[] => [
  folder("Manuscript", [folder("Manuscript/Ch1", [doc("Manuscript/Ch1/s1"), doc("Manuscript/Ch1/s2")]), folder("Manuscript/Ch2")]),
  folder("Notes", [doc("Notes/n1")]),
];

describe("planMove", () => {
  it("reorders within the same folder", () => {
    const plan = planMove(tree(), "Manuscript/Ch1/s2", "Manuscript/Ch1/s1", "before");
    expect(plan).toEqual({ destFolder: "Manuscript/Ch1", order: ["s2.md", "s1.md"] });
  });

  it("moves into another folder", () => {
    const plan = planMove(tree(), "Notes/n1", "Manuscript/Ch2", "inside");
    expect(plan).toEqual({ destFolder: "Manuscript/Ch2", order: ["n1.md"] });
  });

  it("refuses invalid drops", () => {
    expect(planMove(tree(), "Manuscript", "Notes", "inside")).toBeNull();
    expect(planMove(tree(), "Manuscript/Ch1", "Manuscript/Ch1/s1", "after")).toBeNull();
    expect(planMove(tree(), "Notes/n1", "Manuscript/Ch1/s1", "inside")).toBeNull();
    expect(planMove(tree(), "Notes/n1", "Notes", "before")).toBeNull();
  });

  it("refuses a move that would clash with an existing name", () => {
    const t = tree();
    t[1].children!.push(doc("Notes/s1"));
    expect(planMove(t, "Notes/s1", "Manuscript/Ch1", "inside")).toBeNull();
  });
});

describe("helpers", () => {
  it("rebases paths under a renamed folder", () => {
    expect(rebase("A/B/c.md", "A/B", "A/X")).toBe("A/X/c.md");
    expect(rebase("A/Bb/c.md", "A/B", "A/X")).toBe("A/Bb/c.md");
  });

  it("creates unique titles and sanitizes names", () => {
    const siblings = [doc("N/New document")];
    expect(uniqueTitle(siblings, "New document", "document")).toBe("New document 2");
    expect(sanitizeName('  Mr. X: "the spy"? ')).toBe("Mr. X the spy");
  });

  it("sums words per folder", () => {
    const totals = totalsByPath(tree(), { "Manuscript/Ch1/s1": 10, "Manuscript/Ch1/s2": 5, "Notes/n1": 3 });
    expect(totals.get("Manuscript")).toBe(15);
    expect(totals.get("Manuscript/Ch2")).toBe(0);
  });
});
