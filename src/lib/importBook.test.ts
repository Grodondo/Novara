// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { cleanHtml, fileToHtml, splitByHeading } from "./importBook";

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe("importing text", () => {
  it("turns Markdown into pages, one per top-level heading", async () => {
    const html = await fileToHtml("book.md", bytes("Intro line\n\n# One\n\nHello *there*.\n\n# Two\n\nBye."));
    const parts = splitByHeading(html, "Book");
    expect(parts.map((p) => p.title)).toEqual(["Book", "One", "Two"]);
    expect(parts[1].html).toContain("<em>there</em>");
    expect(parts[1].html).not.toContain("<h1");
  });

  it("falls back to second-level headings, and keeps a file without headings whole", () => {
    expect(splitByHeading("<h2>A</h2><p>x</p><h2>B</h2><p>y</p>", "F").map((p) => p.title)).toEqual(["A", "B"]);
    expect(splitByHeading("<p>x</p>", "Whole")).toEqual([{ title: "Whole", html: "<p>x</p>" }]);
  });

  it("makes paragraphs from plain text and strips pictures and styles", async () => {
    expect(await fileToHtml("a.txt", bytes("One\nstill one\n\nTwo & <three>"))).toBe("<p>One<br>still one</p><p>Two &amp; &lt;three&gt;</p>");
    expect(cleanHtml('<p style="x">a</p><img src="data:x"><p>  </p>')).toBe("<p>a</p>");
  });

  it("reads an EPUB's chapters in reading order, skipping its contents page", async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    zip.file("META-INF/container.xml", '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>');
    zip.file(
      "OEBPS/content.opf",
      '<package><manifest><item id="nav" href="nav.xhtml" properties="nav"/><item id="b" href="text/b.xhtml"/><item id="a" href="text/a.xhtml"/></manifest><spine><itemref idref="nav"/><itemref idref="a"/><itemref idref="b"/></spine></package>',
    );
    zip.file("OEBPS/nav.xhtml", "<html><body><nav><ol><li>Contents</li></ol></nav></body></html>");
    zip.file("OEBPS/text/a.xhtml", "<html><body><h1>First</h1><p>Alpha.</p></body></html>");
    zip.file("OEBPS/text/b.xhtml", "<html><body><h1>Second</h1><p>Beta.</p></body></html>");
    const data = await zip.generateAsync({ type: "arraybuffer" });
    const parts = splitByHeading(await fileToHtml("book.epub", data), "Book");
    expect(parts.map((p) => p.title)).toEqual(["First", "Second"]);
    expect(parts[0].html).toContain("Alpha.");
    await expect(fileToHtml("bad.epub", bytes("not a zip"))).rejects.toThrow();
  });
});
