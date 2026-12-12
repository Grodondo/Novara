// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import indexSource from "./index.ts?raw";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...args: unknown[]) => invoke(...args) }));

const { UI_LANGUAGES, currentLanguage, initLanguage, languageFromLocale, languageFromWindowsId, nWords, t, takeReopen } = await import("./index");

/** Every text the app passes to t() or plural(), read from the source files. */
function sourceKeys(): string[] {
  const sources = import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../i18n/**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  sources["./index.ts"] = indexSource;
  const STRING = String.raw`"((?:[^"\\]|\\.)*)"`;
  const patterns = [new RegExp(String.raw`\bt\(\s*` + STRING, "g"), new RegExp(String.raw`\bplural\([^,]+,\s*` + STRING + String.raw`,\s*` + STRING, "g")];
  const keys = new Set<string>();
  for (const text of Object.values(sources)) for (const re of patterns) for (const m of text.matchAll(re)) for (const s of m.slice(1)) keys.add(JSON.parse(`"${s}"`));
  // Font group names are translated where they are shown (t(group)).
  const fonts = sources["../lib/fonts.ts"].match(/FontGroup = ([^;]+);/)?.[1] ?? "";
  for (const m of fonts.matchAll(/"([^"]+)"/g)) keys.add(m[1]);
  return [...keys];
}

const dictionaries = import.meta.glob(["./*.ts", "!./index.ts", "!./*.test.ts"], { import: "default", eager: true }) as Record<string, Record<string, string>>;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const keys = sourceKeys();

  it("finds the app's texts", () => {
    expect(keys.length).toBeGreaterThan(500);
    expect(keys).toContain("Book settings");
    expect(keys).toContain("{n} words");
  });

  it("has a dictionary for every language except English", () => {
    const files = Object.keys(dictionaries).map((f) => f.replace(/^\.\/|\.ts$/g, "")).sort();
    expect(files).toEqual(UI_LANGUAGES.map((l) => l.code).filter((c) => c !== "en").sort());
  });

  for (const [file, dictionary] of Object.entries(dictionaries)) {
    describe(file, () => {
      it("translates every text", () => {
        expect(keys.filter((k) => !dictionary[k]?.trim())).toEqual([]);
      });

      it("keeps the same {placeholders}", () => {
        const wrong = Object.entries(dictionary).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join());
        expect(wrong).toEqual([]);
      });
    });
  }
});

describe("t", () => {
  it("falls back to the English text and fills in values", () => {
    expect(t("Untranslated {thing}", { thing: "text" })).toBe("Untranslated text");
    expect(t("Keeps {unknown} as is")).toBe("Keeps {unknown} as is");
  });

  it("picks singular or plural", () => {
    expect(nWords(1)).toBe("1 word");
    expect(nWords(3)).toBe("3 words");
  });
});

describe("choosing the language", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    invoke.mockReset();
  });

  it("reads the installer's Windows language id", () => {
    expect(languageFromWindowsId(1034)).toBe("es"); // Spanish (Spain)
    expect(languageFromWindowsId(2058)).toBe("es"); // Spanish (Mexico)
    expect(languageFromWindowsId(1046)).toBe("pt"); // Portuguese (Brazil)
    expect(languageFromWindowsId(2052)).toBe("zh"); // Chinese (Simplified)
    expect(languageFromWindowsId(1040)).toBe("it");
    expect(languageFromWindowsId(1033)).toBe("en");
    expect(languageFromWindowsId(1049)).toBeNull(); // Russian: not offered
  });

  it("reads browser locales", () => {
    expect(languageFromLocale("fr-CA")).toBe("fr");
    expect(languageFromLocale("ja")).toBe("ja");
    expect(languageFromLocale("ru-RU")).toBeNull();
  });

  it("prefers the writer's choice over the installer", async () => {
    localStorage.setItem("ui-language", "de");
    invoke.mockResolvedValue(1034);
    await initLanguage();
    expect(currentLanguage()).toBe("de");
    expect(invoke).not.toHaveBeenCalled();
    expect(t("Cancel")).toBe(dictionaries["./de.ts"]["Cancel"]);
  });

  it("uses the installer's language when nothing was chosen", async () => {
    invoke.mockResolvedValue(1036); // French
    await initLanguage();
    expect(currentLanguage()).toBe("fr");
  });

  it("falls back to the system language outside the desktop shell", async () => {
    invoke.mockRejectedValue(new Error("no tauri"));
    vi.spyOn(navigator, "language", "get").mockReturnValue("ja-JP");
    await initLanguage();
    expect(currentLanguage()).toBe("ja");
    vi.restoreAllMocks();
  });

  it("returns what to reopen only once", () => {
    sessionStorage.setItem("reopen-book", JSON.stringify({ book: "C:/Books/My.book", path: "Notes" }));
    expect(takeReopen()).toEqual({ book: "C:/Books/My.book", path: "Notes" });
    expect(takeReopen()).toBeNull();
  });
});
