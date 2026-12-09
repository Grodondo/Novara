import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { WORD_PATTERN, type Speller } from "../lib/spell";
import { blockText, changedBlocks } from "./blocks";

export const spellKey = new PluginKey<DecorationSet>("spellcheck");

export interface MisspelledWord {
  word: string;
  from: number;
  to: number;
  x: number;
  y: number;
}

export interface SpellStorage {
  speller: Speller | null;
  onContextMenu: ((info: MisspelledWord) => void) | null;
}

/** Words in a block text as [start, end) offsets. */
function wordsIn(text: string): { word: string; start: number; end: number }[] {
  return [...text.matchAll(WORD_PATTERN)].map((m) => ({ word: m[0], start: m.index!, end: m.index! + m[0].length }));
}

function decorateBlock(block: PMNode, pos: number, speller: Speller | null, head: number | null): Decoration[] {
  if (!speller) return [];
  const decorations: Decoration[] = [];
  for (const { word, start, end } of wordsIn(blockText(block))) {
    const from = pos + 1 + start;
    const to = pos + 1 + end;
    // Don't flag the word being typed; it is checked once the cursor leaves it.
    if (head !== null && head >= from && head <= to) continue;
    if (!speller.isCorrect(word)) decorations.push(Decoration.inline(from, to, { class: "misspelled" }));
  }
  return decorations;
}

const collapsedHead = (selection: { empty: boolean; head: number }) => (selection.empty ? selection.head : null);

function decorateAll(doc: PMNode, speller: Speller | null, head: number | null): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      decorations.push(...decorateBlock(node, pos, speller, head));
      return false;
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

/** Underlines misspelled words and reports right-clicks on them. */
export const SpellCheck = Extension.create<unknown, SpellStorage>({
  name: "spellCheck",

  addStorage() {
    return { speller: null, onContextMenu: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<DecorationSet>({
        key: spellKey,
        state: {
          init: (_, state) => decorateAll(state.doc, storage.speller, collapsedHead(state.selection)),
          apply(tr, previous, oldState, newState) {
            const head = collapsedHead(newState.selection);
            if (tr.getMeta(spellKey) === "rebuild") return decorateAll(newState.doc, storage.speller, head);
            if (!tr.docChanged && !tr.selectionSet) return previous;

            let set = previous.map(tr.mapping, tr.doc);
            for (const [pos, node] of changedBlocks(tr, oldState, newState, true)) {
              set = set.remove(set.find(pos, pos + node.nodeSize));
              set = set.add(newState.doc, decorateBlock(node, pos, storage.speller, head));
            }
            return set;
          },
        },
        props: {
          decorations: (state) => spellKey.getState(state),
          handleDOMEvents: {
            contextmenu(view, event) {
              const { speller, onContextMenu } = storage;
              if (!speller || !onContextMenu) return false;
              const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
              if (!hit) return false;
              const $pos = view.state.doc.resolve(hit.pos);
              if (!$pos.parent.isTextblock) return false;
              const found = wordsIn(blockText($pos.parent)).find(
                (w) => w.start <= $pos.parentOffset && $pos.parentOffset <= w.end,
              );
              if (!found || speller.isCorrect(found.word)) return false;
              event.preventDefault();
              onContextMenu({
                word: found.word,
                from: $pos.start() + found.start,
                to: $pos.start() + found.end,
                x: event.clientX,
                y: event.clientY,
              });
              return true;
            },
          },
        },
      }),
    ];
  },
});
