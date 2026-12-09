import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { findMentions, type MentionMatcher } from "../lib/mentions";
import { blockText, changedBlocks } from "./blocks";

export const mentionKey = new PluginKey<DecorationSet>("character-mentions");

export interface MentionStorage {
  matcher: MentionMatcher | null;
  colors: Map<string, string>;
}

function decorateBlock(block: PMNode, pos: number, storage: MentionStorage): Decoration[] {
  if (!storage.matcher) return [];
  return findMentions(blockText(block), storage.matcher).map((m) => {
    const color = storage.colors.get(m.characterId);
    return Decoration.inline(
      pos + 1 + m.from,
      pos + 1 + m.to,
      {
        class: "mention",
        "data-character-id": m.characterId,
        ...(color ? { style: `--mention-color: ${color}` } : {}),
      },
      { inclusiveStart: false, inclusiveEnd: false },
    );
  });
}

function decorateAll(doc: PMNode, storage: MentionStorage): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      decorations.push(...decorateBlock(node, pos, storage));
      return false;
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Highlights character names and aliases. After an edit only the touched
 * textblocks are rescanned, so typing stays fast in long scenes.
 */
export const CharacterMentions = Extension.create<unknown, MentionStorage>({
  name: "characterMentions",

  addStorage() {
    return { matcher: null, colors: new Map() };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<DecorationSet>({
        key: mentionKey,
        state: {
          init: (_, state) => decorateAll(state.doc, storage),
          apply(tr, previous, oldState, newState) {
            if (tr.getMeta(mentionKey) === "rebuild") return decorateAll(newState.doc, storage);
            if (!tr.docChanged) return previous;

            let set = previous.map(tr.mapping, tr.doc);
            for (const [pos, node] of changedBlocks(tr, oldState, newState)) {
              set = set.remove(set.find(pos, pos + node.nodeSize));
              set = set.add(newState.doc, decorateBlock(node, pos, storage));
            }
            return set;
          },
        },
        props: {
          decorations: (state) => mentionKey.getState(state),
        },
      }),
    ];
  },
});
