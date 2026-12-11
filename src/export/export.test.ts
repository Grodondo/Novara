// @vitest-environment happy-dom
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { languageOf } from "../lib/languages";
import type { ProjectMeta, TreeNode } from "../lib/types";
import { compileBook } from "./compile";
import { toDocx } from "./docx";
import { toEpub } from "./epub";
import { toHtml } from "./html";
import { DEFAULT_EXPORT, withPreset, type ExportSettings } from "./options";
import { toMarkdown, toPlainText } from "./text";
import { toTypst, typstString } from "./typst";

const doc = (path: string): TreeNode => ({ path, name: path.split("/").pop()! + ".md", title: path.split("/").pop()!, kind: "document" });
const folder = (path: string, children: TreeNode[]): TreeNode => ({
  path,
  name: path.split("/").pop()!,
  title: path.split("/").pop()!,
  kind: "folder",
  children,
});

const tree: TreeNode[] = [
  folder("Manuscript", [
    doc("Manuscript/Prologue"),
    folder("Manuscript/The Harbour", [doc("Manuscript/The Harbour/s1"), doc("Manuscript/The Harbour/s2"), doc("Manuscript/The Harbour/empty")]),
    folder("Manuscript/Draft notes", [doc("Manuscript/Draft notes/n")]),
    folder("Manuscript/Empty chapter", []),
  ]),
];
const docs: Record<string, string> = {
  "Manuscript/Prologue": '<p>It began with a "storm" &amp; a <em>secret</em>.</p>',
  "Manuscript/The Harbour/s1":
    '<p>Ellie said, "Don\'t #panic [yet]."</p><p style="text-align: center">Second <strong>bold</strong> paragraph with <code>code</code>, a * star and <u>underline</u>.</p>',
  "Manuscript/The Harbour/s2":
    "<blockquote><p>A quote</p></blockquote><ul><li><p>one</p></li><li><p>two</p></li></ul><ol><li><p>first</p></li></ol><hr><p>After the rule.</p>",
  "Manuscript/The Harbour/empty": "<p></p>",
  "Manuscript/Draft notes/n": "<p>Not for the reader.</p>",
};
const meta: ProjectMeta = {
  version: 1,
  title: 'The "Long" Road',
  subtitle: "A Story",
  author: "Test Author",
  createdAt: "2026-01-01",
  language: "en",
  copyright: "Copyright © 2026 Test Author.\n\nAll rights reserved.",
  dedication: "For everyone who waited.",
};

const build = (over: Partial<ExportSettings> = {}) =>
  compileBook({ tree, docs, meta, settings: { ...DEFAULT_EXPORT, ...over }, quotes: "curly" });

describe("compileBook", () => {
  it("builds a linear body with headings, scenes and breaks", () => {
    const book = build({ excluded: ["Manuscript/Draft notes"] });
    expect(book.body.map((i) => (i.k === "heading" ? `h${i.level}:${i.text}` : i.k))).toEqual([
      "h1:Prologue",
      "blocks",
      "h1:The Harbour",
      "blocks",
      "break",
      "blocks",
    ]);
    expect(book.wordCount).toBeGreaterThan(20);
  });

  it("skips empty folders and excluded content", () => {
    const text = JSON.stringify(build({ excluded: ["Manuscript/Draft notes"] }).body);
    expect(text).not.toContain("Not for the reader");
    expect(text).not.toContain("Empty chapter");
    expect(JSON.stringify(build().body)).toContain("Not for the reader");
  });

  it("applies smart quotes across formatting and can leave quotes straight", () => {
    expect(JSON.stringify(build().body)).toContain("“Don’t #panic [yet].”");
    expect(JSON.stringify(build({ smartQuotes: false }).body)).toContain('\\"Don\'t');
  });

  it("numbers chapters without doubling an existing number", () => {
    const numbered = build({ numberChapters: true, excluded: ["Manuscript/Draft notes"] });
    expect(numbered.body.find((i) => i.k === "heading" && i.text.includes("The Harbour"))).toMatchObject({ text: "Chapter 1: The Harbour" });
    const t: TreeNode[] = [folder("Manuscript", [folder("Manuscript/Chapter 1", [doc("Manuscript/Chapter 1/a")])])];
    const book = compileBook({ tree: t, docs: { "Manuscript/Chapter 1/a": "Hi" }, meta, settings: { ...DEFAULT_EXPORT, numberChapters: true }, quotes: "curly" });
    expect(book.body[0]).toMatchObject({ text: "Chapter 1" });
  });
});

describe("Typst output", () => {
  it("escapes every text run as a string literal", () => {
    expect(typstString('a "b" \\ c\nd')).toBe('"a \\"b\\" \\\\ c\\nd"');
    const source = toTypst(build());
    expect(source).toContain('#"Ellie said, “Don’t #panic [yet].”"');
    expect(source).toContain("#heading(level: 1)");
    expect(source).toContain("#outline(");
    expect(source).toContain('#strong[#"bold"]');
    expect(source).toContain("#underline[");
    expect(source).toContain("#align(center)[#par(first-line-indent: 0pt)[");
  });

  it("switches layout for the manuscript preset", () => {
    const source = toTypst(build(withPreset(DEFAULT_EXPORT, "manuscript")));
    expect(source).toContain("Courier New");
    expect(source).toContain("#upper[#\"The “Long” Road\"]");
    expect(source).not.toContain("#outline(");
  });

  it("can write the source for a manual typesetting check", () => {
    if (!process.env.BOOK_TYP_OUT) return;
    const dir = process.env.BOOK_TYP_OUT;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "paperback.typ"), toTypst(build({ excluded: ["Manuscript/Draft notes"] })));
    writeFileSync(join(dir, "manuscript.typ"), toTypst(build(withPreset(DEFAULT_EXPORT, "manuscript"))));
    writeFileSync(join(tmpdir(), "bwa-last-dir.txt"), dir);
  });
});

describe("other formats", () => {
  it("writes HTML with a table of contents and escaped text", () => {
    const html = toHtml(build({ excluded: ["Manuscript/Draft notes"] }));
    expect(html).toContain("<nav");
    expect(html).toContain("Ellie said, “Don’t #panic [yet].”");
    expect(html).toContain("<u>underline</u>");
    expect(html).toContain('<p style="text-align:center">');
    expect(html).toContain("&amp;");
    expect(html).toContain('<p class="break">* * *</p>');
  });

  it("writes Markdown and plain text", () => {
    const md = toMarkdown(build({ excluded: ["Manuscript/Draft notes"] }));
    expect(md).toContain("# The “Long” Road");
    expect(md).toContain("## The Harbour");
    expect(md).toContain("**bold**");
    const txt = toPlainText(build({ excluded: ["Manuscript/Draft notes"] }));
    expect(txt).toContain("THE HARBOUR");
    expect(txt).not.toContain("**");
  });

  it("writes a valid EPUB container", async () => {
    const bytes = await toEpub(build({ excluded: ["Manuscript/Draft notes"] }), new Date("2026-01-01T00:00:00Z"));
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files);
    expect(names[0]).toBe("mimetype");
    expect(await zip.file("mimetype")!.async("string")).toBe("application/epub+zip");
    expect(names).toEqual(expect.arrayContaining(["META-INF/container.xml", "OEBPS/content.opf", "OEBPS/nav.xhtml", "OEBPS/chapter-001.xhtml"]));
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain("<dc:title>The “Long” Road</dc:title>");
    expect(opf).toContain('<itemref idref="c2"/>');
  });

  it("writes well-formed XHTML and a properly nested contents list, even with parts and chapters", async () => {
    const nested: TreeNode[] = [
      folder("Manuscript", [
        folder("Manuscript/Part One", [doc("Manuscript/Part One/a"), folder("Manuscript/Part One/Chapter", [doc("Manuscript/Part One/Chapter/b")])]),
        folder("Manuscript/Part Two", [doc("Manuscript/Part Two/c")]),
      ]),
    ];
    const rich: Record<string, string> = {
      "Manuscript/Part One/a": "<p>One<br>two &amp; <em>three</em></p><hr><ul><li><p>x</p></li></ul>",
      "Manuscript/Part One/Chapter/b": "<blockquote><p>Quote</p></blockquote>",
      "Manuscript/Part Two/c": "<p>Last.</p>",
    };
    const book = compileBook({ tree: nested, docs: rich, meta, settings: { ...DEFAULT_EXPORT, toc: true }, quotes: "curly" });
    const zip = await JSZip.loadAsync(await toEpub(book));
    const VOID = new Set(["br", "hr", "img", "meta", "link"]);
    for (const name of Object.keys(zip.files).filter((n) => n.endsWith(".xhtml"))) {
      const xml = (await zip.file(name)!.async("string")).replace(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, "");
      const stack: string[] = [];
      for (const [, close, tag, selfClose] of xml.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) {
        if (selfClose) continue;
        expect(VOID.has(tag) && !selfClose, `${name}: <${tag}> must be self-closed`).toBe(false);
        if (!close) stack.push(tag);
        else expect(stack.pop(), `${name}: </${tag}> does not match`).toBe(tag);
      }
      expect(stack, name).toEqual([]);
    }
    const nav = await zip.file("OEBPS/nav.xhtml")!.async("string");
    // Sub-chapters sit in a list inside their part's item, and a list only holds items.
    expect(nav).not.toMatch(/<\/ol><\/li><li>[^]*<\/ol><\/li><\/ol>/);
    expect(nav).not.toMatch(/<\/a><\/ol>/);
    expect(nav).not.toMatch(/<\/ol><ol>/);
  });

  it("writes a Word document containing the manuscript text", async () => {
    const bytes = await toDocx(build({ excluded: ["Manuscript/Draft notes"] }));
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("The Harbour");
    expect(xml).toContain("Second ");
    expect(xml).toContain("TOC");
    expect(languageOf("en").code).toBe("en");
  });
});
