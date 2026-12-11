import { describe, expect, it } from "vitest";
import { lastDays, recordTotal, streak, wordsPerDayNeeded, writtenOn } from "./statsCore";

describe("writing stats", () => {
  it("starts a day from where the last one ended, and counts net words", () => {
    let stats = recordTotal({}, "2026-12-01", 1000);
    expect(stats["2026-12-01"]).toEqual({ start: 1000, end: 1000 });
    stats = recordTotal(stats, "2026-12-01", 1400);
    expect(writtenOn(stats, "2026-12-01")).toBe(400);
    stats = recordTotal(stats, "2026-12-03", 1450);
    expect(stats["2026-12-03"]).toEqual({ start: 1400, end: 1450 });
    stats = recordTotal(stats, "2026-12-03", 1300);
    expect(writtenOn(stats, "2026-12-03")).toBe(0);
    expect(recordTotal(stats, "2026-12-03", 1300)).toBe(stats);
  });

  it("counts a streak of days that met the goal, keeping yesterday's alive until today ends", () => {
    const stats = {
      "2026-12-08": { start: 0, end: 600 },
      "2026-12-09": { start: 600, end: 1200 },
      "2026-12-10": { start: 1200, end: 1250 },
    };
    expect(streak(stats, 500, "2026-12-10")).toBe(2);
    expect(streak(stats, 40, "2026-12-10")).toBe(3);
    expect(streak(stats, 0, "2026-12-10")).toBe(0);
  });

  it("works out the words per day still needed, and the recent days", () => {
    expect(wordsPerDayNeeded(10000, 50000, "2026-12-20", "2026-12-11")).toBe(4000);
    expect(wordsPerDayNeeded(60000, 50000, "2026-12-20", "2026-12-11")).toBe(0);
    expect(wordsPerDayNeeded(0, 50000, "2026-12-01", "2026-12-11")).toBeNull();
    expect(wordsPerDayNeeded(0, undefined, "2026-12-20", "2026-12-11")).toBeNull();
    expect(lastDays({ "2026-12-10": { start: 0, end: 5 } }, 3, "2026-12-11").map((d) => d.words)).toEqual([0, 5, 0]);
  });
});
