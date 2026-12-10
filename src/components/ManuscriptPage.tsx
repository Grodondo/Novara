import { FileText, Folder, FolderPlus, LayoutGrid, List as ListIcon, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { displayTitle, findNode, isRootFolder, totalsByPath } from "../lib/tree";
import type { TreeNode } from "../lib/types";
import { Crumbs } from "./Crumbs";

const VIEW_KEY = "manuscript-view";

const preview = (html: string, length: number) => {
  const text = htmlToText(html).replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
};

/** The Manuscript and its chapter folders: folders and pages as big tiles, the way a file manager shows large icons. */
export function ManuscriptPage({ path }: { path: string }) {
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const words = useStore((s) => s.words);
  const { open, createItem, setRenaming, remove } = useStore.getState();
  const [view, setViewState] = useState<"tiles" | "list">(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "tiles"));
  const setView = (v: "tiles" | "list") => {
    localStorage.setItem(VIEW_KEY, v);
    setViewState(v);
  };
  const node = findNode(tree, path);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  if (!node) return <div className="empty-state">This folder no longer exists.</div>;

  const children = (node.children ?? []).filter((c) => c.kind === "folder" || c.kind === "document");
  const root = isRootFolder(path);
  const count = (n: TreeNode) => (n.children ?? []).filter((c) => c.kind === "folder" || c.kind === "document").length;
  const wordsOf = (n: TreeNode) => totals.get(n.path) ?? 0;

  return (
    <div className="page-scroll">
      <div className="folder-page wide">
        <Crumbs />
        <p className="eyebrow">{root ? "Section" : "Folder"}</p>
        <h1 className="folder-title">{displayTitle(path, node.title)}</h1>
        <p className="muted">
          {children.length} item{children.length === 1 ? "" : "s"} · {(totals.get(path) ?? 0).toLocaleString()} words
        </p>

        <div className="folder-actions">
          <button className="primary" onClick={() => void createItem(path, "document")}>
            <Plus size={15} /> New document
          </button>
          <button onClick={() => void createItem(path, "folder")}>
            <FolderPlus size={15} /> New folder
          </button>
          {!root && (
            <>
              <button onClick={() => setRenaming(path)}>Rename</button>
              <button className="danger" onClick={() => void remove(path)}>
                Delete
              </button>
            </>
          )}
          <span className="ms-view" role="group" aria-label="View">
            <button className={view === "tiles" ? "on" : ""} onClick={() => setView("tiles")} title="Large tiles" aria-label="Large tiles">
              <LayoutGrid size={16} />
            </button>
            <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} title="List" aria-label="List">
              <ListIcon size={16} />
            </button>
          </span>
        </div>

        {children.length === 0 && <p className="empty-hint">Nothing here yet. Add a document to start writing, or a folder to group chapters and scenes.</p>}

        {view === "tiles" ? (
          <ul className="ms-tiles">
            {children.map((child) => (
              <li key={child.path}>
                <button className="ms-tile" onClick={() => open(child.path)} title={child.title}>
                  {child.kind === "folder" ? (
                    <span className="ms-thumb is-folder">
                      <Folder size={64} strokeWidth={0.8} />
                      <span className="ms-badge">{count(child)}</span>
                    </span>
                  ) : (
                    <span className="ms-thumb is-page">
                      <span className="ms-sheet">{preview(docs[child.path] ?? "", 230) || <em>Empty page</em>}</span>
                    </span>
                  )}
                  <span className="ms-name">{child.title}</span>
                  <span className="ms-meta">{child.kind === "folder" ? `${count(child)} item${count(child) === 1 ? "" : "s"} · ` : ""}{wordsOf(child).toLocaleString()} words</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="ms-list">
            {children.map((child) => (
              <li key={child.path}>
                <button onClick={() => open(child.path)}>
                  {child.kind === "folder" ? <Folder size={20} strokeWidth={1.5} /> : <FileText size={20} strokeWidth={1.5} />}
                  <span className="ms-list-name">{child.title}</span>
                  <span className="ms-list-excerpt">{child.kind === "document" ? preview(docs[child.path] ?? "", 110) : `${count(child)} item${count(child) === 1 ? "" : "s"}`}</span>
                  <span className="ms-list-words">{wordsOf(child).toLocaleString()} words</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
