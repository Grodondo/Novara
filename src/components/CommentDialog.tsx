import { useState } from "react";
import { getActiveEditor } from "../editor/editorRef";
import { pendingComment, removeComment, saveComment } from "../editor/comments";
import { useStore } from "../lib/store";
import { Modal } from "./Modal";

/** Write, change or delete the note on some words. */
export function CommentDialog() {
  const { openDialog } = useStore.getState();
  const target = pendingComment();
  const [text, setText] = useState(target?.text ?? "");
  const close = () => openDialog(null);
  if (!target) return null;
  const editor = getActiveEditor();

  return (
    <Modal
      title={target.id ? "Comment" : "New comment"}
      onClose={close}
      footer={
        <>
          {target.id && (
            <button
              className="danger"
              onClick={() => {
                if (editor && target.id) removeComment(editor, target.id);
                close();
              }}
            >
              Delete
            </button>
          )}
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            disabled={!text.trim()}
            onClick={() => {
              if (editor) saveComment(editor, text.trim());
              close();
            }}
          >
            Save
          </button>
        </>
      }
    >
      <blockquote className="comment-quote">{target.quote}</blockquote>
      <textarea autoFocus rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your note about these words…" aria-label="Comment" style={{ width: "100%" }} />
    </Modal>
  );
}
