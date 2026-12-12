import { invoke } from "@tauri-apps/api/core";

/** The languages the app itself can be shown in (the book's own language is a separate setting). */
export const UI_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "pt", label: "Português" },
  { code: "it", label: "Italiano" },
  { code: "zh", label: "简体中文" },
  { code: "ja", label: "日本語" },
] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number]["code"];

const KEY = "ui-language";
const REOPEN_KEY = "reopen-book";

type Dictionary = Record<string, string>;

const LOADERS: Record<Exclude<UiLanguage, "en">, () => Promise<{ default: Dictionary }>> = {
  es: () => import("./es"),
  fr: () => import("./fr"),
  de: () => import("./de"),
  pt: () => import("./pt"),
  it: () => import("./it"),
  zh: () => import("./zh"),
  ja: () => import("./ja"),
};

let dictionary: Dictionary = {};
let current: UiLanguage = "en";

const isLanguage = (code: unknown): code is UiLanguage => UI_LANGUAGES.some((l) => l.code === code);

/** Shows `text` in the app's language. The English text is the key, so anything not translated yet simply stays in English. `{name}` marks a value to put in. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const translated = dictionary[text] ?? text;
  return vars ? translated.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : translated;
}

export const currentLanguage = () => current;

/** "1 word" or "5 words", from two translated forms, following the language's own rule (French says "0 mot"). Languages without plurals just use the same text for both. */
export const plural = (n: number, one: string, many: string) => t(pluralRules().select(n) === "one" ? one : many, { n: n.toLocaleString() });

let rules: Intl.PluralRules | null = null;
const pluralRules = () => (rules ??= new Intl.PluralRules(current));

export const nWords = (n: number) => plural(n, "{n} word", "{n} words");
export const nItems = (n: number) => plural(n, "{n} item", "{n} items");
export const nScenes = (n: number) => plural(n, "{n} scene", "{n} scenes");
export const nMentions = (n: number) => plural(n, "{n} mention", "{n} mentions");
export const nPages = (n: number) => plural(n, "{n} page", "{n} pages");
export const nMatches = (n: number) => plural(n, "{n} match", "{n} matches");
export const nChapters = (n: number) => plural(n, "{n} chapter", "{n} chapters");

/** A Windows language id (what the installer's language picker records) as one of our languages. */
export function languageFromWindowsId(id: number): UiLanguage | null {
  const primary: Record<number, UiLanguage> = { 0x09: "en", 0x0a: "es", 0x0c: "fr", 0x07: "de", 0x16: "pt", 0x10: "it", 0x04: "zh", 0x11: "ja" };
  return primary[id & 0x3ff] ?? null;
}

/** The first two letters of a browser locale ("es-MX" → "es"), if we speak it. */
export function languageFromLocale(locale: string): UiLanguage | null {
  const base = locale.toLowerCase().split(/[-_]/)[0];
  return isLanguage(base) ? base : null;
}

/** Picks the language at start-up: the writer's choice, else what the installer was run in, else the system's, else English. */
export async function initLanguage(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  let code: UiLanguage | null = isLanguage(saved) ? saved : null;
  if (!code) {
    try {
      const id = await invoke<number | null>("installer_language");
      if (typeof id === "number") code = languageFromWindowsId(id);
    } catch {
      /* not running inside the desktop shell */
    }
  }
  code ??= languageFromLocale(navigator.language || "en") ?? "en";
  current = code;
  rules = null;
  document.documentElement.dataset.uiLang = code;
  if (code === "en") return;
  try {
    dictionary = (await LOADERS[code]()).default;
  } catch {
    current = "en"; // a missing translation file must never stop the app from starting
  }
}

/** What was open when the language was changed, so the restarted interface can come back to it. */
export interface Reopen {
  book: string;
  path?: string;
}

/** Saves the choice and restarts the interface in it, coming back to what was open. */
export function setLanguage(code: UiLanguage, reopen?: Reopen | null) {
  try {
    localStorage.setItem(KEY, code);
    if (reopen) sessionStorage.setItem(REOPEN_KEY, JSON.stringify(reopen));
  } catch {
    /* storage unavailable: the language simply will not stick */
  }
  window.location.reload();
}

/** What was open when the language was changed, once. */
export function takeReopen(): Reopen | null {
  try {
    const saved = sessionStorage.getItem(REOPEN_KEY);
    sessionStorage.removeItem(REOPEN_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    return parsed && typeof (parsed as Reopen).book === "string" ? (parsed as Reopen) : null;
  } catch {
    return null;
  }
}
