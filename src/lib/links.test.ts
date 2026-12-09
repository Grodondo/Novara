import { describe, expect, it } from "vitest";
import { buildGraph, buildLinkIndex, excerptAround, extractHeadings, extractLinks, extractTags, filterGraph, localGraph, sectionOf, unlinkedMentions } from "./links";
import type { Character, TreeNode } from "./types";

const doc = (path: string): TreeNode => ({ path, name: path.split("/").pop()! + ".html", title: path.split("/").pop()!, kind: "document" });
const folder = (path: string, children: TreeNode[]): TreeNode => ({ path, name: path, title: path.split("/").pop()!, kind: "folder", children });
const card = (path: string): TreeNode => ({ path, name: "Character card.character.json", title: "Character card", kind: "character" });
const character = (id: string, name: string, aliases: string[] = []): Character =>
  ({ id, name, aliases, role: "", age: "", summary: "", appearance: "", personality: "", backstory: "", notes: "", color: "#fff", highlight: true, gallery: [], fields: [] }) as Character;

const link = (target: string, label = target) => `<span class="wikilink" data-wikilink="${target}">${label}</span>`;

const tree: TreeNode[] = [
  folder("Manuscript", [doc("Manuscript/Scene 1")]),
  folder("Characters", [folder("Characters/Elena Marsh", [card("Characters/Elena Marsh/Character card")])]),
  folder("Places", [doc("Places/The Harbour")]),
  folder("Notes", [doc("Notes/Plot ideas"), doc("Notes/Timeline")]),
];
const characters = [character("Characters/Elena Marsh/Character card", "Elena Marsh", ["Ellie"])];
const docs: Record<string, string> = {
  "Manuscript/Scene 1": `<p>${link("Ellie", "she")} reached ${link("the harbour")} and ${link("Missing page")}.</p>`,
  "Notes/Plot ideas": `<p>Ideas about ${link("Elena Marsh")} and ${link("The Harbour")} #plot #Act1</p>`,
  "Notes/Timeline": "<p>Before the storm. Elena Marsh was already at The Harbour.</p>",
  "Places/The Harbour": `<p>Where ${link("Elena Marsh")} grew up.</p>`,
};

describe("link extraction", () => {
  it("finds wikilinks and tags", () => {
    expect(extractLinks(`<p>${link("A &amp; B")} ${link("A &amp; B")} ${link("C")}</p>`)).toEqual(["A & B", "C"]);
    expect(extractTags("Notes #plot and #Act-1, not C# or #1 or a#b")).toEqual(["plot", "act-1"]);
  });

  it("maps paths to sections", () => {
    expect(sectionOf("Places/Map.png")).toBe("places");
    expect(sectionOf("Elsewhere/x")).toBe("other");
  });
});

describe("link index", () => {
  const index = buildLinkIndex({ tree, docs, characters });

  it("resolves names, aliases and titles case-insensitively", () => {
    expect(index.resolve("Ellie")).toBe("Characters/Elena Marsh/Character card");
    expect(index.resolve("the harbour")).toBe("Places/The Harbour");
    expect(index.resolve("Nothing here")).toBeNull();
  });

  it("builds backlinks, outgoing links and unresolved links", () => {
    expect(index.backlinks.get("Characters/Elena Marsh/Character card")?.sort()).toEqual(["Manuscript/Scene 1", "Notes/Plot ideas", "Places/The Harbour"]);
    expect(index.outgoing.get("Manuscript/Scene 1")?.sort()).toEqual(["Characters/Elena Marsh/Character card", "Places/The Harbour"]);
    expect(index.unresolved.get("missing page")?.sources).toEqual(["Manuscript/Scene 1"]);
  });

  it("collects tags per document", () => {
    expect(index.tags.get("plot")).toEqual(["Notes/Plot ideas"]);
    expect(index.docTags.get("Notes/Plot ideas")).toEqual(["plot", "act1"]);
  });

  it("finds unlinked mentions", () => {
    expect(unlinkedMentions(index, docs, "Places/The Harbour", "The Harbour")).toEqual(["Notes/Timeline"]);
  });

  it("builds a graph, optionally with character appearances", () => {
    const graph = buildGraph(index);
    expect(graph.edges.some((e) => e.source === "Notes/Plot ideas" && e.target === "Places/The Harbour")).toBe(true);
    expect(graph.nodes.find((n) => n.id === "Notes/Timeline")?.degree).toBe(0);
    const withAppearances = buildGraph(index, new Map([["Notes/Timeline", ["Characters/Elena Marsh/Character card"]]]));
    expect(withAppearances.edges.find((e) => e.kind === "appears")).toBeTruthy();
  });

  it("excerpts around a word", () => {
    expect(excerptAround("The quick brown fox jumps over the lazy dog".repeat(3), "lazy", 10)).toContain("lazy");
  });

  it("lists headings and cuts a local graph", () => {
    expect(extractHeadings("<h1>One</h1><p>x</p><h2>Two <em>b</em></h2><h3></h3>")).toEqual([
      { level: 1, text: "One" },
      { level: 2, text: "Two b" },
    ]);
    const local = localGraph(buildGraph(index), "Places/The Harbour", 1);
    expect(local.nodes.map((n) => n.id)).toContain("Notes/Plot ideas");
    expect(local.nodes.map((n) => n.id)).not.toContain("Notes/Timeline");
  });

  it("steps outward one link at a time in a local graph", () => {
    const chain = { nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id, section: "notes" as const, degree: 1 })), edges: [
      { source: "a", target: "b", kind: "link" as const },
      { source: "b", target: "c", kind: "link" as const },
      { source: "c", target: "d", kind: "link" as const },
    ] };
    expect(localGraph(chain, "a", 1).nodes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(localGraph(chain, "a", 2).nodes.map((n) => n.id)).toEqual(["a", "b", "c"]);
  });

  it("adds ghost nodes for missing pages and filters with honest sizes", () => {
    const withGhosts = buildGraph(index, undefined, { unresolved: true });
    const ghost = withGhosts.nodes.find((n) => n.ghost);
    expect(ghost?.label).toBe("Missing page");
    expect(withGhosts.edges.some((e) => e.source === "Manuscript/Scene 1" && e.target === ghost?.id)).toBe(true);
    expect(buildGraph(index).nodes.some((n) => n.ghost)).toBe(false);

    const noScene = filterGraph(withGhosts, (n) => n.id !== "Manuscript/Scene 1");
    expect(noScene.nodes.find((n) => n.ghost)?.degree).toBe(0);
    expect(filterGraph(withGhosts, () => true, true).nodes.some((n) => n.id === "Notes/Timeline")).toBe(false);
  });
});
