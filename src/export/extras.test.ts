// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { compileBook } from "./compile";
import { assetsOf } from "./ir";
import { DEFAULT_EXPORT } from "./options";
import { toTypst } from "./typst";
import type { ProjectMeta, TreeNode } from "../lib/types";

const tree: TreeNode[] = [{ path: "Manuscript", name: "Manuscript", title: "Manuscript", kind: "folder", children: [{ path: "Manuscript/a.html", name: "a.html", title: "A", kind: "document" }] }];
const meta: ProjectMeta = { version: 1, title: "T", author: "Me", createdAt: "", language: "en" };
const docs = { "Manuscript/a.html": "<p>Hello</p>" };
const extras = { cover: ".cover-x.jpg", maps: [{ title: "The Coast", asset: "Places/The Coast/Map.jpg" }] };

describe("export with cover and maps", () => {
  it("adds the cover and puts the maps at the end when asked", () => {
    const book = compileBook({ tree, docs, meta, settings: DEFAULT_EXPORT, quotes: "curly", extras });
    expect(book.cover).toBe(".cover-x.jpg");
    expect(book.body.slice(-3).map((i) => i.k)).toEqual(["heading", "heading", "blocks"]);
    expect(assetsOf(book.body)).toEqual(["Places/The Coast/Map.jpg"]);
    const typst = toTypst(book);
    expect(typst).toContain('#image(".cover-x.jpg"');
    expect(typst).toContain("Places/The Coast/Map.jpg");
  });

  it("leaves them out when switched off", () => {
    const book = compileBook({ tree, docs, meta, settings: { ...DEFAULT_EXPORT, cover: false, maps: false }, quotes: "curly", extras });
    expect(book.cover).toBeUndefined();
    expect(assetsOf(book.body)).toEqual([]);
  });
});
