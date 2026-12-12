import { History, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { compareWithSnapshot, deleteSnapshot, listSnapshots, loadSnapshot, renameSnapshot, takeSnapshot, type SnapshotInfo } from "../lib/history";
import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";
import { Modal } from "./Modal";
import { currentLanguage, t, nWords } from "../i18n";

const when = (time: number) => new Date(time).toLocaleString(currentLanguage(), { dateStyle: "medium", timeStyle: "short" });

/** Snapshots of the whole book: take one, look at what changed since, and bring back a page or everything. */
export function HistoryDialog() {
  const root = useStore((s) => s.root);
  const auto = useStore((s) => Boolean(s.meta?.history?.auto));
  const docs = useStore((s) => s.docs);
  const tree = useStore((s) => s.tree);
  const { openDialog, restorePages, updateMeta } = useStore.getState();
  const [list, setList] = useState<SnapshotInfo[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pages, setPages] = useState<Record<string, string> | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    if (root) setList(await listSnapshots(root));
  };
  useEffect(() => void refresh(), [root]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPages(null);
    if (root && selected) loadSnapshot(root, selected).then(setPages).catch((e) => setError(String(e)));
  }, [root, selected]);

  const changes = useMemo(() => (pages ? compareWithSnapshot(pages, docs) : []), [pages, docs]);
  const titleOf = (path: string) => findNode(tree, path)?.title ?? path.split("/").pop()?.replace(/\.html$/, "") ?? path;
  const current = list.find((s) => s.id === selected);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = (paths: string[]) =>
    run(async () => {
      if (!root || !pages) return;
      // With automatic copies on, going back is itself undoable: today's text is kept first.
      if (auto) await takeSnapshot(root, docs, t("Before going back to {name}", { name: current?.name ?? t("a copy") }), true);
      await restorePages(Object.fromEntries(paths.map((p) => [p, pages[p]])));
      await refresh();
    });

  return (
    <Modal title={t("Version history")} onClose={() => openDialog(null)} wide>
      <div className="history">
        <aside className="history-list">
          <form
            className="history-new"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (!root) return;
                const made = await takeSnapshot(root, docs, name.trim() || t("Snapshot"), false);
                setName("");
                await refresh();
                setSelected(made.id);
              });
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Name this moment (optional)")} aria-label={t("Snapshot name")} />
            <button type="submit" className="primary" disabled={busy}>
              <History size={15} /> {t("Take snapshot")}</button>
          </form>
          <ul>
            {list.map((s) => (
              <li key={s.id}>
                <button className={s.id === selected ? "on" : ""} onClick={() => setSelected(s.id)}>
                  <strong>{s.name}</strong>
                  <small>
                    {when(s.createdAt)} · {nWords(s.words)}{s.auto ? ` · ${t("automatic")}` : ""}
                  </small>
                </button>
              </li>
            ))}
            {!list.length && <li className="muted small">{t("No snapshots yet. Press “Take snapshot” whenever you want a copy to come back to.")}</li>}
          </ul>
          <label className="history-auto" title={t("Off by default: snapshots are only taken when you press the button")}>
            <input type="checkbox" checked={auto} onChange={(e) => updateMeta({ history: { auto: e.target.checked } })} /> {t("Also take one automatically (twice a day, and before restoring)")}</label>
        </aside>

        <section className="history-detail">
          {!current && <p className="muted">{t("Choose a snapshot to see how the book has changed since.")}</p>}
          {current && (
            <>
              <header>
                <input
                  key={current.id + current.name}
                  defaultValue={current.name}
                  aria-label={t("Snapshot name")}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== current.name && void renameSnapshot(root!, current.id, e.target.value.trim()).then(refresh)}
                />
                <span>
                  <button disabled={busy || !changes.length} onClick={() => void restore(changes.filter((c) => c.kind !== "added").map((c) => c.path))} title={t("Put every page back as it was in this snapshot (pages written since are kept)")}>
                    <RotateCcw size={15} /> {t("Restore all")}</button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await deleteSnapshot(root!, current.id);
                        setSelected(null);
                        await refresh();
                      })
                    }
                    title={t("Delete this snapshot")}
                    aria-label={t("Delete snapshot")}
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              </header>
              {pages && !changes.length && <p className="muted">{t("The book is the same as this snapshot.")}</p>}
              <ul className="history-changes">
                {changes.map((c) => (
                  <li key={c.path}>
                    <span className={`tag ${c.kind}`}>{c.kind === "changed" ? t("Edited") : c.kind === "missing" ? t("Deleted since") : t("New since")}</span>
                    <span className="history-page">{titleOf(c.path)}</span>
                    <small>
                      {t("{from} → {to} words", { from: c.before.toLocaleString(), to: c.now.toLocaleString() })}
                    </small>
                    {c.kind !== "added" && (
                      <button disabled={busy} onClick={() => void restore([c.path])}>
                        {c.kind === "missing" ? t("Bring back") : t("Restore")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </section>
      </div>
    </Modal>
  );
}
