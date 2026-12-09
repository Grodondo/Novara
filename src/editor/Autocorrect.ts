import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { autocorrect, type AutocorrectOptions } from "../lib/autocorrect";

export const autocorrectKey = new PluginKey("autocorrect");

export interface AutocorrectStorage {
  options: AutocorrectOptions | null;
}

interface LastCorrection {
  doc: PMNode;
  from: number;
  insertedLength: number;
  original: string;
}

const CONTEXT_CHARS = 80;

/**
 * Corrects as you type (quotes, dashes, ellipses, typos, capitals). Pressing Backspace
 * right after a correction restores exactly what you typed, like Word.
 */
export const Autocorrect = Extension.create<unknown, AutocorrectStorage>({
  name: "autocorrect",

  addStorage() {
    return { options: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    let last: LastCorrection | null = null;

    return [
      new Plugin({
        key: autocorrectKey,
        props: {
          handleTextInput(view, from, to, text) {
            const options = storage.options;
            if (!options || view.composing) return false;
            const $from = view.state.doc.resolve(from);
            if (!$from.parent.isTextblock || $from.parent.type.spec.code || from !== to) return false;

            const start = Math.max(0, $from.parentOffset - CONTEXT_CHARS);
            const before = $from.parent.textBetween(start, $from.parentOffset, undefined, "\n");
            const edit = autocorrect(before, text, options);
            if (!edit) return false;

            const replaceFrom = from - edit.deleteBefore;
            const original = before.slice(before.length - edit.deleteBefore) + text;
            const tr = view.state.tr.insertText(edit.insert, replaceFrom, to);
            tr.setSelection(TextSelection.create(tr.doc, replaceFrom + edit.insert.length));
            view.dispatch(tr);
            last = edit.insert ? { doc: view.state.doc, from: replaceFrom, insertedLength: edit.insert.length, original } : null;
            return true;
          },

          handleKeyDown(view, event) {
            if (event.key !== "Backspace" || !last) return false;
            const { selection, doc } = view.state;
            const undo = last;
            last = null;
            if (doc !== undo.doc || !selection.empty || selection.from !== undo.from + undo.insertedLength) return false;

            const tr = view.state.tr.insertText(undo.original, undo.from, selection.from);
            tr.setSelection(TextSelection.create(tr.doc, undo.from + undo.original.length));
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});
