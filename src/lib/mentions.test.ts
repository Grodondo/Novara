import { describe, expect, it } from "vitest";
import { buildMatcher, countMentions, countWords, findMentions } from "./mentions";

const char = (id: string, name: string, aliases: string[] = [], highlight = true) => ({
  id,
  name,
  aliases,
  highlight,
});

describe("mention matching", () => {
  it("finds names and aliases as whole words", () => {
    const m = buildMatcher([char("e", "Elena", ["Ellie", "the Captain"])])!;
    const text = "Ellie met Elena. The Captain frowned; the Captain left. Elenas is not her.";
    const found = findMentions(text, m).map((x) => text.slice(x.from, x.to));
    expect(found).toEqual(["Ellie", "Elena", "the Captain"]);
  });

  it("prefers the longest name", () => {
    const m = buildMatcher([char("a", "Elena"), char("b", "Elena Marsh")])!;
    const text = "Elena Marsh smiled at Elena.";
    const found = findMentions(text, m).map((x) => [text.slice(x.from, x.to), x.characterId]);
    expect(found).toEqual([
      ["Elena Marsh", "b"],
      ["Elena", "a"],
    ]);
  });

  it("matches possessives and non-ASCII names", () => {
    const m = buildMatcher([char("j", "José"), char("e", "Elena")])!;
    expect(countMentions("José's coat. Elena’s hat. JoséX", m).get("j")).toBe(1);
    expect(countMentions("Elena’s hat", m).get("e")).toBe(1);
  });

  it("escapes regex characters and ignores disabled characters", () => {
    const m = buildMatcher([char("x", "Mr. X (the spy)"), char("h", "Hidden", [], false)])!;
    expect(countMentions("Mr. X (the spy) and Hidden", m).get("x")).toBe(1);
    expect(countMentions("Hidden", m).size).toBe(0);
  });

  it("returns null when there is nothing to match", () => {
    expect(buildMatcher([char("a", "")])).toBeNull();
  });
});

describe("countWords", () => {
  it("counts words, contractions and hyphenated words", () => {
    expect(countWords("Don't stop-gap, señor 42 times.")).toBe(5);
    expect(countWords("   ")).toBe(0);
  });
});
