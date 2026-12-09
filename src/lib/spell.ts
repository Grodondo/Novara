import NSpell from "nspell";
import { languageOf } from "./languages";

type DictionaryText = [aff: string, dic: string];

// Dictionaries are bundled with the app and loaded on demand; nothing is fetched online.
const LOADERS: Record<string, () => Promise<DictionaryText>> = {
  en: async () => [
    (await import("../../node_modules/dictionary-en/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-en/index.dic?raw")).default,
  ],
  "en-gb": async () => [
    (await import("../../node_modules/dictionary-en-gb/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-en-gb/index.dic?raw")).default,
  ],
  es: async () => [
    (await import("../../node_modules/dictionary-es/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-es/index.dic?raw")).default,
  ],
  fr: async () => [
    (await import("../../node_modules/dictionary-fr/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-fr/index.dic?raw")).default,
  ],
  de: async () => [
    (await import("../../node_modules/dictionary-de/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-de/index.dic?raw")).default,
  ],
  pt: async () => [
    (await import("../../node_modules/dictionary-pt/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-pt/index.dic?raw")).default,
  ],
  it: async () => [
    (await import("../../node_modules/dictionary-it/index.aff?raw")).default,
    (await import("../../node_modules/dictionary-it/index.dic?raw")).default,
  ],
};

type Engine = ReturnType<typeof NSpell>;
const engines = new Map<string, Promise<Engine>>();

function loadEngine(code: string): Promise<Engine> {
  let engine = engines.get(code);
  if (!engine) {
    const load = LOADERS[code] ?? LOADERS.en;
    engine = load().then(([aff, dic]) => NSpell(aff, dic));
    engines.set(code, engine);
  }
  return engine;
}

export const WORD_PATTERN = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;

export interface Speller {
  isCorrect(word: string): boolean;
  suggest(word: string): string[];
}

/** Words that are always fine: character names, the book's own dictionary. */
export function wordsFrom(names: Iterable<string>): Set<string> {
  const words = new Set<string>();
  for (const name of names) {
    for (const token of name.match(WORD_PATTERN) ?? []) words.add(token.replace(/’/g, "'"));
  }
  return words;
}

export function createSpeller(engine: Pick<Engine, "correct" | "suggest">, extra: ReadonlySet<string>): Speller {
  const memo = new Map<string, boolean>();

  const check = (word: string): boolean => {
    if (word.length < 2) return true;
    // Acronyms (NASA, OK) are not worth flagging.
    if (word === word.toUpperCase()) return true;
    if (extra.has(word) || extra.has(word.toLowerCase())) return true;
    if (engine.correct(word)) return true;
    const possessive = /^(.+)'s$/i.exec(word);
    return Boolean(possessive && (extra.has(possessive[1]) || engine.correct(possessive[1])));
  };

  return {
    isCorrect(raw) {
      const word = raw.replace(/’/g, "'");
      let result = memo.get(word);
      if (result === undefined) {
        result = check(word);
        memo.set(word, result);
      }
      return result;
    },
    suggest: (raw) => engine.suggest(raw.replace(/’/g, "'")).slice(0, 6),
  };
}

export async function loadSpeller(code: string, extra: ReadonlySet<string>): Promise<Speller> {
  return createSpeller(await loadEngine(languageOf(code).code), extra);
}
