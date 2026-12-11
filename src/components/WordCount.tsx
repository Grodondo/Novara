import { useMemo } from "react";
import { countWords } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText, readingMinutes } from "../lib/text";
import { dayKey, useStats, writtenOn } from "../lib/stats";
import { totalsByPath } from "../lib/tree";
import { Modal } from "./Modal";

export function WordCount() {
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const words = useStore((s) => s.words);
  const view = useStore((s) => s.view);
  const today = useStats((s) => writtenOn(s.stats, dayKey()));
  const { openDialog } = useStore.getState();

  const manuscript = useMemo(() => totalsByPath(tree, words).get("Manuscript") ?? 0, [tree, words]);
  const current = useMemo(() => {
    if (view.kind !== "document") return null;
    const text = htmlToText(docs[view.path] ?? "");
    return { words: countWords(text), characters: text.replace(/\s/g, "").length, withSpaces: text.replace(/\n/g, "").length };
  }, [view, docs]);

  return (
    <Modal title="Word count" onClose={() => openDialog(null)}>
      <dl className="stats">
        <dt>Manuscript</dt>
        <dd>
          {manuscript.toLocaleString()} words <span className="muted">· about {readingMinutes(manuscript)} min to read</span>
        </dd>
        <dt>Today</dt>
        <dd>
          {today.toLocaleString()} words written{" "}
          <button className="link-btn" onClick={() => openDialog({ kind: "goals" })}>
            Set goals…
          </button>
        </dd>
        {current && (
          <>
            <dt>This document</dt>
            <dd>
              {current.words.toLocaleString()} words
              <span className="muted"> · {current.withSpaces.toLocaleString()} characters ({current.characters.toLocaleString()} without spaces)</span>
            </dd>
          </>
        )}
      </dl>
    </Modal>
  );
}
