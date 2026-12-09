import type { Editor } from "@tiptap/core";

let active: Editor | null = null;

/** The editor of the document being edited, so menus and shortcuts outside it can drive it. */
export const getActiveEditor = () => active;
export const setActiveEditor = (editor: Editor | null) => {
  active = editor;
};
