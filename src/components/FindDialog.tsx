import { CaseSensitive, FileText, Replace, Search, WholeWord } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { findInDocs, replaceInHtml } from "../lib/findReplace";
import { takeSnapshot } from "../lib/history";
import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";
import { Modal } from "./Modal";
import { t, nMatches, nPages } from "../i18n";

function Toggle({ on, onChange, label, children }: { on: boolean; onChange: (v: boolean) => void; label: string; children: ReactNode }) {
  return (
    <button type="button" className={`find-toggle${on ? " on" : ""}`} onClick={() => onChange(!on)} title={label} aria-label={label} aria-pressed={on}>
      {children}
    </button>
  );
}

/** Find and replace across the whole book: every page, with each match shown in context. */
export function FindDialog() {
  const docs = useStore((s) => s.docs);
  const tree = useStore((s) => s.tree);
  const { openDialog, open, replaceTexts } = useStore.getState();
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [manuscriptOnly, setManuscriptOnly] = useState(false);
  const [snapshotFirst, setSnapshotFirst] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const options = { query, matchCase, wholeWord };
  const hits = useMemo(() => findInDocs(docs, options, (p) => !manuscriptOnly || p.startsWith("Manuscript/")), [docs, query, matchCase, wholeWord, manuscriptOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = hits.reduce((n, h) => n + h.count, 0);
  const titleOf = (path: string) => findNode(tree, path)?.title ?? path;

  const replacePages = async (paths: string[]) => {
    const changes: Record<string, string> = {};
    let count = 0;
    for (const path of paths) {
      const r = replaceInHtml(docs[path] ?? "", options, replacement);
      if (r.count) {
        changes[path] = r.html;
        count += r.count;
      }
    }
    if (!count) return;
    const root = useStore.getState().root;
    if (snapshotFirst && root) await takeSnapshot(root, docs, t("Before replacing “{query}”", { query }), false).catch(() => undefined);
    replaceTexts(changes);
    const pages = Object.keys(changes).length;
    setDone(t("Replaced {matches} in {pages}.", { matches: nMatches(count), pages: nPages(pages) }));
  };

  return (
    <Modal title={t("Find and replace")} onClose={() => openDialog(null)} wide>
      <div className="find">
        <div className="find-bar">
          <label className="find-field">
            <Search size={16} />
            <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setDone(null); }} placeholder={t("Find")} aria-label={t("Find")} />
            <span className="find-toggles">
              <Toggle on={matchCase} onChange={setMatchCase} label={t("Match case")}>
                <CaseSensitive size={17} />
              </Toggle>
              <Toggle on={wholeWord} onChange={setWholeWord} label={t("Whole words only")}>
                <WholeWord size={17} />
              </Toggle>
            </span>
          </label>
          <label className="find-field">
            <Replace size={16} />
            <input value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder={t("Replace with")} aria-label={t("Replace with")} />
          </label>
        </div>

        <div className="find-bar-row">
          <label className="find-check">
            <input type="checkbox" checked={manuscriptOnly} onChange={(e) => setManuscriptOnly(e.target.checked)} /> {t("Manuscript only")}</label>
          <label className="find-check" title={t("Keeps a copy of the book in Version history before changing it")}>
            <input type="checkbox" checked={snapshotFirst} onChange={(e) => setSnapshotFirst(e.target.checked)} /> {t("Take a snapshot first")}</label>
          <span className="find-summary">{query ? (total ? t("{matches} in {pages}", { matches: nMatches(total), pages: nPages(hits.length) }) : t("No matches")) : t("Type to search every page")}</span>
          <button className="primary" disabled={!total} onClick={() => void replacePages(hits.map((h) => h.path))}>
            {t("Replace all")}</button>
        </div>

        {done && <p className="find-done">{done}</p>}

        <ul className="find-results">
          {hits.map((h) => (
            <li key={h.path} className="find-card">
              <div className="find-page">
                <button className="find-open" onClick={() => { openDialog(null); open(h.path); }} title={t("Open this page")}>
                  <FileText size={15} />
                  <span>{titleOf(h.path)}</span>
                  <span className="lp-count">{h.count}</span>
                </button>
                <button className="find-replace-one" onClick={() => void replacePages([h.path])}>
                  {t("Replace here")}</button>
              </div>
              {h.excerpts.map((x, i) => (
                <p key={i} className="find-excerpt">
                  …{x.before}
                  <mark>{x.match}</mark>
                  {replacement && <ins>{replacement}</ins>}
                  {x.after}…
                </p>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
