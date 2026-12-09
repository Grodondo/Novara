// @vitest-environment happy-dom
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { ProjectMeta, TreeNode } from "../lib/types";
import { compileBook } from "./compile";
import { toDocx } from "./docx";
import { toEpub } from "./epub";
import { toHtml } from "./html";
import { parseHtml } from "./htmlParse";
import { assetsOf, type ExportImage } from "./ir";
import { DEFAULT_EXPORT } from "./options";
import { toMarkdown } from "./text";
import { toTypst } from "./typst";

// A real 1x1 PNG.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const picture: ExportImage = { data: PNG, ext: "png", width: 1, height: 1 };

const IMG = '<img data-asset=".assets/Map.png" data-width="50" data-align="left" alt="The coast">';
const tree: TreeNode[] = [
  {
    path: "Manuscript",
    name: "Manuscript",
    title: "Manuscript",
    kind: "folder",
    children: [{ path: "Manuscript/Ch", name: "Ch", title: "Ch", kind: "folder", children: [{ path: "Manuscript/Ch/S", name: "S.html", title: "S", kind: "document" }] }],
  },
];
const docs = { "Manuscript/Ch/S": `<p>Before.</p>${IMG}<p>After.</p>` };
const meta: ProjectMeta = { version: 1, title: "T", author: "A", createdAt: "2026-01-01", language: "en" };
const book = () => ({ ...compileBook({ tree, docs, meta, settings: DEFAULT_EXPORT, quotes: "curly" }) });

describe("pictures in the text", () => {
  it("are read from the document HTML", () => {
    expect(parseHtml(`<p>x</p>${IMG}`)[1]).toEqual({ t: "img", asset: ".assets/Map.png", alt: "The coast", width: 50, align: "left" });
    expect(parseHtml('<img data-asset="a.png" data-width="500">')[0]).toMatchObject({ width: 60, align: "center" });
    expect(parseHtml('<img src="http://x/y.png">')).toEqual([]);
  });

  it("are listed so the exporters can load them", () => {
    expect(assetsOf(book().body)).toEqual([".assets/Map.png"]);
  });

  it("travel inside HTML, EPUB and Word files", async () => {
    const withImages = { ...book(), images: { ".assets/Map.png": picture } };
    expect(toHtml(withImages)).toMatch(/<img src="data:image\/png;base64,[^"]+" alt="The coast" style="width:50%"/);

    const epub = await JSZip.loadAsync(await toEpub(withImages));
    expect(Object.keys(epub.files)).toContain("OEBPS/images/img-1.png");
    expect(await epub.file("OEBPS/content.opf")!.async("string")).toContain('media-type="image/png"');

    const docx = await JSZip.loadAsync(await toDocx(withImages));
    expect(Object.keys(docx.files).some((f) => f.startsWith("word/media/"))).toBe(true);
  });

  it("are typeset in the PDF source and left out when the file is missing", () => {
    const b = book();
    expect(toTypst(b)).toContain('#image(".assets/Map.png", width: 50%)');
    expect(toTypst(b, new Set([".assets/Map.png"]))).toContain("#image(");
    expect(toTypst(b, new Set())).not.toContain("#image(");
  });

  it("do not break text-only formats", () => {
    expect(toMarkdown(book())).toContain("After.");
    expect(toMarkdown(book())).not.toMatch(/\n{3,}\S*\n{3,}/);
  });
});
