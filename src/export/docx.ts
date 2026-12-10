import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  TableOfContents,
  TabStopType,
  TextRun,
  type ISectionOptions,
  type IParagraphOptions,
} from "docx";
import type { Block, Book, Inline } from "./ir";
import { fontOf, marginsFor, PAGE_SIZES } from "./options";
import { CONTENTS_LABEL } from "./typst";

const TWIPS_PER_INCH = 1440;
const twips = (inches: number) => Math.round(inches * TWIPS_PER_INCH);

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: object;
}

function runs(list: Inline[], font: string, style: RunStyle = {}): TextRun[] {
  return list.flatMap((node): TextRun[] => {
    switch (node.t) {
      case "text":
        return [new TextRun({ text: node.text, ...style })];
      case "em":
        return runs(node.c, font, { ...style, italics: true });
      case "strong":
        return runs(node.c, font, { ...style, bold: true });
      case "del":
        return runs(node.c, font, { ...style, strike: true });
      case "u":
        return runs(node.c, font, { ...style, underline: {} });
      case "code":
        return [new TextRun({ text: node.text, font: "Courier New", ...style })];
      case "br":
        return [new TextRun({ break: 1 })];
    }
  });
}

const HEADING_LEVELS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

export async function toDocx(book: Book): Promise<Uint8Array> {
  const { meta, body, settings: s } = book;
  const font = fontOf(s.font).word;
  const size = PAGE_SIZES[s.pageSize];
  const m = marginsFor(s.pageSize, s.margins);
  const manuscript = s.preset === "manuscript";
  const line = Math.round(240 * s.lineSpacing);
  const numbering: { reference: string; levels: object[] }[] = [
    { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
  ];

  /** Paragraph that follows a heading or scene break is not indented. */
  let flush = true;

  const blockParagraphs = (list: Block[], quoted = false): Paragraph[] =>
    list.flatMap((block): Paragraph[] => {
      switch (block.t) {
        case "p": {
          const options: IParagraphOptions = {
            children: runs(block.c, font, quoted ? { italics: true } : {}),
            alignment: ALIGN[block.align ?? ""] ?? (s.justify && !quoted ? AlignmentType.JUSTIFIED : AlignmentType.LEFT),
            spacing: { line, lineRule: LineRuleType.AUTO, after: s.indent ? 0 : 160 },
            indent: quoted ? { left: 720, right: 360 } : s.indent && !flush ? { firstLine: 480 } : undefined,
          };
          flush = false;
          return [new Paragraph(options)];
        }
        case "h":
          flush = true;
          return [
            new Paragraph({
              children: runs(block.c, font, { bold: true }),
              alignment: AlignmentType.CENTER,
              spacing: { before: 280, after: 180 },
              keepNext: true,
            }),
          ];
        case "quote":
          return blockParagraphs(block.c, true);
        case "list": {
          const reference = block.ordered ? `ol-${numbering.length}` : "bullets";
          if (block.ordered) {
            numbering.push({
              reference,
              levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }],
            });
          }
          return block.items.flatMap((item) =>
            item.flatMap((b) =>
              b.t === "p"
                ? [new Paragraph({ children: runs(b.c, font), numbering: { reference, level: 0 }, spacing: { line, lineRule: LineRuleType.AUTO } })]
                : blockParagraphs([b]),
            ),
          );
        }
        case "hr":
          flush = true;
          return [sceneBreak()];
        case "code":
          return block.text.split("\n").map((l) => new Paragraph({ children: [new TextRun({ text: l, font: "Courier New" })] }));
        case "img": {
          const img = book.images[block.asset];
          if (!img) return [];
          const contentWidth = (size.widthIn - m.inside - m.outside) * 96;
          const width = Math.max(24, Math.round((contentWidth * block.width) / 100));
          const height = Math.max(24, Math.round((width * img.height) / img.width));
          flush = true;
          return [
            new Paragraph({
              children: [new ImageRun({ type: img.ext, data: img.data, transformation: { width, height }, altText: { name: block.asset, title: block.alt, description: block.alt } })],
              alignment: block.align === "left" ? AlignmentType.LEFT : block.align === "right" ? AlignmentType.RIGHT : AlignmentType.CENTER,
              spacing: { before: 160, after: 160 },
              keepNext: false,
            }),
          ];
        }
      }
    });

  const sceneBreak = () =>
    new Paragraph({
      children: [new TextRun({ text: s.sceneBreak })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 240 },
    });

  const page = {
    size: { width: twips(size.widthIn), height: twips(size.heightIn) },
    margin: { top: twips(m.top), bottom: twips(m.bottom), left: twips(m.inside), right: twips(m.outside) },
  };

  // Front matter
  const front: Paragraph[] = [];
  if (s.titlePage) {
    if (manuscript) {
      front.push(
        new Paragraph({ children: [new TextRun({ text: meta.author }), new TextRun({ text: `\tAbout ${Math.max(100, Math.round(book.wordCount / 100) * 100).toLocaleString("en-US")} words` })], tabStops: [{ type: TabStopType.RIGHT, position: twips(size.widthIn - m.inside - m.outside) }] }),
        new Paragraph({ children: [new TextRun({ text: meta.title.toUpperCase() })], alignment: AlignmentType.CENTER, spacing: { before: 4200, after: 240 } }),
        ...(meta.subtitle ? [new Paragraph({ children: [new TextRun({ text: meta.subtitle })], alignment: AlignmentType.CENTER })] : []),
        new Paragraph({ children: [new TextRun({ text: `by ${meta.author}` })], alignment: AlignmentType.CENTER, spacing: { before: 240 } }),
      );
    } else {
      front.push(
        new Paragraph({ children: [new TextRun({ text: meta.title, bold: true, size: 60 })], alignment: AlignmentType.CENTER, spacing: { before: 3600, after: 200 } }),
        ...(meta.subtitle ? [new Paragraph({ children: [new TextRun({ text: meta.subtitle, italics: true, size: 28 })], alignment: AlignmentType.CENTER })] : []),
        ...(meta.author ? [new Paragraph({ children: [new TextRun({ text: meta.author, smallCaps: true, size: 30 })], alignment: AlignmentType.CENTER, spacing: { before: 800 } })] : []),
      );
    }
  }

  const copyrightParagraphs =
    s.copyrightPage && meta.copyright.trim()
      ? meta.copyright.split(/\n{2,}/).map((p, i) => new Paragraph({ children: [new TextRun({ text: p.trim(), size: 18 })], pageBreakBefore: i === 0, spacing: { before: i === 0 ? 6000 : 120 } }))
      : [];
  const dedicationParagraphs =
    s.dedication && meta.dedication.trim()
      ? [new Paragraph({ children: [new TextRun({ text: meta.dedication.trim(), italics: true })], alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { before: 4200 } })]
      : [];
  const hasHeadings = body.some((i) => i.k === "heading" && i.level <= 2);
  const tocParagraphs =
    s.toc && hasHeadings
      ? [
          new Paragraph({ children: [new TextRun({ text: CONTENTS_LABEL[meta.language.lang] ?? "Contents", bold: true, size: 32 })], alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { after: 300 } }),
          new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }),
        ]
      : [];

  // Body
  const bodyParagraphs: Paragraph[] = [];
  for (const item of body) {
    if (item.k === "heading") {
      flush = true;
      bodyParagraphs.push(
        new Paragraph({
          heading: HEADING_LEVELS[item.level - 1],
          children: [new TextRun({ text: item.text })],
          alignment: AlignmentType.CENTER,
          pageBreakBefore: item.level === 1 && s.chapterNewPage,
          spacing: { before: item.level === 1 ? (s.chapterNewPage ? 2400 : 720) : 360, after: item.level === 1 ? 480 : 240 },
          keepNext: true,
        }),
      );
    } else if (item.k === "break") {
      flush = true;
      bodyParagraphs.push(sceneBreak());
    } else {
      bodyParagraphs.push(...blockParagraphs(item.blocks));
    }
  }

  const lastName = meta.author.trim().split(/\s+/).pop() ?? "";
  const pageNumberRun = () => new TextRun({ children: [PageNumber.CURRENT] });
  const headers: ISectionOptions["headers"] = manuscript
    ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${lastName} / ${meta.title.toUpperCase()} / ` }), pageNumberRun()] })] }) }
    : s.runningHeader
      ? {
          default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: meta.title, smallCaps: true, size: 18 })] })] }),
          even: new Header({ children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [new TextRun({ text: meta.author, smallCaps: true, size: 18 })] })] }),
        }
      : undefined;
  const footers: ISectionOptions["footers"] =
    s.pageNumbers && !manuscript
      ? { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [pageNumberRun()] })] }), even: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [pageNumberRun()] })] }) }
      : undefined;

  const frontChildren = [...front, ...copyrightParagraphs, ...dedicationParagraphs, ...tocParagraphs];
  const sections: ISectionOptions[] = [];
  const coverImage = book.cover ? book.images[book.cover] : undefined;
  if (coverImage) {
    // The cover fills a page of its own, with no margins.
    const pageW = size.widthIn * 96;
    const pageH = size.heightIn * 96;
    const k = Math.min(pageW / coverImage.width, pageH / coverImage.height);
    sections.push({
      properties: { page: { size: page.size, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: [
        new Paragraph({
          children: [new ImageRun({ type: coverImage.ext, data: coverImage.data, transformation: { width: Math.floor(coverImage.width * k), height: Math.floor(coverImage.height * k) }, altText: { name: "Cover", title: meta.title, description: "Cover" } })],
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
        }),
      ],
    });
  }
  if (frontChildren.length) {
    sections.push({ properties: { page }, children: frontChildren });
  }
  sections.push({
    properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
    headers,
    footers,
    children: bodyParagraphs.length ? bodyParagraphs : [new Paragraph({})],
  });

  const heading = (sizePt: number, extra: Record<string, unknown> = {}) => ({
    run: { font, size: sizePt * 2, bold: true, color: "000000", ...extra },
    paragraph: { alignment: AlignmentType.CENTER, keepNext: true },
  });

  const doc = new Document({
    creator: meta.author,
    title: meta.title,
    description: meta.subtitle,
    evenAndOddHeaderAndFooters: !manuscript && s.runningHeader,
    features: { updateFields: tocParagraphs.length > 0 },
    styles: {
      default: {
        document: { run: { font, size: Math.round(s.fontSize * 2) }, paragraph: { spacing: { line, lineRule: LineRuleType.AUTO } } },
        heading1: heading(Math.round(s.fontSize * 1.6)),
        heading2: heading(Math.round(s.fontSize * 1.25)),
        heading3: heading(s.fontSize, { italics: true, bold: false }),
      },
    },
    numbering: { config: numbering as never },
    sections,
  });

  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
