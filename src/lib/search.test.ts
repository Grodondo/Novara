import { describe, expect, it } from "vitest";
import type { Entry } from "./links";
import { fuzzyScore, searchEntries } from "./search";

const entry = (title: string, section: Entry["section"] = "notes", kind: Entry["kind"] = "document"): Entry => ({ path: `${section}/${title}`, title, kind, section });

describe("fuzzy search", () => {
  it("ranks prefix matches above later and scattered ones", () => {
    expect(fuzzyScore("ele", "Elena Marsh")).toBeGreaterThan(fuzzyScore("ele", "The Elephant"));
    expect(fuzzyScore("ele", "The Elephant")).toBeGreaterThan(fuzzyScore("elp", "The Elephant"));
    expect(fuzzyScore("xyz", "Elena")).toBe(0);
    expect(fuzzyScore("", "anything")).toBeGreaterThan(0);
  });

  it("returns the best entries with a readable hint", () => {
    const results = searchEntries([entry("Plot ideas"), entry("Elena Marsh", "characters", "character"), entry("Elena's map", "places", "image")], "elena");
    expect(results.map((r) => r.label)).toEqual(["Elena Marsh", "Elena's map"]);
    expect(results[0].hint).toBe("Character");
    expect(results[1].hint).toBe("Image");
  });
});
