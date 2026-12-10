import type { Block, Book, Inline } from "./ir";
import { fontOf, marginsFor, PAGE_SIZES } from "./options";

export const CONTENTS_LABEL: Record<string, string> = {
  en: "Contents",
  es: "Índice",
  fr: "Table des matières",
  de: "Inhalt",
  pt: "Sumário",
  it: "Indice",
};

const BY_LABEL: Record<string, string> = { en: "by", es: "de", fr: "par", de: "von", pt: "de", it: "di" };

/** A Typst string literal. Text is always emitted as `#"..."`, so no markup character can be misread. */
export function typstString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n")}"`;
}

const text = (value: string) => `#${typstString(value)}`;

function inlines(list: Inline[]): string {
  return list
    .map((node) => {
      switch (node.t) {
        case "text":
          return text(node.text);
        case "em":
          return `#emph[${inlines(node.c)}]`;
        case "strong":
          return `#strong[${inlines(node.c)}]`;
        case "del":
          return `#strike[${inlines(node.c)}]`;
        case "u":
          return `#underline[${inlines(node.c)}]`;
        case "code":
          return `#raw(${typstString(node.text)})`;
        case "br":
          return "#linebreak()";
      }
    })
    .join("");
}

const BREAK = (glyph: string) =>
  `#block(width: 100%, above: 1.1em, below: 1.1em, breakable: false)[#align(center)[${text(glyph)}]]\n\n`;

function blocks(list: Block[], glyph: string, available?: ReadonlySet<string>): string {
  return list
    .map((block) => {
      switch (block.t) {
        case "p":
          return block.align && block.align !== "justify"
            ? `#align(${block.align})[#par(first-line-indent: 0pt)[${inlines(block.c)}]]\n\n`
            : `${inlines(block.c)}\n\n`;
        case "h":
          return `#block(width: 100%, above: 1.4em, below: 0.9em)[#align(${block.align ?? "center"})[#strong[${inlines(block.c)}]]]\n\n`;
        case "quote":
          return `#pad(left: 1.6em, right: 1em)[#set par(first-line-indent: 0pt)\n${blocks(block.c, glyph, available)}]\n\n`;
        case "list": {
          const items = block.items.map((item) => `[${blocks(item, glyph, available)}]`).join(", ");
          return `#${block.ordered ? "enum" : "list"}(tight: true, ${items})\n\n`;
        }
        case "hr":
          return BREAK(glyph);
        case "code":
          return `#block(raw(${typstString(block.text)}, block: true))\n\n`;
        case "img":
          // Skipped when the file could not be found, rather than failing the whole book.
          return available && !available.has(block.asset)
            ? ""
            : `#block(width: 100%, above: 0.9em, below: 0.9em, breakable: false)[#align(${block.align})[#image(${typstString(block.asset)}, width: ${block.width}%)]]\n\n`;
      }
    })
    .join("");
}

const inch = (n: number) => `${Number(n.toFixed(3))}in`;

/** `available` lists the pictures that could be found; pictures not in it are left out. Omit it to include all. */
export function toTypst(book: Book, available?: ReadonlySet<string>): string {
  const { meta, body, settings: s } = book;
  const font = fontOf(s.font);
  const size = PAGE_SIZES[s.pageSize];
  const m = marginsFor(s.pageSize, s.margins);
  const manuscript = s.preset === "manuscript";
  const lang = meta.language;
  const leading = Math.max(0.3, 0.65 + (s.lineSpacing - 1.2) * 1.2);
  const fonts = `(${font.typst.map(typstString).join(", ")},)`;
  const hasHeadings = body.some((i) => i.k === "heading" && i.level <= 2);
  const out: string[] = [];

  out.push(`#set document(title: ${typstString(meta.title)}, author: ${typstString(meta.author)})`);
  out.push(
    `#set text(font: ${fonts}, size: ${s.fontSize}pt, lang: ${typstString(lang.lang)}${lang.region ? `, region: ${typstString(lang.region)}` : ""}, hyphenate: ${s.justify})`,
  );
  out.push(
    `#set par(justify: ${s.justify}, leading: ${leading.toFixed(2)}em, spacing: ${(s.indent ? leading : 1.1).toFixed(2)}em, first-line-indent: ${s.indent ? "(amount: 1.4em, all: false)" : "0pt"})`,
  );
  out.push(
    `#set page(width: ${inch(size.widthIn)}, height: ${inch(size.heightIn)}, margin: (top: ${inch(m.top)}, bottom: ${inch(m.bottom)}, inside: ${inch(m.inside)}, outside: ${inch(m.outside)}), numbering: none)`,
  );

  const opener = s.chapterNewPage ? "pagebreak(weak: true)\n  v(16%)" : "v(2.2em)";
  out.push(`#show heading.where(level: 1): it => {
  ${opener}
  align(center, text(size: 1.55em, weight: "bold", it.body))
  v(1.8em)
}
#show heading.where(level: 2): it => {
  v(1.8em, weak: true)
  align(center, text(size: 1.25em, weight: "bold", it.body))
  v(1em)
}
#show heading.where(level: 3): it => {
  v(1.4em, weak: true)
  align(center, text(size: 1em, style: "italic", it.body))
  v(0.8em)
}`);

  if (book.cover && (!available || available.has(book.cover))) {
    out.push(`#page(margin: 0pt, numbering: none, header: none, footer: none)[#image(${typstString(book.cover)}, width: 100%, height: 100%, fit: "cover")]`);
  }

  // Front matter
  if (s.titlePage) {
    if (manuscript) {
      const approx = Math.max(100, Math.round(book.wordCount / 100) * 100).toLocaleString("en-US");
      out.push(`#grid(columns: (1fr, 1fr), align(left)[${text(meta.author)}], align(right)[${text(`About ${approx} words`)}])
#v(1fr)
#align(center)[#upper[${text(meta.title)}]${meta.subtitle ? `\\ ${text(meta.subtitle)}` : ""}${meta.author ? `\\ \\ ${text(BY_LABEL[lang.lang] ?? "by")}\\ ${text(meta.author)}` : ""}]
#v(1fr)
#pagebreak(weak: true)`);
    } else {
      out.push(`#align(center + horizon)[
  #text(size: 2.5em, weight: "bold")[${text(meta.title)}]${meta.subtitle ? `\n  #v(0.7em)\n  #text(size: 1.2em, style: "italic")[${text(meta.subtitle)}]` : ""}${meta.author ? `\n  #v(2.6em)\n  #text(size: 1.25em)[#smallcaps[${text(meta.author)}]]` : ""}
]
#pagebreak(weak: true)`);
    }
  }
  if (s.copyrightPage && meta.copyright.trim()) {
    out.push(`#v(1fr)
#text(size: 0.85em)[#set par(first-line-indent: 0pt, justify: false)
${meta.copyright
  .split(/\n{2,}/)
  .map((p) => text(p.trim()))
  .join("\n\n")}]
#pagebreak(weak: true)`);
  }
  if (s.dedication && meta.dedication.trim()) {
    out.push(`#align(center + horizon)[#emph[${text(meta.dedication.trim())}]]
#pagebreak(weak: true)`);
  }
  if (s.toc && hasHeadings) {
    out.push(`#outline(title: ${typstString(CONTENTS_LABEL[lang.lang] ?? "Contents")}, depth: 2)
#pagebreak(weak: true)`);
  }

  // Numbered pages start with the story.
  const header = manuscript
    ? `header: align(right)[${text(`${meta.author.split(/\s+/).pop() ?? ""} / ${meta.title.toUpperCase()} / `)}#context counter(page).display()]`
    : s.runningHeader
      ? `header: context {
    let p = here().page()
    let opener = query(heading.where(level: 1)).any(h => h.location().page() == p)
    if opener { none } else if calc.odd(p) { align(right, text(size: 0.85em, smallcaps(${typstString(meta.title)}))) } else { align(left, text(size: 0.85em, smallcaps(${typstString(meta.author)}))) }
  }`
      : "header: none";
  const footer = s.pageNumbers && !manuscript ? `footer: context align(center, counter(page).display())` : "footer: none";
  out.push(`#set page(numbering: "1", ${header}, ${footer})
#counter(page).update(1)`);

  // Body
  const parts: string[] = [];
  for (const item of body) {
    if (item.k === "heading") parts.push(`#heading(level: ${item.level})[${text(item.text)}]\n\n`);
    else if (item.k === "break") parts.push(BREAK(s.sceneBreak));
    else parts.push(blocks(item.blocks, s.sceneBreak, available));
  }
  out.push(parts.join(""));

  return out.join("\n\n") + "\n";
}
