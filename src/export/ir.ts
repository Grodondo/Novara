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
  | { t: "code"; text: string };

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
}

export function inlineText(inlines: Inline[]): string {
  return inlines
    .map((i) => (i.t === "text" || i.t === "code" ? i.text : i.t === "br" ? " " : inlineText(i.c)))
    .join("");
}
