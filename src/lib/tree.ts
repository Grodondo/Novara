import type { NodeKind, TreeNode } from "./types";
import { t } from "../i18n";

export const ROOT_FOLDERS = ["Manuscript", "Characters", "Places", "Notes", "Research"] as const;

const DOC_EXT = ".html";
const CHARACTER_EXT = ".character.json";
const CANVAS_EXT = ".canvas.json";
const MAP_EXT = ".map.json";
export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "svg"];

export const extensionOf = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "");
export const isImageName = (name: string) => IMAGE_EXTENSIONS.includes(extensionOf(name));

export const joinPath = (parent: string, name: string) => (parent ? `${parent}/${name}` : name);

export function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

export const isRootFolder = (path: string) => (ROOT_FOLDERS as readonly string[]).includes(path);

/** What to show for an item's name. The fixed folders and character cards keep English names on disk but are shown in the app's language; "Places" is presented as "Places and maps". */
export function displayTitle(path: string, title: string): string {
  switch (path) {
    case "Manuscript":
      return t("Manuscript");
    case "Characters":
      return t("Characters");
    case "Places":
      return t("Places and maps");
    case "Notes":
      return t("Notes");
    case "Research":
      return t("Research");
  }
  return title === "Character card" && path.endsWith("/Character card") ? t("Character card") : title;
}

/** Maps `p` to its new location after `from` was renamed or moved to `to`. */
export function rebase(p: string, from: string, to: string): string {
  if (p === from) return to;
  return p.startsWith(`${from}/`) ? to + p.slice(from.length) : p;
}

export function rebaseKeys<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [rebase(k, from, to), v]));
}

export function kindOf(name: string, isDir: boolean): NodeKind | null {
  if (isDir) return "folder";
  if (name.endsWith(CHARACTER_EXT)) return "character";
  if (name.endsWith(CANVAS_EXT)) return "canvas";
  if (name.endsWith(MAP_EXT)) return "map";
  if (name.endsWith(DOC_EXT)) return "document";
  if (isImageName(name)) return "image";
  return null;
}

const SUFFIX: Partial<Record<NodeKind, string>> = { character: CHARACTER_EXT, canvas: CANVAS_EXT, map: MAP_EXT, document: DOC_EXT };

export function titleOf(name: string, kind: NodeKind): string {
  const suffix = SUFFIX[kind];
  return suffix ? name.slice(0, -suffix.length) : name;
}

/** The file name for a title. Images keep their extension, which is part of their title. */
export function fileNameFor(title: string, kind: NodeKind): string {
  return title + (SUFFIX[kind] ?? "");
}

/** A character folder is a folder with a character card inside. */
export function cardOf(node: TreeNode): TreeNode | undefined {
  return node.kind === "folder" ? node.children?.find((c) => c.kind === "character") : undefined;
}

/** A map folder is a folder holding a map (the pins file) and its image. */
export function mapOf(node: TreeNode): TreeNode | undefined {
  return node.kind === "folder" ? node.children?.find((c) => c.kind === "map") : undefined;
}

/** "Portrait.png", "Portrait 2.png", ... that doesn't clash with a sibling (case-insensitive). */
export function uniqueFileName(siblings: TreeNode[], fileName: string): string {
  const taken = new Set(siblings.map((s) => s.name.toLowerCase()));
  const dot = fileName.lastIndexOf(".");
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : "";
  let candidate = fileName;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base} ${n}${ext}`;
  return candidate;
}

/** Makes a name safe for Windows, macOS and Linux file systems. */
export function sanitizeName(title: string): string {
  return title
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120);
}

export function findNode(nodes: TreeNode[], path: string): TreeNode | undefined {
  for (const node of nodes) {
    if (node.path === path) return node;
    if (node.children && path.startsWith(`${node.path}/`)) {
      const found = findNode(node.children, path);
      if (found) return found;
    }
  }
  return undefined;
}

export function childrenOf(nodes: TreeNode[], folderPath: string): TreeNode[] {
  return folderPath === "" ? nodes : (findNode(nodes, folderPath)?.children ?? []);
}

/** All nodes of the given kind, in tree order. */
export function collect(nodes: TreeNode[], kind: NodeKind): TreeNode[] {
  return nodes.flatMap((n) => [...(n.kind === kind ? [n] : []), ...collect(n.children ?? [], kind)]);
}

/** "New document", "New document 2", ... that doesn't clash with a sibling (case-insensitive). */
export function uniqueTitle(siblings: TreeNode[], base: string, kind: NodeKind): string {
  const taken = new Set(siblings.map((s) => s.name.toLowerCase()));
  let title = base;
  for (let n = 2; taken.has(fileNameFor(title, kind).toLowerCase()); n++) title = `${base} ${n}`;
  return title;
}

/** Word totals for every node; folders sum their descendants. */
export function totalsByPath(nodes: TreeNode[], words: Record<string, number>): Map<string, number> {
  const totals = new Map<string, number>();
  const visit = (node: TreeNode): number => {
    const total = node.kind === "folder" ? (node.children ?? []).reduce((s, c) => s + visit(c), 0) : (words[node.path] ?? 0);
    totals.set(node.path, total);
    return total;
  };
  nodes.forEach(visit);
  return totals;
}

/** The Manuscript holds the written pages only: folders and documents (pictures go inside the pages themselves). */
export const inManuscript = (path: string) => path === "Manuscript" || path.startsWith("Manuscript/");

/** True when this item and everything inside it is a folder or a document. */
export function onlyWritten(node: TreeNode): boolean {
  return (node.kind === "folder" || node.kind === "document") && (node.children ?? []).every(onlyWritten);
}

export const MANUSCRIPT_RULE = t("The Manuscript only holds folders and documents. Characters, places, notes and pictures have their own sections (pictures can go inside a page with Insert → Image).");

export type DropPosition = "before" | "after" | "inside";

export interface MovePlan {
  destFolder: string;
  /** New names of the destination folder's children, in order, including the moved item. */
  order: string[];
}

/** Works out where a dragged item should land. Returns null for invalid drops. */
export function planMove(
  tree: TreeNode[],
  path: string,
  targetPath: string,
  position: DropPosition,
): MovePlan | null {
  const node = findNode(tree, path);
  const target = findNode(tree, targetPath);
  if (!node || !target || isRootFolder(path)) return null;
  if (targetPath === path || targetPath.startsWith(`${path}/`)) return null;
  if (position === "inside" && target.kind !== "folder") return null;

  const destFolder = position === "inside" ? target.path : parentOf(target.path);
  if (destFolder === "") return null;
  if (inManuscript(destFolder) && !inManuscript(path) && !onlyWritten(node)) return null;

  const siblings = childrenOf(tree, destFolder).filter((n) => n.path !== path);
  if (destFolder !== parentOf(path) && siblings.some((n) => n.name.toLowerCase() === node.name.toLowerCase())) {
    return null;
  }
  const order = siblings.map((n) => n.name);
  const index = position === "inside" ? order.length : order.indexOf(target.name) + (position === "after" ? 1 : 0);
  order.splice(index, 0, node.name);
  return { destFolder, order };
}
