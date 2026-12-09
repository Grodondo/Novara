import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** Plain text of a textblock where every offset equals the document offset (leaf nodes become "\n"). */
export function blockText(block: PMNode): string {
  let text = "";
  block.forEach((child) => {
    text += child.isText ? (child.text ?? "") : "\n".repeat(child.nodeSize);
  });
  return text;
}

function collectBlocks(doc: PMNode, from: number, to: number, into: Map<number, PMNode>) {
  doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
    if (node.isTextblock) {
      into.set(pos, node);
      return false;
    }
    return true;
  });
}

/**
 * The textblocks a transaction touched, so decorations can be rebuilt for just those.
 * With `includeSelection`, the blocks holding the old and new cursor are included too.
 */
export function changedBlocks(
  tr: Transaction,
  oldState: EditorState,
  newState: EditorState,
  includeSelection = false,
): Map<number, PMNode> {
  const blocks = new Map<number, PMNode>();
  const maps = tr.mapping.maps;
  maps.forEach((stepMap, i) => {
    stepMap.forEach((_os, _oe, newStart, newEnd) => {
      let from = newStart;
      let to = newEnd;
      for (let j = i + 1; j < maps.length; j++) {
        from = maps[j].map(from, -1);
        to = maps[j].map(to, 1);
      }
      collectBlocks(newState.doc, from, to, blocks);
    });
  });
  if (includeSelection) {
    const oldHead = tr.mapping.map(oldState.selection.head);
    collectBlocks(newState.doc, oldHead, oldHead, blocks);
    collectBlocks(newState.doc, newState.selection.head, newState.selection.head, blocks);
  }
  return blocks;
}
