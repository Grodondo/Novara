import type { AutocorrectOptions } from "./autocorrect";
import { languageOf } from "./languages";
import { wordsFrom } from "./spell";
import { DEFAULT_WRITING, type Character, type ProjectMeta, type WritingSettings } from "./types";

export function writingSettings(meta: ProjectMeta | null): WritingSettings {
  return { ...DEFAULT_WRITING, ...meta?.writing };
}

/** Words that autocorrect and spellcheck must leave alone: character names and the book's dictionary. */
export function protectedWords(characters: Character[], dictionary: string[]): Set<string> {
  return wordsFrom([...characters.flatMap((c) => [c.name, ...c.aliases]), ...dictionary]);
}

export function autocorrectOptions(meta: ProjectMeta | null, protectedSet: ReadonlySet<string>): AutocorrectOptions | null {
  const writing = writingSettings(meta);
  if (!writing.autocorrect) return null;
  const language = languageOf(meta?.language);
  return {
    quotes: writing.quotes === "auto" ? language.quotes : writing.quotes,
    dashes: writing.dashes,
    ellipsis: writing.ellipsis,
    capitalize: writing.capitalize,
    doubleSpace: writing.doubleSpace,
    initialCaps: writing.initialCaps,
    replacements: { ...language.replacements, ...writing.replacements },
    protectedWords: protectedSet,
  };
}

/** Quote style for exports, following the same rules as typing. */
export function exportQuoteStyle(meta: ProjectMeta | null) {
  const writing = writingSettings(meta);
  return writing.quotes === "auto" ? languageOf(meta?.language).quotes : writing.quotes;
}
