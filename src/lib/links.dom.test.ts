// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { linkFirstMention } from "./links";

describe("linkFirstMention", () => {
  it("links the first plain mention only, keeping the writer's casing", () => {
    expect(linkFirstMention("<p>Then the harbour woke. The Harbour slept.</p>", "The Harbour", "The Harbour")).toBe(
      '<p>Then <span class="wikilink" data-wikilink="The Harbour">the harbour</span> woke. The Harbour slept.</p>',
    );
  });

  it("skips text that is already a link and whole-word mismatches", () => {
    const html = '<p><span class="wikilink" data-wikilink="Ana">Ana</span> and Anabel and Ana.</p>';
    expect(linkFirstMention(html, "Ana", "Ana")).toBe(
      '<p><span class="wikilink" data-wikilink="Ana">Ana</span> and Anabel and <span class="wikilink" data-wikilink="Ana">Ana</span>.</p>',
    );
    expect(linkFirstMention("<p>Anabel</p>", "Ana", "Ana")).toBeNull();
  });
});
