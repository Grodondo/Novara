import { describe, expect, it } from "vitest";
import { STRUCTURES, structureOf } from "./newBook";

describe("starting structures", () => {
  it("only put pages in the Manuscript, each once", () => {
    for (const s of STRUCTURES) {
      expect(s.pages.length).toBeGreaterThan(0);
      expect(new Set(s.pages).size).toBe(s.pages.length);
      expect(s.pages.every((p) => p.startsWith("Manuscript/") && p.endsWith(".html"))).toBe(true);
    }
    expect(structureOf(undefined).id).toBe("blank");
    expect(structureOf("novel").pages).toHaveLength(3);
  });
});
