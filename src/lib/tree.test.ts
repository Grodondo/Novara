import { describe, expect, it } from "vitest";
import { cardOf, kindOf, planMove, rebase, sanitizeName, titleOf, totalsByPath, uniqueFileName, uniqueTitle } from "./tree";
import type { TreeNode } from "./types";

const doc = (path: string): TreeNode => ({ path, name: path.split("/").pop()! + ".html", title: path, kind: "document" });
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

describe("tree helpers", () => {
  it("recognises documents, cards and images by file name", () => {
    expect(kindOf("Scene.html", false)).toBe("document");
    expect(kindOf("Character card.character.json", false)).toBe("character");
    expect(kindOf("Portrait.PNG", false)).toBe("image");
    expect(kindOf("notes.txt", false)).toBeNull();
    expect(titleOf("Scene.html", "document")).toBe("Scene");
    expect(titleOf("Portrait.png", "image")).toBe("Portrait.png");
  });

  it("finds a character folder's card and avoids file name clashes", () => {
    const folderNode = folder("Characters/Elena", [{ path: "Characters/Elena/Character card", name: "Character card.character.json", title: "Character card", kind: "character" }]);
    expect(cardOf(folderNode)?.name).toBe("Character card.character.json");
    expect(uniqueFileName([{ ...doc("x"), name: "Portrait.png" }], "portrait.PNG")).toBe("portrait 2.PNG");
    expect(uniqueFileName([], "a.png")).toBe("a.png");
  });
});

describe("planMove", () => {
  it("reorders within the same folder", () => {
    const plan = planMove(tree(), "Manuscript/Ch1/s2", "Manuscript/Ch1/s1", "before");
    expect(plan).toEqual({ destFolder: "Manuscript/Ch1", order: ["s2.html", "s1.html"] });
  });

  it("moves into another folder", () => {
    const plan = planMove(tree(), "Notes/n1", "Manuscript/Ch2", "inside");
    expect(plan).toEqual({ destFolder: "Manuscript/Ch2", order: ["n1.html"] });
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
    expect(rebase("A/B/c.html", "A/B", "A/X")).toBe("A/X/c.html");
    expect(rebase("A/Bb/c.html", "A/B", "A/X")).toBe("A/Bb/c.html");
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
