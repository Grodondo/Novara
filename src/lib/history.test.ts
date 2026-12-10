import { describe, expect, it } from "vitest";
import { compareWithSnapshot } from "./history";

describe("snapshot comparison", () => {
  it("reports edited, deleted and new pages", () => {
    const snapshot = { "M/a.html": "<p>one two</p>", "M/b.html": "<p>kept</p>", "M/gone.html": "<p>old text here</p>" };
    const now = { "M/a.html": "<p>one two three</p>", "M/b.html": "<p>kept</p>", "M/new.html": "<p>fresh</p>", "M/empty.html": "" };
    expect(compareWithSnapshot(snapshot, now)).toEqual([
      { path: "M/a.html", kind: "changed", before: 2, now: 3 },
      { path: "M/gone.html", kind: "missing", before: 3, now: 0 },
      { path: "M/new.html", kind: "added", before: 0, now: 1 },
    ]);
  });
});
