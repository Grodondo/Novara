import { LayoutGrid, LayoutDashboard, List as ListIcon, FileText, Folder, FolderPlus, Plus } from "lucide-react";
import { Corkboard } from "./Corkboard";
import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { displayTitle, findNode, totalsByPath } from "../lib/tree";
import type { TreeNode } from "../lib/types";
import { Crumbs } from "./Crumbs";
import { useBackgroundMenu, useItemMenu } from "./ItemMenu";
import { FolderTiles } from "./Tiles";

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
  const { open, createItem } = useStore.getState();
  const bg = useBackgroundMenu(() => [
    { label: "New document", onSelect: () => void createItem(path, "document") },
    { label: "New folder", onSelect: () => void createItem(path, "folder") },
  ]);
  const [view, setViewState] = useState<"tiles" | "list" | "cork">(() => (["list", "cork"].includes(localStorage.getItem(VIEW_KEY) ?? "") ? (localStorage.getItem(VIEW_KEY) as "list" | "cork") : "tiles"));
  const setView = (v: "tiles" | "list" | "cork") => {
    localStorage.setItem(VIEW_KEY, v);
    setViewState(v);
  };
  const menu = useItemMenu();
  const node = findNode(tree, path);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  if (!node) return <div className="empty-state">This folder no longer exists.</div>;

  const children = (node.children ?? []).filter((c) => c.kind === "folder" || c.kind === "document");
  const count = (n: TreeNode) => (n.children ?? []).filter((c) => c.kind === "folder" || c.kind === "document").length;

  return (
    <div className="page-scroll" onContextMenu={bg.onContextMenu}>
      {bg.element}
      <div className="folder-page wide">
        <Crumbs />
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
          <span className="ms-view" role="group" aria-label="View">
            <button className={view === "tiles" ? "on" : ""} onClick={() => setView("tiles")} title="Large tiles" aria-label="Large tiles">
              <LayoutGrid size={16} />
            </button>
            <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} title="List" aria-label="List">
              <ListIcon size={16} />
            </button>
            <button className={view === "cork" ? "on" : ""} onClick={() => setView("cork")} title="Corkboard: index cards you can summarise and reorder" aria-label="Corkboard">
              <LayoutDashboard size={16} />
            </button>
          </span>
        </div>

        {children.length === 0 && <p className="empty-hint">Nothing here yet. Add a document to start writing, or a folder to group chapters and scenes.</p>}

        {view === "tiles" ? (
          <FolderTiles nodes={children} />
        ) : view === "cork" ? (
          <Corkboard nodes={children} totals={totals} />
        ) : (
          <ul className="ms-list">
            <li className="ms-list-head">
              <span />
              <span>Name</span>
              <span>Preview</span>
              <span>Words</span>
            </li>
            {children.map((child) => (
              <li key={child.path}>
                <button
                                    onClick={() => open(child.path)}
                  onContextMenu={(e) => menu.show(e, child)}
                >
                  {child.kind === "folder" ? <Folder size={20} strokeWidth={1.5} /> : <FileText size={20} strokeWidth={1.5} />}
                  <span className="ms-list-name">{child.title}</span>
                  <span className="ms-list-excerpt">{child.kind === "document" ? preview(docs[child.path] ?? "", 110) : `${count(child)} item${count(child) === 1 ? "" : "s"}`}</span>
                  <span className="ms-list-words">{(totals.get(child.path) ?? 0).toLocaleString()} words</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {menu.element}
      </div>
    </div>
  );
}
