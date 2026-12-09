import type { Character } from "./types";

export interface MentionMatcher {
  regex: RegExp;
  /** Exact (case-sensitive) name or alias -> character id. */
  lookup: Map<string, string>;
}

export interface Mention {
  from: number;
  to: number;
  characterId: string;
}

type MatcherInput = Pick<Character, "id" | "name" | "aliases" | "highlight">;

const MIN_NAME_LENGTH = 2;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** All names a character goes by, trimmed and de-duplicated. */
export function namesOf(character: Pick<Character, "name" | "aliases">): string[] {
  return [...new Set([character.name, ...character.aliases].map((n) => n.trim()).filter(Boolean))];
}

/**
 * Builds one regex for every character name/alias. Longer names win, so
 * "Elena Marsh" is preferred over "Elena". If two characters share a name, the
 * first one listed wins.
 */
export function buildMatcher(characters: MatcherInput[]): MentionMatcher | null {
  const lookup = new Map<string, string>();
  for (const character of characters) {
    if (!character.highlight) continue;
    for (const name of namesOf(character)) {
      if (name.length >= MIN_NAME_LENGTH && !lookup.has(name)) lookup.set(name, character.id);
    }
  }
  if (lookup.size === 0) return null;

  const alternation = [...lookup.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  const regex = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternation})(?![\\p{L}\\p{N}_])`, "gu");
  return { regex, lookup };
}

export function findMentions(text: string, matcher: MentionMatcher): Mention[] {
  const mentions: Mention[] = [];
  for (const match of text.matchAll(matcher.regex)) {
    const characterId = matcher.lookup.get(match[0]);
    if (characterId && match.index !== undefined) {
      mentions.push({ from: match.index, to: match.index + match[0].length, characterId });
    }
  }
  return mentions;
}

export function countMentions(text: string, matcher: MentionMatcher | null): Map<string, number> {
  const counts = new Map<string, number>();
  if (!matcher) return counts;
  for (const mention of findMentions(text, matcher)) {
    counts.set(mention.characterId, (counts.get(mention.characterId) ?? 0) + 1);
  }
  return counts;
}

export function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}
