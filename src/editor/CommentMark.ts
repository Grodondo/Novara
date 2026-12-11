import { Mark, mergeAttributes } from "@tiptap/core";
import { startComment } from "./comments";

/** A note in the margin, attached to some words. It is kept in the page's HTML and never exported. */
export const CommentMark = Mark.create({
  name: "comment",
  inclusive: false,
  excludes: "",

  addAttributes() {
    return {
      id: { default: null, parseHTML: (el) => el.getAttribute("data-comment-id"), renderHTML: (a) => ({ "data-comment-id": a.id }) },
      text: { default: "", parseHTML: (el) => el.getAttribute("data-comment") ?? "", renderHTML: (a) => ({ "data-comment": a.text, title: a.text }) },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-comment-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes({ class: "comment-mark" }, HTMLAttributes), 0];
  },

  addKeyboardShortcuts() {
    return { "Mod-Alt-m": () => startComment(this.editor) || true };
  },
});
