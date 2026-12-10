import JSZip from "jszip";
import { bookCss, escapeXml, frontMatterHtml, splitSections, tocHtml } from "./html";
import type { Book } from "./ir";
import { CONTENTS_LABEL } from "./typst";

const XHTML_HEAD = (title: string, lang: string) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">\n<head><meta charset="utf-8"/><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>\n<body>\n`;
const XHTML_FOOT = "\n</body>\n</html>\n";
const EPUB_MIME = { png: "image/png", jpg: "image/jpeg", gif: "image/gif" } as const;

function bookId(book: Book): string {
  // Stable identifier so re-exporting the same book keeps the same id in e-readers.
  let hash = 0;
  for (const ch of book.meta.title + book.meta.author) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `urn:book:${(hash >>> 0).toString(16)}`;
}

export async function toEpub(book: Book, now = new Date()): Promise<Uint8Array> {
  const { meta, settings: s } = book;
  const lang = meta.language.lang;
  // Each picture becomes a file in the book: images/img-1.png, …
  const pictures = Object.entries(book.images).map(([asset, img], i) => ({ asset, img, file: `images/img-${i + 1}.${img.ext}`, id: `img${i + 1}` }));
  const { sections, toc } = splitSections(book.body, s.sceneBreak, (asset) => pictures.find((p) => p.asset === asset)?.file);

  interface Item {
    id: string;
    file: string;
    title: string;
    html: string;
    nav?: boolean;
  }
  const items: Item[] = [];

  const cover = book.cover ? pictures.find((p) => p.asset === book.cover) : undefined;
  const front = frontMatterHtml(book, cover?.file);
  if (front) items.push({ id: "front", file: "front.xhtml", title: meta.title, html: front });

  sections.forEach((section, i) => {
    const file = `chapter-${String(i + 1).padStart(3, "0")}.xhtml`;
    items.push({ id: `c${i + 1}`, file, title: section.title || meta.title, html: section.html });
  });

  const fileOfAnchor = (anchor: string) => {
    const index = sections.findIndex((sec) => sec.html.includes(`id="${anchor}"`));
    return `${items.find((it) => it.id === `c${index + 1}`)?.file ?? "front.xhtml"}#${anchor}`;
  };
  const navBody = s.toc ? tocHtml(book, toc, fileOfAnchor) : "";
  const nav = `${XHTML_HEAD(CONTENTS_LABEL[lang] ?? "Contents", lang)}${
    navBody || `<nav epub:type="toc" id="toc"><ol>${items.map((it) => `<li><a href="${it.file}">${escapeXml(it.title)}</a></li>`).join("")}</ol></nav>`
  }${XHTML_FOOT}`;

  const manifest = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="css" href="styles.css" media-type="text/css"/>`,
    ...items.map((it) => `<item id="${it.id}" href="${it.file}" media-type="application/xhtml+xml"/>`),
    ...pictures.map((p) => `<item id="${p.id}" href="${p.file}" media-type="${EPUB_MIME[p.img.ext]}"${p === cover ? ' properties="cover-image"' : ""}/>`),
  ].join("\n    ");
  const spine = [
    ...(items.some((it) => it.id === "front") ? [`<itemref idref="front"/>`] : []),
    ...(s.toc ? [`<itemref idref="nav"/>`] : []),
    ...items.filter((it) => it.id !== "front").map((it) => `<itemref idref="${it.id}"/>`),
  ].join("\n    ");

  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(bookId(book))}</dc:identifier>
    <dc:title>${escapeXml(meta.title)}</dc:title>
    <dc:creator>${escapeXml(meta.author)}</dc:creator>
    <dc:language>${lang}</dc:language>
    ${cover ? `<meta name="cover" content="${cover.id}"/>` : ""}
    <meta property="dcterms:modified">${now.toISOString().replace(/\.\d+Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine>
    ${spine}
  </spine>
</package>
`;

  const zip = new JSZip();
  // The mimetype entry must come first and be stored uncompressed.
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n`,
  );
  zip.file("OEBPS/content.opf", opf);
  zip.file("OEBPS/nav.xhtml", nav);
  zip.file("OEBPS/styles.css", bookCss(book).replace(/max-width: 38em; padding: 2em 1.2em;/, "padding: 0 .5em;"));
  for (const it of items) zip.file(`OEBPS/${it.file}`, `${XHTML_HEAD(it.title, lang)}${it.html}${XHTML_FOOT}`);
  for (const p of pictures) zip.file(`OEBPS/${p.file}`, p.img.data);

  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/epub+zip" });
}
