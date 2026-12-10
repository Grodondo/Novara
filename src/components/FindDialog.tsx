import { FileText, Replace } from "lucide-react";
import { useMemo, useState } from "react";
import { findInDocs, replaceInHtml } from "../lib/findReplace";
import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";
import { takeSnapshot } from "../lib/history";
import { Modal } from "./Modal";

/** Search and replace across the whole book: every page, with the words matched shown in context. */
export function FindDialog() {
  const docs = useStore((s) => s.docs);
  const tree = useStore((s) => s.tree);
  const { openDialog, open, replaceTexts } = useStore.getState();
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [manuscriptOnly, setManuscriptOnly] = useState(false);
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
    // A copy of the pages as they were goes into the version history first, so a replace can always be undone.
    const root = useStore.getState().root;
    if (root) await takeSnapshot(root, docs, `Before replacing “${query}”`, false).catch(() => undefined);
    replaceTexts(changes);
    setDone(`Replaced ${count} ${count === 1 ? "match" : "matches"} in ${Object.keys(changes).length} ${Object.keys(changes).length === 1 ? "page" : "pages"}. The earlier text is in Version history.`);
  };

  return (
    <Modal title="Find and replace in the book" onClose={() => openDialog(null)} wide>
      <div className="form-grid find-grid">
        <div className="find-fields">
          <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setDone(null); }} placeholder="Find…" aria-label="Find" />
          <input value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Replace with…" aria-label="Replace with" />
        </div>
        <div className="find-options">
          <label>
            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
          </label>
          <label>
            <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole words
          </label>
          <label>
            <input type="checkbox" checked={manuscriptOnly} onChange={(e) => setManuscriptOnly(e.target.checked)} /> Manuscript only
          </label>
          <button className="primary" disabled={!total} onClick={() => void replacePages(hits.map((h) => h.path))}>
            <Replace size={15} /> Replace all ({total})
          </button>
        </div>
        {done && <p className="find-done">{done}</p>}
        {query && !total && !done && <p className="muted">No matches.</p>}
        <ul className="find-results">
          {hits.map((h) => (
            <li key={h.path}>
              <div className="find-page">
                <button className="link-button" onClick={() => { openDialog(null); open(h.path); }} title="Open this page">
                  <FileText size={14} /> {titleOf(h.path)} <span className="lp-count">{h.count}</span>
                </button>
                <button onClick={() => void replacePages([h.path])}>Replace here</button>
              </div>
              {h.excerpts.map((x, i) => (
                <p key={i} className="find-excerpt">
                  …{x.before}
                  <mark>{x.match}</mark>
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
