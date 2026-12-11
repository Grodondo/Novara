import type { Block, BodyItem, Book, Inline } from "./ir";
import { fontOf } from "./options";
import { CONTENTS_LABEL } from "./typst";

export function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function inlinesToHtml(list: Inline[]): string {
  return list
    .map((node) => {
      switch (node.t) {
        case "text":
          return escapeXml(node.text);
        case "em":
          return `<em>${inlinesToHtml(node.c)}</em>`;
        case "strong":
          return `<strong>${inlinesToHtml(node.c)}</strong>`;
        case "del":
          return `<del>${inlinesToHtml(node.c)}</del>`;
        case "u":
          return `<u>${inlinesToHtml(node.c)}</u>`;
        case "code":
          return `<code>${escapeXml(node.text)}</code>`;
        case "br":
          return "<br/>";
      }
    })
    .join("");
}

export type ImageSrc = (asset: string) => string | undefined;

export function blocksToHtml(list: Block[], breakGlyph: string, imageSrc?: ImageSrc): string {
  return list
    .map((block) => {
      switch (block.t) {
        case "p":
          return `<p${block.align ? ` style="text-align:${block.align}"` : ""}>${inlinesToHtml(block.c)}</p>`;
        case "h":
          return `<h4${block.align ? ` style="text-align:${block.align}"` : ""}>${inlinesToHtml(block.c)}</h4>`;
        case "quote":
          return `<blockquote>${blocksToHtml(block.c, breakGlyph, imageSrc)}</blockquote>`;
        case "list": {
          const tag = block.ordered ? "ol" : "ul";
          return `<${tag}>${block.items.map((item) => `<li>${blocksToHtml(item, breakGlyph, imageSrc)}</li>`).join("")}</${tag}>`;
        }
        case "hr":
          return `<p class="break">${escapeXml(breakGlyph)}</p>`;
        case "code":
          return `<pre>${escapeXml(block.text)}</pre>`;
        case "img": {
          const src = imageSrc?.(block.asset);
          return src ? `<figure class="picture ${block.align}"><img src="${escapeXml(src)}" alt="${escapeXml(block.alt)}" style="width:${block.width}%"/></figure>` : "";
        }
      }
    })
    .join("\n");
}

export interface HtmlSection {
  /** Heading that opens the section (level 1), if any. */
  id: string;
  title: string;
  html: string;
}

export interface TocEntry {
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

/** Splits the body at level-1 headings so EPUB can use one file per chapter. */
export function splitSections(body: BodyItem[], breakGlyph: string, imageSrc?: ImageSrc): { sections: HtmlSection[]; toc: TocEntry[] } {
  const sections: HtmlSection[] = [];
  const toc: TocEntry[] = [];
  let current: HtmlSection | null = null;
  let counter = 0;

  const start = (title: string, id: string) => {
    current = { id, title, html: "" };
    sections.push(current);
  };

  for (const item of body) {
    if (item.k === "heading") {
      const id = `h${++counter}`;
      if (item.level === 1 || !current) start(item.text, id);
      if (item.level <= 2) toc.push({ id, level: item.level, text: item.text });
      current!.html += `<h${item.level} id="${id}">${escapeXml(item.text)}</h${item.level}>\n`;
    } else {
      if (!current) start("", `s${++counter}`);
      current!.html += item.k === "break" ? `<p class="break">${escapeXml(breakGlyph)}</p>\n` : `${blocksToHtml(item.blocks, breakGlyph, imageSrc)}\n`;
    }
  }
  return { sections, toc };
}

export function bookCss(book: Book): string {
  const s = book.settings;
  return `body { font-family: ${fontOf(s.font).css}; line-height: ${s.lineSpacing.toFixed(2)}; margin: 0 auto; max-width: 38em; padding: 2em 1.2em; }
h1 { text-align: center; font-size: 1.6em; margin: 3em 0 1.4em; ${s.chapterNewPage ? "page-break-before: always; break-before: page;" : ""} }
h2 { text-align: center; font-size: 1.25em; margin: 2em 0 1em; }
h3, h4 { text-align: center; font-style: italic; font-size: 1em; margin: 1.4em 0 .8em; }
p { margin: 0; text-align: ${s.justify ? "justify" : "left"}; ${s.indent ? "text-indent: 1.4em;" : "margin-bottom: .9em;"} }
h1 + p, h2 + p, h3 + p, p.break + p, blockquote p:first-child { text-indent: 0; }
p.break { text-align: center; text-indent: 0; margin: 1.1em 0; }
blockquote { margin: 1em 1.6em; } blockquote p { text-indent: 0; }
figure.picture { margin: 1.2em 0; text-align: center; page-break-inside: avoid; break-inside: avoid; } figure.picture.left { text-align: left; } figure.picture.right { text-align: right; } figure.picture img { max-width: 100%; height: auto; }
.cover { text-align: center; margin: 0; page-break-after: always; break-after: page; } .cover img { max-width: 100%; max-height: 96vh; height: auto; }
.title-page { text-align: center; margin: 25vh 0 10vh; page-break-after: always; break-after: page; }
.title-page h1 { margin: 0 0 .3em; font-size: 2.4em; page-break-before: auto; break-before: auto; }
.title-page .subtitle { font-style: italic; font-size: 1.2em; }
.title-page .author { margin-top: 2.4em; font-variant: small-caps; font-size: 1.25em; text-indent: 0; text-align: center; }
.copyright { font-size: .85em; margin: 6em 0; page-break-after: always; break-after: page; } .copyright p { text-indent: 0; }
.dedication { text-align: center; font-style: italic; margin: 25vh 0; page-break-after: always; break-after: page; } .dedication p { text-align: center; text-indent: 0; }
nav.toc ol { list-style: none; padding-left: 0; } nav.toc ol ol { padding-left: 1.4em; } nav.toc a { text-decoration: none; color: inherit; }
nav.toc { page-break-after: always; break-after: page; }`;
}

export function frontMatterHtml(book: Book, coverSrc?: string): string {
  const { meta, settings: s } = book;
  const parts: string[] = [];
  if (coverSrc) parts.push(`<section class="cover"><img src="${escapeXml(coverSrc)}" alt="${escapeXml(meta.title)}"/></section>`);
  if (s.titlePage) {
    parts.push(
      `<section class="title-page"><h1>${escapeXml(meta.title)}</h1>${meta.subtitle ? `<p class="subtitle">${escapeXml(meta.subtitle)}</p>` : ""}${meta.author ? `<p class="author">${escapeXml(meta.author)}</p>` : ""}</section>`,
    );
  }
  if (s.copyrightPage && meta.copyright.trim()) {
    parts.push(
      `<section class="copyright">${meta.copyright
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeXml(p.trim())}</p>`)
        .join("")}</section>`,
    );
  }
  if (s.dedication && meta.dedication.trim()) {
    parts.push(`<section class="dedication"><p>${escapeXml(meta.dedication.trim())}</p></section>`);
  }
  return parts.join("\n");
}

export function tocHtml(book: Book, toc: TocEntry[], href: (id: string) => string): string {
  if (!toc.length) return "";
  const label = CONTENTS_LABEL[book.meta.language.lang] ?? "Contents";
  let html = `<nav class="toc" epub:type="toc" id="toc"><h2>${escapeXml(label)}</h2><ol>`;
  // A chapter's sub-entries go in a list inside the chapter's own item; a list only ever holds items.
  let item = false;
  let sub = false;
  for (const entry of toc) {
    const link = `<a href="${href(entry.id)}">${escapeXml(entry.text)}</a>`;
    if (entry.level === 1 || !item) {
      if (sub) html += "</ol>";
      if (item) html += "</li>";
      html += `<li>${link}`;
      item = true;
      sub = false;
    } else {
      if (!sub) html += "<ol>";
      html += `<li>${link}</li>`;
      sub = true;
    }
  }
  if (sub) html += "</ol>";
  if (item) html += "</li>";
  return html + "</ol></nav>";
}

const MIME = { png: "image/png", jpg: "image/jpeg", gif: "image/gif" } as const;

/** Standard base64 of some bytes, in chunks so large pictures don't overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function toHtml(book: Book): string {
  // The web page is one file, so its pictures travel inside it.
  const imageSrc: ImageSrc = (asset) => {
    const img = book.images[asset];
    return img ? `data:${MIME[img.ext]};base64,${toBase64(img.data)}` : undefined;
  };
  const { sections, toc } = splitSections(book.body, book.settings.sceneBreak, imageSrc);
  const toc2 = book.settings.toc ? tocHtml(book, toc, (id) => `#${id}`).replace(' epub:type="toc"', "") : "";
  return `<!doctype html>
<html lang="${book.meta.language.lang}">
<head><meta charset="utf-8"><title>${escapeXml(book.meta.title)}</title>
<meta name="author" content="${escapeXml(book.meta.author)}">
<style>${bookCss(book)}</style></head>
<body>
${frontMatterHtml(book, book.cover ? imageSrc(book.cover) : undefined)}
${toc2}
${sections.map((s) => s.html).join("\n")}
</body></html>
`;
}
