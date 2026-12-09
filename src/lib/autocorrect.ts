export type QuoteStyle = "curly" | "guillemets" | "german" | "straight";

export interface AutocorrectOptions {
  quotes: QuoteStyle;
  dashes: boolean;
  ellipsis: boolean;
  capitalize: boolean;
  doubleSpace: boolean;
  initialCaps: boolean;
  /** Lower-case typo -> correction. */
  replacements: Record<string, string>;
  /** Words (names, user dictionary) that must never be changed. */
  protectedWords: ReadonlySet<string>;
}

/** Replace the last `deleteBefore` characters before the cursor with `insert` (which includes the typed character). */
export interface Edit {
  deleteBefore: number;
  insert: string;
}

interface QuoteSet {
  dOpen: string;
  dClose: string;
  sOpen: string;
  sClose: string;
}

const QUOTES: Record<Exclude<QuoteStyle, "straight">, QuoteSet> = {
  curly: { dOpen: "“", dClose: "”", sOpen: "‘", sClose: "’" },
  guillemets: { dOpen: "«", dClose: "»", sOpen: "‹", sClose: "›" },
  german: { dOpen: "„", dClose: "“", sOpen: "‚", sClose: "‘" },
};

const OPENERS = /[\s([{\u2014\u2013\-/“‘«‹„‚]/u;
const WORD_AT_END = /([\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*)$/u;
// Closing quotes and apostrophes are excluded: typing them continues or closes the word.
const BOUNDARY = /[\s.,;:!?)\]}”»›"\u2014…]/u;
const ABBREVIATION = /\b(?:mr|mrs|ms|dr|prof|sr|sra|srta|jr|st|vs|etc|e\.g|i\.e|no|vol|fig|dña|lic|ing)\.\s+$/iu;
const SENTENCE_START = /(?:^|[.!?…]\s+|\n)[“‘«„"'(\[]*$/u;

/** Should a straight quote typed after `prev` be an opening quote? */
function opens(prev: string | undefined): boolean {
  return prev === undefined || OPENERS.test(prev);
}

export function quoteFor(typed: '"' | "'", prev: string | undefined, style: QuoteStyle): string {
  if (style === "straight") return typed;
  const q = QUOTES[style];
  if (typed === '"') return opens(prev) ? q.dOpen : q.dClose;
  // A single quote after a letter or digit is an apostrophe (don't, '90s aside).
  return prev !== undefined && /[\p{L}\p{N}]/u.test(prev) ? q.sClose : opens(prev) ? q.sOpen : q.sClose;
}

/** Converts straight quotes in a whole text, for export. */
export function smarten(text: string, style: QuoteStyle): string {
  if (style === "straight") return text;
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += ch === '"' || ch === "'" ? quoteFor(ch, out[out.length - 1], style) : ch;
  }
  return out;
}

function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (original[0] !== original[0].toLowerCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

/** The corrected form of the word before the cursor, or null to leave it alone. */
function fixWord(word: string, beforeWord: string, typed: string, o: AutocorrectOptions): string | null {
  if (o.protectedWords.has(word)) return null;
  let fixed = word;

  const key = word.toLowerCase().replace(/’/g, "'");
  const replacement = o.replacements[key];
  // A bare "i" is only a pronoun when followed by a space or clause punctuation (not "i.e.").
  if (replacement !== undefined && (key !== "i" || /[ ,;:!?]/.test(typed))) fixed = matchCase(word, replacement);
  else if (o.initialCaps && /^[A-Z]{2}[a-z]{2,}$/.test(word)) fixed = word[0] + word.slice(1).toLowerCase();

  if (o.capitalize && fixed === fixed.toLowerCase() && fixed[0] !== fixed[0].toUpperCase()) {
    if (SENTENCE_START.test(beforeWord) && !ABBREVIATION.test(beforeWord)) {
      fixed = fixed[0].toUpperCase() + fixed.slice(1);
    }
  }
  return fixed === word ? null : fixed;
}

/**
 * Decides what typing `typed` after `before` (the text from the start of the paragraph
 * to the cursor) should do. Returns null when nothing needs correcting.
 */
export function autocorrect(before: string, typed: string, o: AutocorrectOptions): Edit | null {
  if ([...typed].length !== 1) return null;

  if (typed === " " && o.doubleSpace && before.endsWith(" ")) return { deleteBefore: 0, insert: "" };

  let deleteBefore = 0;
  let out = typed;

  if (typed === "." && o.ellipsis && before.endsWith("..") && !before.endsWith("...")) {
    deleteBefore = 2;
    out = "…";
  } else if (typed === "-" && o.dashes && before.endsWith("-") && !before.endsWith("--")) {
    deleteBefore = 1;
    out = "—";
  } else if ((typed === '"' || typed === "'") && o.quotes !== "straight") {
    out = quoteFor(typed, before[before.length - 1], o.quotes);
  }

  if (deleteBefore === 0 && BOUNDARY.test(typed)) {
    const match = WORD_AT_END.exec(before);
    if (match) {
      const fixed = fixWord(match[1], before.slice(0, before.length - match[1].length), typed, o);
      if (fixed) {
        deleteBefore = match[1].length;
        out = fixed + out;
      }
    }
  }

  return deleteBefore === 0 && out === typed ? null : { deleteBefore, insert: out };
}

/** "teh = the" lines -> map. Ignores blank lines and lines without "=". */
export function parseReplacements(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i < 1) continue;
    const from = line.slice(0, i).trim().toLowerCase();
    const to = line.slice(i + 1).trim();
    if (from && to) map[from] = to;
  }
  return map;
}

export function formatReplacements(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([from, to]) => `${from} = ${to}`)
    .join("\n");
}
