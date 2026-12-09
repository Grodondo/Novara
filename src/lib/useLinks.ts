import { useMemo } from "react";
import { buildLinkIndex, type LinkIndex } from "./links";
import { countMentions } from "./mentions";
import { useStore } from "./store";
import { htmlToText } from "./text";

/** The link index for the whole book. Per-document extraction is cached, so edits stay cheap. */
export function useLinkIndex(): LinkIndex {
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const boards = useStore((s) => s.boards);
  const characters = useStore((s) => s.characters);
  return useMemo(() => buildLinkIndex({ tree, docs, characters, boards }), [tree, docs, characters, boards]);
}

/** Which characters are named in each document (for "characters named here"). */
export function useAppearances(enabled: boolean): Map<string, string[]> | undefined {
  const docs = useStore((s) => s.docs);
  const matcher = useStore((s) => s.matcher);
  return useMemo(() => {
    if (!enabled || !matcher) return undefined;
    const out = new Map<string, string[]>();
    for (const [path, html] of Object.entries(docs)) out.set(path, [...countMentions(htmlToText(html), matcher).keys()]);
    return out;
  }, [enabled, docs, matcher]);
}
