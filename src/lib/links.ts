import { boardLinks } from "./boards";
import { decodeEntities, htmlToText } from "./text";
import { collect, extensionOf, parentOf } from "./tree";
import type { Character, NodeKind, TreeNode } from "./types";
import { t } from "../i18n";

export type Section = "manuscript" | "characters" | "places" | "notes" | "research" | "other";

export const SECTION_LABEL: Record<Section, string> = {
  manuscript: t("Manuscript"),
  characters: t("Characters"),
  places: t("Places and maps"),
  notes: t("Notes"),
  research: t("Research"),
  other: t("Other"),
};

export function sectionOf(path: string): Section {
  switch (path.split("/")[0]) {
    case "Manuscript":
      return "manuscript";
    case "Characters":
      return "characters";
    case "Places":
      return "places";
    case "Notes":
      return "notes";
    case "Research":
      return "research";
    default:
      return "other";
  }
}

export interface Entry {
  path: string;
  title: string;
  kind: NodeKind;
  section: Section;
}

export interface LinkIndex {
  entries: Map<string, Entry>;
  /** The item a link target points at, or null when it doesn't exist (yet). */
  resolve: (target: string) => string | null;
  /** Raw link targets written in each document. */
  written: Map<string, string[]>;
  /** Resolved outgoing links per document. */
  outgoing: Map<string, string[]>;
  /** Documents that link to each item. */
  backlinks: Map<string, string[]>;
  /** Links to things that don't exist, by lower-case target. */
  unresolved: Map<string, { target: string; sources: string[] }>;
  /** Tags (lower-case, no #) and the documents using them. */
  tags: Map<string, string[]>;
  docTags: Map<string, string[]>;
}

interface Extracted {
  html: string;
  links: string[];
  tags: string[];
}
const cache = new Map<string, Extracted>();

const LINK_PATTERN = /data-wikilink="([^"]*)"/g;
const TAG_PATTERN = /(^|[\s(])#([\p{L}_][\p{L}\p{N}_/-]*)/gu;

export function extractLinks(html: string): string[] {
  const found = new Set<string>();
  for (const m of html.matchAll(LINK_PATTERN)) {
    const target = decodeEntities(m[1]).trim();
    if (target) found.add(target);
  }
  return [...found];
}

export function extractTags(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(TAG_PATTERN)) found.add(m[2].toLowerCase());
  return [...found];
}

function extract(path: string, html: string): Extracted {
  const cached = cache.get(path);
  if (cached && cached.html === html) return cached;
  const next = { html, links: extractLinks(html), tags: extractTags(htmlToText(html)) };
  cache.set(path, next);
  return next;
}

const normalize = (name: string) => name.trim().toLowerCase();

export interface IndexInput {
  tree: TreeNode[];
  docs: Record<string, string>;
  characters: Character[];
  /** Canvas and map files as raw JSON, by path. */
  boards?: Record<string, string>;
}

/** Which item each link name points at. Depends only on names, so it stays cheap while typing. */
export function buildResolver(tree: TreeNode[], characters: Character[]): { entries: Map<string, Entry>; resolve: (target: string) => string | null } {
  const entries = new Map<string, Entry>();
  const names = new Map<string, string>();
  const claim = (name: string, path: string) => {
    const key = normalize(name);
    if (key && !names.has(key)) names.set(key, path);
  };

  const add = (node: TreeNode) =>
    entries.set(node.path, { path: node.path, title: node.title, kind: node.kind, section: sectionOf(node.path) });

  // Characters first, so [[Elena]] means the character even when a note has the same title.
  for (const card of collect(tree, "character")) {
    add(card);
    const character = characters.find((c) => c.id === card.path);
    if (character) [character.name, ...character.aliases].forEach((n) => claim(n, card.path));
    entries.set(card.path, { ...entries.get(card.path)!, title: character?.name ?? card.title });
  }
  for (const node of collect(tree, "document")) {
    add(node);
    claim(node.title, node.path);
    claim(node.path.replace(/\.html$/, ""), node.path);
  }
  for (const node of collect(tree, "image")) {
    add(node);
    claim(node.title, node.path);
    claim(node.title.slice(0, -(extensionOf(node.title).length + 1)), node.path);
  }
  for (const node of collect(tree, "canvas")) {
    add(node);
    claim(node.title, node.path);
  }
  // A map is named after its folder ("Myrieth/Map.map.json" is the map "Myrieth").
  for (const node of collect(tree, "map")) {
    const title = parentOf(node.path).split("/").pop() || node.title;
    entries.set(node.path, { path: node.path, title, kind: "map", section: sectionOf(node.path) });
    claim(title, node.path);
  }

  return { entries, resolve: (target) => names.get(normalize(target.split("#")[0])) ?? null };
}

export function buildLinkIndex({ tree, docs, characters, boards = {} }: IndexInput): LinkIndex {
  const { entries, resolve } = buildResolver(tree, characters);
  const written = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  const backlinks = new Map<string, string[]>();
  const unresolved = new Map<string, { target: string; sources: string[] }>();
  const tags = new Map<string, string[]>();
  const docTags = new Map<string, string[]>();

  const record = (source: string, links: string[]) => {
    const targets = new Set<string>();
    for (const link of links) {
      const path = resolve(link);
      if (path && path !== source) targets.add(path);
      else if (!path) {
        const key = normalize(link);
        const item = unresolved.get(key) ?? { target: link, sources: [] };
        item.sources.push(source);
        unresolved.set(key, item);
      }
    }
    outgoing.set(source, [...targets]);
    targets.forEach((t) => backlinks.set(t, [...(backlinks.get(t) ?? []), source]));
  };

  for (const node of collect(tree, "document")) {
    const { links, tags: found } = extract(node.path, docs[node.path] ?? "");
    written.set(node.path, links);
    docTags.set(node.path, found);
    found.forEach((t) => tags.set(t, [...(tags.get(t) ?? []), node.path]));
    record(node.path, links);
  }
  for (const kind of ["canvas", "map"] as const) {
    for (const node of collect(tree, kind)) {
      const links = boardLinks(kind, boards[node.path]);
      written.set(node.path, links);
      record(node.path, links);
    }
  }

  return { entries, resolve, written, outgoing, backlinks, unresolved, tags, docTags };
}

/** A short stretch of `text` around the first occurrence of `needle` (or its start). */
export function excerptAround(text: string, needle: string, radius = 70): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = needle ? flat.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) return flat.slice(0, radius * 2) + (flat.length > radius * 2 ? "…" : "");
  const from = Math.max(0, at - radius);
  const to = Math.min(flat.length, at + needle.length + radius);
  return (from > 0 ? "…" : "") + flat.slice(from, to) + (to < flat.length ? "…" : "");
}

/** Documents that mention `title` in plain text without linking to it (Obsidian's "unlinked mentions"). */
export function unlinkedMentions(index: LinkIndex, docs: Record<string, string>, path: string, title: string): string[] {
  if (title.trim().length < 3) return [];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${title.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "iu");
  const linked = new Set(index.backlinks.get(path) ?? []);
  const found: string[] = [];
  for (const [source, html] of Object.entries(docs)) {
    if (source === path || linked.has(source) || !index.entries.has(source)) continue;
    if (pattern.test(htmlToText(html))) found.push(source);
  }
  return found;
}

/**
 * Turns the first plain-text mention of `needle` in a document into a link to `target`
 * (Obsidian's "Link" button on unlinked mentions). Returns null when there is nothing to link.
 */
export function linkFirstMention(html: string, needle: string, target: string): string | null {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const escaped = needle.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu");
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node.parentElement as Element).closest("[data-wikilink]")) continue;
    const match = pattern.exec(node.nodeValue ?? "");
    if (!match) continue;
    const text = node as Text;
    const rest = text.splitText(match.index);
    rest.splitText(match[0].length);
    const span = doc.createElement("span");
    span.className = "wikilink";
    span.setAttribute("data-wikilink", target);
    rest.replaceWith(span);
    span.append(rest);
    return doc.body.innerHTML;
  }
  return null;
}

/** Headings of a document in order, for the outline. */
export function extractHeadings(html: string): { level: number; text: string }[] {
  const out: { level: number; text: string }[] = [];
  for (const m of html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)) {
    const text = htmlToText(m[2]).trim();
    if (text) out.push({ level: Number(m[1]), text });
  }
  return out;
}

/** The dot colour of each section in lists and panels. */
export const SECTION_COLOR: Record<Section, string> = {
  manuscript: "#7f93b5",
  characters: "#e0714b",
  places: "#46ab7d",
  notes: "#d9b04a",
  research: "#a283d6",
  other: "#9a9a9a",
};
