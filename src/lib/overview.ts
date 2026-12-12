import { sectionOf, type Section } from "./links";
import { collect, parentOf } from "./tree";
import type { Character, TreeNode } from "./types";
import { t } from "../i18n";

export type OverviewKind = "chapter" | "scene" | "character" | "place" | "map" | "note" | "canvas" | "research";

export interface OverviewNode {
  /** Path of the thing this card stands for (the character's card, the page, the chapter folder…). */
  id: string;
  kind: OverviewKind;
  section: Section;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Chapter a scene belongs to: moving the chapter's card moves its scenes with it. */
  group?: string;
}

export interface OverviewBand {
  section: Section;
  label: string;
  x: number;
  y: number;
  width: number;
}

export interface OverviewLayout {
  nodes: OverviewNode[];
  bands: OverviewBand[];
}

export interface OverviewEdge {
  id: string;
  from: string;
  to: string;
  /** "link": a [[link]], card or pin. "appears": a character named in a scene. */
  kind: "link" | "appears";
}

export const CARD_W = 214;
export const CARD_H = 90;
export const HEAD_H = 48;
const GAP = 16;
const COLUMNS = 7;
const BAND_GAP = 96;
const LABEL_H = 38;

const titleOfMap = (node: TreeNode) => parentOf(node.path).split("/").pop() || node.title;

/** Lays the whole book out in bands (characters, manuscript, places, notes, research), without overlaps. */
export function layoutOverview(tree: TreeNode[], characters: Character[]): OverviewLayout {
  const nodes: OverviewNode[] = [];
  const bands: OverviewBand[] = [];
  let cursor = 0;

  const grid = (items: Pick<OverviewNode, "id" | "kind" | "section" | "title">[], y: number) => {
    items.forEach((item, i) => {
      nodes.push({ ...item, x: (i % COLUMNS) * (CARD_W + GAP), y: y + Math.floor(i / COLUMNS) * (CARD_H + GAP), w: CARD_W, h: CARD_H });
    });
    return Math.ceil(items.length / COLUMNS) * (CARD_H + GAP) - GAP;
  };

  const band = (section: Section, label: string, build: (top: number) => { height: number; width: number }) => {
    const top = cursor + LABEL_H;
    const { height, width } = build(top);
    if (height <= 0) return;
    bands.push({ section, label, x: 0, y: cursor, width });
    cursor = top + height + BAND_GAP;
  };
  const gridWidth = (count: number) => Math.min(count, COLUMNS) * (CARD_W + GAP) - GAP;

  // Characters
  const cards = collect(tree, "character");
  const named = cards.flatMap((card) => {
    const character = characters.find((c) => c.id === card.path);
    return character ? [{ id: card.path, kind: "character" as const, section: "characters" as const, title: character.name }] : [];
  });
  band("characters", t("Characters"), (top) => ({ height: named.length ? grid(named, top) : 0, width: gridWidth(named.length) }));

  // Manuscript: one column per chapter, scenes stacked underneath
  const manuscript = tree.find((n) => n.path === "Manuscript");
  band("manuscript", t("Manuscript"), (top) => {
    const columns: { head?: TreeNode; scenes: TreeNode[] }[] = [];
    const loose = (manuscript?.children ?? []).filter((c) => c.kind === "document");
    if (loose.length) columns.push({ scenes: loose });
    for (const child of manuscript?.children ?? []) {
      if (child.kind === "folder") columns.push({ head: child, scenes: collect(child.children ?? [], "document") });
    }
    let height = 0;
    columns.forEach((column, i) => {
      const x = i * (CARD_W + GAP);
      let y = top;
      if (column.head) {
        nodes.push({ id: column.head.path, kind: "chapter", section: "manuscript", title: column.head.title, x, y, w: CARD_W, h: HEAD_H });
        y += HEAD_H + 10;
      }
      for (const scene of column.scenes) {
        nodes.push({ id: scene.path, kind: "scene", section: "manuscript", title: scene.title, x, y, w: CARD_W, h: CARD_H - 12, group: column.head?.path });
        y += CARD_H - 12 + 10;
      }
      height = Math.max(height, y - top - 10);
    });
    return { height, width: Math.max(0, columns.length * (CARD_W + GAP) - GAP) };
  });

  const inSection = (section: string, kind: "document" | "map" | "canvas") => collect(tree, kind).filter((n) => sectionOf(n.path) === section);

  const places = [
    ...inSection("places", "map").map((n) => ({ id: n.path, kind: "map" as const, section: "places" as const, title: titleOfMap(n) })),
    ...inSection("places", "document").map((n) => ({ id: n.path, kind: "place" as const, section: "places" as const, title: n.title })),
  ];
  band("places", t("Places and maps"), (top) => ({ height: places.length ? grid(places, top) : 0, width: gridWidth(places.length) }));

  const notes = [
    ...inSection("notes", "canvas").map((n) => ({ id: n.path, kind: "canvas" as const, section: "notes" as const, title: n.title })),
    ...inSection("notes", "document").map((n) => ({ id: n.path, kind: "note" as const, section: "notes" as const, title: n.title })),
  ];
  band("notes", t("Notes"), (top) => ({ height: notes.length ? grid(notes, top) : 0, width: gridWidth(notes.length) }));

  const research = inSection("research", "document").map((n) => ({ id: n.path, kind: "research" as const, section: "research" as const, title: n.title }));
  band("research", t("Research"), (top) => ({ height: research.length ? grid(research, top) : 0, width: gridWidth(research.length) }));

  return { nodes, bands };
}

/** The writer's own arrangement wins over the automatic one. Moving a chapter carries its scenes along (see `moveNodes`). */
export function applyPositions(layout: OverviewLayout, saved: Record<string, { x: number; y: number }>): OverviewNode[] {
  return layout.nodes.map((n) => (saved[n.id] ? { ...n, x: saved[n.id].x, y: saved[n.id].y } : n));
}

/** Moves a card by (dx, dy); a chapter takes its scenes with it. Returns the new positions of everything that moved. */
export function moveNodes(nodes: OverviewNode[], id: string, dx: number, dy: number): Record<string, { x: number; y: number }> {
  const moved: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    if (n.id === id || (n.kind === "scene" && n.group === id)) moved[n.id] = { x: n.x + dx, y: n.y + dy };
  }
  return moved;
}

/** Lines between cards: [[links]], map pins and canvas cards, plus where characters appear in scenes. */
export function overviewEdges(
  visible: ReadonlySet<string>,
  outgoing: ReadonlyMap<string, readonly string[]>,
  appearances: ReadonlyMap<string, readonly string[]> | undefined,
): OverviewEdge[] {
  const edges: OverviewEdge[] = [];
  const seen = new Set<string>();
  const add = (from: string, to: string, kind: OverviewEdge["kind"]) => {
    const key = [from, to].sort().join("\n");
    if (from === to || !visible.has(from) || !visible.has(to) || seen.has(key)) return;
    seen.add(key);
    edges.push({ id: `${kind}:${from}>${to}`, from, to, kind });
  };
  for (const [from, targets] of outgoing) targets.forEach((to) => add(from, to, "link"));
  appearances?.forEach((characters, scene) => characters.forEach((character) => add(scene, character, "appears")));
  return edges;
}

/** Everything one step away from a card. */
export function neighbours(edges: readonly OverviewEdge[], id: string): Set<string> {
  const out = new Set<string>([id]);
  for (const e of edges) {
    if (e.from === id) out.add(e.to);
    if (e.to === id) out.add(e.from);
  }
  return out;
}
