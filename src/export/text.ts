import type { Block, Book, Inline } from "./ir";

function mdInlines(list: Inline[]): string {
  return list
    .map((node) => {
      switch (node.t) {
        case "text":
          return node.text.replace(/([\\*_`~])/g, "\\$1");
        case "em":
          return `*${mdInlines(node.c)}*`;
        case "strong":
          return `**${mdInlines(node.c)}**`;
        case "del":
          return `~~${mdInlines(node.c)}~~`;
        case "u":
          return mdInlines(node.c);
        case "code":
          return `\`${node.text}\``;
        case "br":
          return "  \n";
      }
    })
    .join("");
}

function mdBlocks(list: Block[], glyph: string): string {
  return list
    .map((block) => {
      switch (block.t) {
        case "p":
          return mdInlines(block.c);
        case "h":
          return `${"#".repeat(Math.min(6, block.level + 3))} ${mdInlines(block.c)}`;
        case "quote":
          return mdBlocks(block.c, glyph)
            .split("\n")
            .map((l) => `> ${l}`)
            .join("\n");
        case "list":
          return block.items.map((item, i) => `${block.ordered ? `${i + 1}.` : "-"} ${mdBlocks(item, glyph).replace(/\n\n/g, "\n  ")}`).join("\n");
        case "hr":
          return glyph;
        case "code":
          return "```\n" + block.text + "\n```";
        case "img":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

export function toMarkdown(book: Book): string {
  const { meta, body, settings: s } = book;
  const parts: string[] = [`# ${meta.title}`];
  if (meta.subtitle) parts.push(`*${meta.subtitle}*`);
  if (meta.author) parts.push(`**${meta.author}**`);
  if (s.dedication && meta.dedication.trim()) parts.push(`*${meta.dedication.trim()}*`);
  for (const item of body) {
    if (item.k === "heading") parts.push(`${"#".repeat(item.level + 1)} ${item.text}`);
    else if (item.k === "break") parts.push(s.sceneBreak);
    else parts.push(mdBlocks(item.blocks, s.sceneBreak));
  }
  if (s.copyrightPage && meta.copyright.trim()) parts.push(`---\n\n${meta.copyright.trim()}`);
  return parts.join("\n\n") + "\n";
}

function plainInlines(list: Inline[]): string {
  return list
    .map((node) => (node.t === "text" || node.t === "code" ? node.text : node.t === "br" ? "\n" : plainInlines(node.c)))
    .join("");
}

function plainBlocks(list: Block[], glyph: string): string {
  return list
    .map((block) => {
      switch (block.t) {
        case "p":
          return plainInlines(block.c);
        case "h":
          return plainInlines(block.c).toUpperCase();
        case "quote":
          return plainBlocks(block.c, glyph)
            .split("\n")
            .map((l) => (l ? `    ${l}` : l))
            .join("\n");
        case "list":
          return block.items.map((item, i) => `${block.ordered ? `${i + 1}.` : "-"} ${plainBlocks(item, glyph)}`).join("\n");
        case "hr":
          return glyph;
        case "code":
          return block.text;
        case "img":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

export function toPlainText(book: Book): string {
  const { meta, body, settings: s } = book;
  const parts: string[] = [meta.title.toUpperCase()];
  if (meta.subtitle) parts.push(meta.subtitle);
  if (meta.author) parts.push(meta.author);
  for (const item of body) {
    if (item.k === "heading") parts.push(item.level === 1 ? item.text.toUpperCase() : item.text);
    else if (item.k === "break") parts.push(s.sceneBreak);
    else parts.push(plainBlocks(item.blocks, s.sceneBreak));
  }
  return parts.join("\n\n") + "\n";
}
