// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { findInDocs, replaceInHtml } from "./findReplace";

const opts = { query: "tobin", matchCase: false, wholeWord: true };

describe("find and replace", () => {
  it("finds whole words, ignoring case unless asked", () => {
    const docs = { a: "<p>Old Tobin met Tobins.</p>", b: "<p>nothing</p>" };
    expect(findInDocs(docs, opts).map((h) => [h.path, h.count])).toEqual([["a", 1]]);
    expect(findInDocs(docs, { ...opts, matchCase: true })).toEqual([]);
    expect(findInDocs(docs, { ...opts, wholeWord: false })[0].count).toBe(2);
  });

  it("replaces only text, leaving tags and formatting alone", () => {
    const r = replaceInHtml('<p>Tobin <strong>and Tobin</strong> <a href="tobin">x</a></p>', opts, "Tomas $1");
    expect(r.count).toBe(2);
    expect(r.html).toBe('<p>Tomas $1 <strong>and Tomas $1</strong> <a href="tobin">x</a></p>');
  });

  it("handles characters that mean something in a pattern", () => {
    expect(replaceInHtml("<p>1+1=2 (really)</p>", { query: "(really)", matchCase: true, wholeWord: false }, "ok").html).toBe("<p>1+1=2 ok</p>");
  });
});
