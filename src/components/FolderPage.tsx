import { useMemo } from "react";
import { useStore } from "../lib/store";
import { findNode, isRootFolder, totalsByPath } from "../lib/tree";
import { Avatar } from "./Avatar";
import { formatCount, KIND_LABEL } from "./Sidebar";

export function FolderPage({ path }: { path: string }) {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const characters = useStore((s) => s.characters);
  const { open, createItem, setRenaming, remove } = useStore.getState();
  const node = findNode(tree, path);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);

  if (!node) return <div className="empty-state">This folder no longer exists.</div>;
  const children = node.children ?? [];
  const root = isRootFolder(path);

  return (
    <div className="page-scroll">
      <div className="folder-page">
        <p className="eyebrow">{root ? "Section" : "Folder"}</p>
        <h1 className="folder-title">{node.title}</h1>
        <p className="muted">
          {children.length} item{children.length === 1 ? "" : "s"} · {(totals.get(path) ?? 0).toLocaleString()} words
        </p>

        <div className="folder-actions">
          <button className="primary" onClick={() => void createItem(path, "document")}>
            New document
          </button>
          <button onClick={() => void createItem(path, "character")}>New character</button>
          <button onClick={() => void createItem(path, "folder")}>New folder</button>
          {!root && (
            <>
              <button onClick={() => setRenaming(path)}>Rename</button>
              <button className="danger" onClick={() => void remove(path)}>
                Delete
              </button>
            </>
          )}
        </div>

        {children.length === 0 ? (
          <p className="empty-hint">Nothing here yet.</p>
        ) : (
          <ul className="folder-list">
            {children.map((child) => {
              const character = characters.find((c) => c.id === child.path);
              return (
                <li key={child.path}>
                  <button className="folder-item" onClick={() => open(child.path)}>
                    {character && <Avatar character={character} size={22} />}
                    <span className="folder-item-title">{child.title}</span>
                    <span className="folder-item-kind">{KIND_LABEL[child.kind]}</span>
                    <span className="folder-item-count">{(totals.get(child.path) ?? 0) > 0 ? `${formatCount(totals.get(child.path) ?? 0)} words` : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
