import type { QuoteStyle } from "./autocorrect";
import type { ExportSettings } from "../export/options";

export interface WritingSettings {
  spellcheck: boolean;
  autocorrect: boolean;
  /** "auto" follows the book language. */
  quotes: QuoteStyle | "auto";
  dashes: boolean;
  ellipsis: boolean;
  capitalize: boolean;
  doubleSpace: boolean;
  initialCaps: boolean;
  /** The writer's own typo fixes, added to the language's built-in list. */
  replacements: Record<string, string>;
}

export const DEFAULT_WRITING: WritingSettings = {
  spellcheck: true,
  autocorrect: true,
  quotes: "auto",
  dashes: true,
  ellipsis: true,
  capitalize: true,
  doubleSpace: true,
  initialCaps: true,
  replacements: {},
};

export interface ProjectMeta {
  version: 1;
  title: string;
  subtitle?: string;
  author: string;
  createdAt: string;
  language?: string;
  copyright?: string;
  dedication?: string;
  writing?: Partial<WritingSettings>;
  export?: Partial<ExportSettings>;
}

export type NodeKind = "folder" | "document" | "character";

/** An item in the book tree. `path` is the book-relative path and doubles as the item's identity. */
export interface TreeNode {
  path: string;
  /** File or folder name on disk (with extension). */
  name: string;
  /** Name shown to the writer (no extension). */
  title: string;
  kind: NodeKind;
  children?: TreeNode[];
}

export interface CustomField {
  key: string;
  value: string;
}

export interface Character {
  /** Book-relative path of the character file. Runtime only, never saved. */
  id: string;
  name: string;
  aliases: string[];
  role: string;
  age: string;
  summary: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
  color: string;
  /** When false, the character's names are not highlighted in the text. */
  highlight: boolean;
  /** Book-relative path of the main character sheet image. */
  image?: string;
  /** Book-relative paths of additional design images. */
  gallery: string[];
  fields: CustomField[];
}

export type View =
  | { kind: "none" }
  | { kind: "document" | "character" | "folder"; path: string };

export type ThemeMode = "auto" | "light" | "dark";
