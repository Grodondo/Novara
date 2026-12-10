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
});
