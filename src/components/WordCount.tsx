import { useMemo } from "react";
import { countWords } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText, readingMinutes } from "../lib/text";
import { dayKey, useStats, writtenOn } from "../lib/stats";
import { totalsByPath } from "../lib/tree";
import { Modal } from "./Modal";
import { t, nWords } from "../i18n";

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
    <Modal title={t("Word count")} onClose={() => openDialog(null)}>
      <dl className="stats">
        <dt>{t("Manuscript")}</dt>
        <dd>
          {nWords(manuscript)} <span className="muted">· {t("about {n} min to read", { n: readingMinutes(manuscript) })}</span>
        </dd>
        <dt>{t("Today")}</dt>
        <dd>
          {t("{n} words written", { n: today.toLocaleString() })}{" "}
          <button className="link-btn" onClick={() => openDialog({ kind: "goals" })}>
            {t("Set goals…")}</button>
        </dd>
        {current && (
          <>
            <dt>{t("This document")}</dt>
            <dd>
              {nWords(current.words)}
              <span className="muted"> · {t("{n} characters ({m} without spaces)", { n: current.withSpaces.toLocaleString(), m: current.characters.toLocaleString() })}</span>
            </dd>
          </>
        )}
      </dl>
    </Modal>
  );
}
