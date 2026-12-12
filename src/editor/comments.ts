import type { Editor } from "@tiptap/core";
import { getActiveEditor } from "./editorRef";
import { useStore } from "../lib/store";
import { t } from "../i18n";

export interface CommentInfo {
  id: string;
  text: string;
  quote: string;
  from: number;
  to: number;
}

interface Pending {
  id?: string;
  text: string;
  quote: string;
  from: number;
  to: number;
}

let pending: Pending | null = null;
export const pendingComment = () => pending;

/** Every comment in the page, in reading order, with the words it is attached to. */
export function listComments(editor: Editor): CommentInfo[] {
  const found = new Map<string, CommentInfo>();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type.name === "comment");
    if (!mark) return;
    const id = String(mark.attrs.id);
    const known = found.get(id);
    if (known) {
      known.to = pos + node.nodeSize;
      known.quote += node.text ?? "";
    } else found.set(id, { id, text: String(mark.attrs.text ?? ""), quote: node.text ?? "", from: pos, to: pos + node.nodeSize });
  });
  return [...found.values()];
}

/** Opens the comment window for the selected words. */
export function startComment(editor: Editor): boolean {
  const { from, to } = editor.state.selection;
  if (from === to) {
    useStore.getState().notify(t("Select the words you want to comment on first."));
    return false;
  }
  pending = { from, to, text: "", quote: editor.state.doc.textBetween(from, to, " ") };
  useStore.getState().openDialog({ kind: "comment" });
  return true;
}

export function editComment(editor: Editor, id: string) {
  const comment = listComments(editor).find((c) => c.id === id);
  if (!comment) return;
  pending = { ...comment };
  useStore.getState().openDialog({ kind: "comment" });
}

export function saveComment(editor: Editor, text: string) {
  if (!pending) return;
  const type = editor.schema.marks.comment;
  const tr = editor.state.tr;
  const id = pending.id ?? `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  if (pending.id) for (const c of listComments(editor).filter((c) => c.id === id)) tr.removeMark(c.from, c.to, type);
  tr.addMark(pending.from, pending.to, type.create({ id, text }));
  editor.view.dispatch(tr);
  pending = null;
}

export function removeComment(editor: Editor, id: string) {
  const type = editor.schema.marks.comment;
  const tr = editor.state.tr;
  for (const c of listComments(editor).filter((c) => c.id === id)) tr.removeMark(c.from, c.to, type);
  editor.view.dispatch(tr);
  pending = null;
}

export function jumpToComment(id: string) {
  const editor = getActiveEditor();
  const comment = editor && listComments(editor).find((c) => c.id === id);
  if (editor && comment) editor.chain().focus().setTextSelection({ from: comment.from, to: comment.to }).scrollIntoView().run();
}
