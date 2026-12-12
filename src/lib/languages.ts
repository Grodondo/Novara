import type { QuoteStyle } from "./autocorrect";
import { currentLanguage } from "../i18n";

export interface Language {
  code: string;
  label: string;
  /** BCP-47 language and optional region for typesetting and EPUB metadata. */
  lang: string;
  region?: string;
  quotes: QuoteStyle;
  /** Built-in typo fixes (lower-case typo -> correction). */
  replacements: Record<string, string>;
}

const EN: Record<string, string> = {
  i: "I",
  "i'm": "I'm",
  "i'll": "I'll",
  "i've": "I've",
  "i'd": "I'd",
  teh: "the",
  adn: "and",
  taht: "that",
  thier: "their",
  wich: "which",
  becuase: "because",
  recieve: "receive",
  definately: "definitely",
  seperate: "separate",
  occured: "occurred",
  untill: "until",
  wierd: "weird",
  freind: "friend",
  beleive: "believe",
  alot: "a lot",
  tomorow: "tomorrow",
  tommorow: "tomorrow",
  goverment: "government",
  noticable: "noticeable",
  truely: "truly",
  writting: "writing",
  dont: "don't",
  doesnt: "doesn't",
  didnt: "didn't",
  isnt: "isn't",
  wasnt: "wasn't",
  arent: "aren't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  shouldnt: "shouldn't",
  havent: "haven't",
  hasnt: "hasn't",
  hadnt: "hadn't",
  youre: "you're",
  theyre: "they're",
  thats: "that's",
  im: "I'm",
  ive: "I've",
};

const ES: Record<string, string> = {
  tambien: "también",
  asi: "así",
  aqui: "aquí",
  alli: "allí",
  despues: "después",
  ademas: "además",
  habia: "había",
  estaba: "estaba",
  mas: "más",
};
delete ES.estaba;
delete ES.mas; // "mas" is a valid word

export const LANGUAGES: Language[] = [
  { code: "en", label: "English (US)", lang: "en", region: "us", quotes: "curly", replacements: EN },
  { code: "en-gb", label: "English (UK)", lang: "en", region: "gb", quotes: "curly", replacements: EN },
  { code: "es", label: "Español", lang: "es", quotes: "curly", replacements: ES },
  { code: "fr", label: "Français", lang: "fr", quotes: "guillemets", replacements: {} },
  { code: "de", label: "Deutsch", lang: "de", quotes: "german", replacements: {} },
  { code: "pt", label: "Português", lang: "pt", quotes: "curly", replacements: {} },
  { code: "it", label: "Italiano", lang: "it", quotes: "guillemets", replacements: {} },
];

/** The supported language for a code. Regional forms (es-ES, pt_BR, en-GB) land on the right dictionary. */
export function languageOf(code: string | undefined): Language {
  const tag = (code ?? "").toLowerCase().replace("_", "-");
  return LANGUAGES.find((l) => l.code === tag) ?? LANGUAGES.find((l) => l.code === tag.split("-")[0]) ?? LANGUAGES[0];
}

/** The BCP-47 tag for the `lang` attribute, which also steers the browser's own spell checking. */
export const htmlLang = (language: Language) => (language.region ? `${language.lang}-${language.region.toUpperCase()}` : language.lang);

/** Best guess from the system language, for new books. */
export function systemLanguageCode(): string {
  // Someone using the app in Spanish most likely writes in Spanish too, whatever language Windows is in.
  const app = currentLanguage();
  if (app !== "en" && LANGUAGES.some((l) => l.code === app)) return app;
  const tag = (navigator.language || "en").toLowerCase();
  if (tag === "en-gb") return "en-gb";
  return LANGUAGES.find((l) => tag.startsWith(l.code))?.code ?? "en";
}
