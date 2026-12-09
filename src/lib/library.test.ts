// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { coverColor, forgetBook, getRecents, relativeTime, rememberBook, updateBook } from "./library";

beforeEach(() => localStorage.clear());

describe("library", () => {
  it("understands the old list of plain paths", () => {
    localStorage.setItem("recent-books", JSON.stringify(["C:/a.book", "C:/b.book"]));
    expect(getRecents().map((b) => b.path)).toEqual(["C:/a.book", "C:/b.book"]);
  });

  it("puts the book just opened first and can forget one", () => {
    rememberBook({ path: "C:/a.book", title: "A" });
    rememberBook({ path: "C:/b.book", title: "B" });
    rememberBook({ path: "C:/a.book", title: "A" });
    expect(getRecents().map((b) => b.path)).toEqual(["C:/a.book", "C:/b.book"]);
    forgetBook("C:/b.book");
    expect(getRecents().map((b) => b.path)).toEqual(["C:/a.book"]);
  });

  it("refreshes details without moving the book", () => {
    rememberBook({ path: "C:/a.book" });
    const before = getRecents()[0].openedAt;
    updateBook("C:/a.book", { words: 1200 });
    expect(getRecents()[0]).toMatchObject({ words: 1200, openedAt: before });
  });

  it("gives a title the same cover colour every time, and times in plain words", () => {
    expect(coverColor("The Salt Road")).toBe(coverColor("The Salt Road"));
    const now = Date.UTC(2026, 11, 9, 12);
    expect(relativeTime(now - 3 * 86_400_000, now, "en")).toBe("3 days ago");
    expect(relativeTime(now - 86_400_000, now, "en")).toBe("yesterday");
    expect(relativeTime(0, now, "en")).toBe("");
  });
});
