import type { Entry } from "./links";
import { SECTION_LABEL } from "./links";
import { t } from "../i18n";

/** Higher is a better match; 0 means no match. Substring matches beat scattered letters. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 1;
  const at = t.indexOf(q);
  if (at >= 0) return 200 - Math.min(at, 100) + (at === 0 ? 40 : 0) - Math.min(t.length - q.length, 60) / 4;
  let pos = 0;
  let gaps = 0;
  for (const ch of q) {
    const next = t.indexOf(ch, pos);
    if (next < 0) return 0;
    gaps += next - pos;
    pos = next + 1;
  }
  return Math.max(1, 80 - gaps);
}

export interface Suggestion {
  label: string;
  hint: string;
  target: string;
  path?: string;
  kind?: Entry["kind"];
}

const hintFor = (e: Entry) =>
  e.kind === "character" ? t("Character") : e.kind === "image" ? t("Image") : e.kind === "map" ? t("Map") : e.kind === "canvas" ? t("Canvas") : SECTION_LABEL[e.section];

/** Items offered after `[[` or in the quick switcher: best matches first. */
export function searchEntries(entries: Iterable<Entry>, query: string, limit = 8): Suggestion[] {
  const scored: (Suggestion & { score: number })[] = [];
  for (const e of entries) {
    const score = fuzzyScore(query, e.title);
    if (score > 0) scored.push({ label: e.title, hint: hintFor(e), target: e.title, path: e.path, kind: e.kind, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}
