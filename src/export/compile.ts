import { quoteFor, smarten, type QuoteStyle } from "../lib/autocorrect";
import { languageOf } from "../lib/languages";
import { countWords } from "../lib/mentions";
import { childrenOf } from "../lib/tree";
import type { ProjectMeta, TreeNode } from "../lib/types";
import type { Block, BodyItem, Book, Inline } from "./ir";
import { parseHtml } from "./htmlParse";
import { htmlToText } from "../lib/text";
import { DEFAULT_EXPORT, type ExportSettings } from "./options";

export interface CompileInput {
  tree: TreeNode[];
  docs: Record<string, string>;
  meta: ProjectMeta;
  settings: ExportSettings;
  /** Quote style used when "smart quotes" is on. */
  quotes: QuoteStyle;
  /** The cover picture and the book's maps (as pictures), used when the settings ask for them. */
  extras?: { cover?: string; maps?: { title: string; asset: string }[] };
}

const MAPS_LABEL: Record<string, string> = { en: "Maps", es: "Mapas", fr: "Cartes", de: "Karten", pt: "Mapas", it: "Mappe" };

/** Applies smart quotes across a paragraph's inline nodes, keeping context across formatting. */
function smartenInlines(inlines: Inline[], style: QuoteStyle, state = { prev: undefined as string | undefined }): Inline[] {
  return inlines.map((node): Inline => {
    if (node.t === "text") {
      let text = "";
      for (const ch of node.text) {
        text += ch === '"' || ch === "'" ? quoteFor(ch, state.prev, style) : ch;
        state.prev = text[text.length - 1];
      }
      return { t: "text", text };
    }
    if (node.t === "em" || node.t === "strong" || node.t === "del" || node.t === "u") {
      return { ...node, c: smartenInlines(node.c, style, state) };
    }
    return node;
  });
}

function smartenBlocks(blocks: Block[], style: QuoteStyle): Block[] {
  return blocks.map((block): Block => {
    switch (block.t) {
      case "p":
      case "h":
        return { ...block, c: smartenInlines(block.c, style) };
      case "quote":
        return { ...block, c: smartenBlocks(block.c, style) };
      case "list":
        return { ...block, items: block.items.map((item) => smartenBlocks(item, style)) };
      default:
        return block;
    }
  });
}

const ALREADY_NUMBERED = /^(chapter|cap[ií]tulo|chapitre|kapitel|capitolo)\s+\d+\b/i;

export function isExcluded(path: string, excluded: readonly string[]): boolean {
  return excluded.some((e) => path === e || path.startsWith(`${e}/`));
}

export function compileBook(input: CompileInput): Book {
  const { tree, docs, meta, settings, quotes } = input;
  const style: QuoteStyle = settings.smartQuotes ? quotes : "straight";
  let chapterNumber = 0;
  let wordCount = 0;

  const blocksOf = (path: string): Block[] => {
    const html = docs[path] ?? "";
    const blocks = parseHtml(html);
    if (blocks.length) wordCount += countWords(htmlToText(html));
    return style === "straight" ? blocks : smartenBlocks(blocks, style);
  };

  const walk = (nodes: TreeNode[], depth: number): BodyItem[] => {
    const items: BodyItem[] = [];
    let previousWasScene = false;

    for (const node of nodes) {
      if (isExcluded(node.path, settings.excluded)) continue;

      if (node.kind === "folder") {
        const inner = walk(node.children ?? [], depth + 1);
        if (!inner.some((i) => i.k === "blocks")) continue;
        const hasDirectDocs = (node.children ?? []).some(
          (c) => c.kind === "document" && !isExcluded(c.path, settings.excluded) && (docs[c.path] ?? "").trim() !== "",
        );
        let text = node.title;
        if (settings.numberChapters && hasDirectDocs) {
          chapterNumber += 1;
          if (!ALREADY_NUMBERED.test(node.title)) text = `${settings.chapterLabel} ${chapterNumber}: ${node.title}`;
        }
        items.push({ k: "heading", level: Math.min(depth + 1, 3) as 1 | 2 | 3, text }, ...inner);
        previousWasScene = false;
      } else if (node.kind === "document") {
        const blocks = blocksOf(node.path);
        if (!blocks.length) continue;
        if (depth === 0) {
          // A document directly in the Manuscript is a standalone section such as a prologue.
          items.push({ k: "heading", level: 1, text: node.title }, { k: "blocks", blocks });
          previousWasScene = false;
        } else {
          if (previousWasScene) items.push({ k: "break" });
          if (settings.sceneTitles) items.push({ k: "heading", level: 3, text: node.title });
          items.push({ k: "blocks", blocks });
          previousWasScene = true;
        }
      }
    }
    return items;
  };

  const fix = (value: string | undefined) => smarten(value ?? "", style);
  const language = languageOf(meta.language);
  const body = walk(childrenOf(tree, "Manuscript"), 0);
  const maps = settings.maps ? (input.extras?.maps ?? []) : [];
  if (maps.length) {
    body.push({ k: "heading", level: 1, text: MAPS_LABEL[language.lang] ?? "Maps" });
    for (const map of maps) {
      body.push({ k: "heading", level: 2, text: map.title }, { k: "blocks", blocks: [{ t: "img", asset: map.asset, alt: map.title, width: 100, align: "center" }] });
    }
  }
  return {
    meta: {
      title: fix(meta.title),
      subtitle: fix(meta.subtitle),
      author: meta.author,
      copyright: fix(meta.copyright),
      dedication: fix(meta.dedication),
      language,
    },
    body,
    cover: settings.cover ? input.extras?.cover : undefined,
    wordCount,
    settings: { ...DEFAULT_EXPORT, ...settings },
    images: {},
  };
}
