import type { Language } from "../lib/languages";
import type { ExportSettings } from "./options";

export type Align = "center" | "right" | "justify";

export type Inline =
  | { t: "text"; text: string }
  | { t: "em" | "strong" | "del" | "u"; c: Inline[] }
  | { t: "code"; text: string }
  | { t: "br" };

export type Block =
  | { t: "p"; c: Inline[]; align?: Align }
  | { t: "h"; level: number; c: Inline[]; align?: Align }
  | { t: "quote"; c: Block[] }
  | { t: "list"; ordered: boolean; items: Block[][] }
  | { t: "hr" }
  | { t: "code"; text: string }
  /** A picture placed in the text: `asset` is its path in the book, `width` a percentage of the text width. */
  | { t: "img"; asset: string; alt: string; width: number; align: "left" | "center" | "right" };

/** A picture ready for export: bytes in a format every exporter can embed, and its size in pixels. */
export interface ExportImage {
  data: Uint8Array;
  ext: "png" | "jpg" | "gif";
  width: number;
  height: number;
}

/** The compiled manuscript as one linear sequence, so every exporter just walks it. */
export type BodyItem =
  | { k: "heading"; level: 1 | 2 | 3; text: string }
  | { k: "blocks"; blocks: Block[] }
  | { k: "break" };

export interface BookMeta {
  title: string;
  subtitle: string;
  author: string;
  copyright: string;
  dedication: string;
  language: Language;
}

export interface Book {
  meta: BookMeta;
  body: BodyItem[];
  wordCount: number;
  settings: ExportSettings;
  /** The cover picture (an asset path), printed as the first page. */
  cover?: string;
  /** Pictures used in the text, by asset path. Filled in just before rendering. */
  images: Record<string, ExportImage>;
}

/** Every picture the body refers to. */
export function assetsOf(body: BodyItem[]): string[] {
  const found = new Set<string>();
  const walk = (blocks: Block[]) => {
    for (const b of blocks) {
      if (b.t === "img") found.add(b.asset);
      else if (b.t === "quote") walk(b.c);
      else if (b.t === "list") b.items.forEach(walk);
    }
  };
  for (const item of body) if (item.k === "blocks") walk(item.blocks);
  return [...found];
}

export function inlineText(inlines: Inline[]): string {
  return inlines
    .map((i) => (i.t === "text" || i.t === "code" ? i.text : i.t === "br" ? " " : inlineText(i.c)))
    .join("");
}
