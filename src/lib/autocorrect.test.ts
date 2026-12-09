import { describe, expect, it } from "vitest";
import { autocorrect, formatReplacements, parseReplacements, smarten, type AutocorrectOptions } from "./autocorrect";
import { languageOf } from "./languages";

const options = (over: Partial<AutocorrectOptions> = {}): AutocorrectOptions => ({
  quotes: "curly",
  dashes: true,
  ellipsis: true,
  capitalize: true,
  doubleSpace: true,
  initialCaps: true,
  replacements: languageOf("en").replacements,
  protectedWords: new Set(),
  ...over,
});

/** Applies the edit like the editor does and returns the resulting text. */
function type(before: string, ch: string, o = options()): string {
  const edit = autocorrect(before, ch, o);
  if (!edit) return before + ch;
  return before.slice(0, before.length - edit.deleteBefore) + edit.insert;
}

describe("autocorrect", () => {
  it("makes smart quotes and apostrophes", () => {
    expect(type("", '"')).toBe("“");
    expect(type("He said, ", '"')).toBe("He said, “");
    expect(type("He said, “Hi.", '"')).toBe("He said, “Hi.”");
    expect(type("don", "'")).toBe("don’");
    expect(type("She said ", "'")).toBe("She said ‘");
  });

  it("supports other quote styles and can be switched off", () => {
    expect(type("", '"', options({ quotes: "guillemets" }))).toBe("«");
    expect(type("Hi", '"', options({ quotes: "german" }))).toBe("Hi“");
    expect(type("", '"', options({ quotes: "straight" }))).toBe('"');
  });

  it("converts dashes and ellipses", () => {
    expect(type("Wait-", "-")).toBe("Wait—");
    expect(type("Well..", ".")).toBe("Well…");
    expect(type("Wait-", "-", options({ dashes: false }))).toBe("Wait--");
  });

  it("swallows double spaces", () => {
    expect(autocorrect("end. ", " ", options())).toEqual({ deleteBefore: 0, insert: "" });
  });

  it("fixes typos and keeps the case", () => {
    expect(type("It was teh", " ")).toBe("It was the ");
    expect(type("Teh", " ")).toBe("The ");
    expect(type("TEH", " ")).toBe("THE ");
    expect(type("I dont", " ")).toBe("I don't ");
  });

  it("fixes a lone i but not i.e.", () => {
    expect(type("then i", " ")).toBe("then I ");
    expect(autocorrect("so i", ".", options())).toBeNull();
  });

  it("fixes two initial capitals", () => {
    expect(type("The THis", " ")).toBe("The This ");
    expect(autocorrect("The IDs", " ", options())).toBeNull();
  });

  it("capitalizes sentence starts but respects dialogue tags and abbreviations", () => {
    expect(type("It ended. then", " ")).toBe("It ended. Then ");
    expect(type("then", " ")).toBe("Then ");
    expect(type("“where", " ")).toBe("“Where ");
    expect(autocorrect("“Where is it?” he", " ", options())).toBeNull();
    expect(autocorrect("Ask Mr. smith", " ", options())).toBeNull();
    expect(autocorrect("he said, then", " ", options())).toBeNull();
  });

  it("never touches protected words", () => {
    const o = options({ protectedWords: new Set(["teh", "iPhone"]) });
    expect(autocorrect("Look at teh", " ", o)).toBeNull();
    expect(autocorrect("It. iPhone", " ", o)).toBeNull();
  });

  it("does not correct while a word is still being typed", () => {
    expect(autocorrect("It was te", "h", options())).toBeNull();
    expect(autocorrect("don", "'", options())?.insert).toBe("’");
  });
});

describe("smarten and replacement tables", () => {
  it("smartens a whole text", () => {
    expect(smarten(`"Don't," she said.`, "curly")).toBe("“Don’t,” she said.");
  });

  it("round-trips replacement lines", () => {
    const map = parseReplacements("teh = the\n\nbad line\nAlot = a lot");
    expect(map).toEqual({ teh: "the", alot: "a lot" });
    expect(parseReplacements(formatReplacements(map))).toEqual(map);
  });
});
