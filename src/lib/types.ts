import type { QuoteStyle } from "./autocorrect";
import type { ExportSettings } from "../export/options";
import type { ViewSettings } from "./paper";
import type { Goals } from "./statsCore";

/** How a character's name looks in the text. */
export type NameStyle = "background" | "color" | "soft" | "underline" | "underline-plain" | "none";

export interface WritingSettings {
  names: NameStyle;
  /** Where a manuscript page opens: where you left it in this session, or always at the top. */
  resume: "last" | "top";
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
  names: "soft",
  resume: "last",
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

/** The book's default text style (like "Normal text" in Google Docs). Per-selection formatting overrides it. */
export interface TextStyleSettings {
  /** Font id from `EDITOR_FONTS`. */
  font: string;
  /** Points. */
  size: number;
  lineHeight: number;
  /** Space after each paragraph, in points. */
  paragraphSpacing: number;
  /** Indent the first line of each paragraph (novel style). */
  firstLineIndent: boolean;
}

export const DEFAULT_TEXT_STYLE: TextStyleSettings = {
  font: "literata",
  size: 12,
  lineHeight: 1.5,
  paragraphSpacing: 8,
  firstLineIndent: false,
};

export interface BookCoverSettings {
  /** Hidden picture file at the top of the book folder. */
  file: string;
  /** Where the title and author are printed over the picture ("none" when the picture already carries them). */
  text: "bottom" | "top" | "center" | "none";
}

/** How one page's title looks above its text. Anything left out keeps the default look. */
export interface TitleStyle {
  font?: string;
  /** Points. */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  align?: "left" | "center" | "right";
}

export interface ProjectMeta {
  version: 1;
  title: string;
  subtitle?: string;
  author: string;
  createdAt: string;
  language?: string;
  copyright?: string;
  dedication?: string;
  cover?: BookCoverSettings;
  /** Colour of the cover when there is no picture. */
  coverColor?: string;
  /** Snapshots are only taken when asked for, unless the writer turns this on. */
  history?: { auto?: boolean };
  textStyle?: Partial<TextStyleSettings>;
  /** Short summaries shown on the corkboard, by page path. */
  synopses?: Record<string, string>;
  /** Optional word goals. */
  goals?: Goals;
  /** Per-page title looks, by page path. */
  titleStyles?: Record<string, TitleStyle>;
  view?: Partial<ViewSettings>;
  writing?: Partial<WritingSettings>;
  export?: Partial<ExportSettings>;
}

export type NodeKind = "folder" | "document" | "character" | "image" | "canvas" | "map";

/** An item in the book tree. `path` is the book-relative path and doubles as the item's identity. */
export interface TreeNode {
  path: string;
  /** File or folder name on disk (with extension). */
  name: string;
  /** Name shown to the writer (no extension, except for images). */
  title: string;
  kind: NodeKind;
  children?: TreeNode[];
}

export interface CustomField {
  key: string;
  value: string;
}

/** A character card. The card lives in the character's folder, next to their notes and images. */
export interface Character {
  /** Book-relative path of the card file. Runtime only, never saved. */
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
  /** Portrait: a file name in the card's folder (so moving the folder never breaks it). */
  image?: string;
  /** Other design images, as file names in the card's folder. */
  gallery: string[];
  fields: CustomField[];
}

export type View =
  | { kind: "none" }
  /** The whole-book overview, the calendar and the timeline have no item in the tree; their path is a placeholder. */
  | { kind: "document" | "character" | "folder" | "image" | "canvas" | "map" | "overview" | "calendar" | "timeline"; path: string };

export const OVERVIEW_PATH = "@overview";
/** The world's calendar and timeline are views of one hidden file, not items in the tree. */
export const CALENDAR_PATH = "@calendar";
export const TIMELINE_PATH = "@timeline";

export type { ThemeMode } from "./themes";
