import { describe, expect, it } from "vitest";
import { htmlLang, languageOf } from "./languages";

describe("book language", () => {
  it("finds the dictionary for regional codes and never silently guesses another language", () => {
    expect(languageOf("es").code).toBe("es");
    expect(languageOf("es-ES").code).toBe("es");
    expect(languageOf("pt_BR").code).toBe("pt");
    expect(languageOf("en-GB").code).toBe("en-gb");
    expect(languageOf("fr").label).toBe("Français");
  });

  it("tags the page so the webview spell checks in the same language", () => {
    expect(htmlLang(languageOf("en-gb"))).toBe("en-GB");
    expect(htmlLang(languageOf("es"))).toBe("es");
  });
});
