import { useMemo } from "react";
import { useStore } from "../lib/store";
import { languageOf } from "../lib/languages";
import { dayKey, useStats, writtenOn } from "../lib/stats";
import { totalsByPath } from "../lib/tree";
import { t } from "../i18n";

export function StatusBar() {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const view = useStore((s) => s.view);
  const saveState = useStore((s) => s.saveState);
  const notice = useStore((s) => s.notice);
  const clickOpens = useStore((s) => s.clickOpensCharacter);
  const meta = useStore((s) => s.meta);
  const { setClickOpens, dismissNotice, openDialog } = useStore.getState();

  const manuscriptWords = useMemo(() => totalsByPath(tree, words).get("Manuscript") ?? 0, [tree, words]);
  const daily = meta?.goals?.daily;
  const today = useStats((s) => (daily ? writtenOn(s.stats, dayKey()) : 0));
  const current = view.kind === "document" ? (words[view.path] ?? 0) : null;

  return (
    <footer className="statusbar">
      <button className="plain" onClick={() => openDialog({ kind: "wordcount" })} title={t("Word count")}>
        {current !== null && `${t("{n} words here", { n: current.toLocaleString() })} · `}
        {t("{n} in manuscript", { n: manuscriptWords.toLocaleString() })}
      </button>
      {daily ? (
        <button className={`plain goal-chip${today >= daily ? " met" : ""}`} onClick={() => openDialog({ kind: "goals" })} title={t("Today's writing goal")}>
          <span className="goal-chip-bar">
            <i style={{ width: `${Math.min(100, (today / daily) * 100)}%` }} />
          </span>
          {t("Today {done} / {goal}", { done: today.toLocaleString(), goal: daily.toLocaleString() })}
        </button>
      ) : null}
      {notice && (
        <button className="notice" onClick={dismissNotice} title={t("Dismiss")}>
          {notice}
        </button>
      )}
      <span className="statusbar-right">
        <label className="check" title={t("Click a character's name in the text to see their details. Ctrl/Cmd+click opens their card.")}>
          <input type="checkbox" checked={clickOpens} onChange={(e) => setClickOpens(e.target.checked)} />
          {t("Click names for details")}</label>
        <button className="plain" onClick={() => openDialog({ kind: "settings", tab: "writing" })} title={t("Spelling, autocorrect and language")}>
          {languageOf(meta?.language).label}
        </button>
        <span className={`save-state ${saveState}`}>{saveState === "saved" ? t("Saved") : saveState === "saving" ? t("Saving…") : t("Save failed")}</span>
      </span>
    </footer>
  );
}
