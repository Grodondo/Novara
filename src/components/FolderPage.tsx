import { useMemo } from "react";
import { pickImage } from "../lib/api";
import { useStore } from "../lib/store";
import { cardOf, displayTitle, findNode, isRootFolder, totalsByPath } from "../lib/tree";
import { CharacterTiles } from "./CharacterTiles";
import { Crumbs } from "./Crumbs";
import { FolderTiles } from "./Tiles";

export function FolderPage({ path }: { path: string }) {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const characters = useStore((s) => s.characters);
  const { createItem, createCharacter, addImage, setRenaming, remove } = useStore.getState();
  const node = findNode(tree, path);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);

  if (!node) return <div className="empty-state">This folder no longer exists.</div>;
  const children = node.children ?? [];
  const root = isRootFolder(path);
  const card = cardOf(node);
  const character = card ? characters.find((c) => c.id === card.path) : undefined;
  // In the Characters section a folder shows its characters as cards instead of a plain list.
  const inCharacters = path === "Characters" || path.startsWith("Characters/");
  const others = inCharacters ? children.filter((c) => c.kind !== "character" && c.kind !== "folder") : children;
  const addPicture = async () => {
    const source = await pickImage();
    if (source) await addImage(path, source);
  };

  return (
    <div className="page-scroll">
      <div className={`folder-page${inCharacters ? " wide" : ""}`}>
        <Crumbs />
        <p className="eyebrow">{root ? "Section" : character ? "Character" : "Folder"}</p>
        <h1 className="folder-title">{displayTitle(path, node.title)}</h1>
        <p className="muted">
          {children.length} item{children.length === 1 ? "" : "s"} · {(totals.get(path) ?? 0).toLocaleString()} words
        </p>

        <div className="folder-actions">
          {inCharacters ? (
            <>
              <button className="primary" onClick={() => void createCharacter(path)}>
                New character
              </button>
              <button onClick={() => void createItem(path, "folder")}>New group</button>
              <button onClick={() => void createItem(path, "document")}>New document</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => void createItem(path, "document")}>
                New document
              </button>
              <button onClick={() => void createCharacter(path)}>New character</button>
              <button onClick={() => void createItem(path, "folder")}>New folder</button>
            </>
          )}
          <button onClick={() => void addPicture()}>Add image…</button>
          {!root && (
            <>
              <button onClick={() => setRenaming(path)}>Rename</button>
              <button className="danger" onClick={() => void remove(path)}>
                Delete
              </button>
            </>
          )}
        </div>

        {inCharacters && (
          <>
            <CharacterTiles nodes={children} />
            {children.length === 0 && <p className="empty-hint">No characters yet. Create one to start their card.</p>}
          </>
        )}

        {others.length === 0 ? (
          !inCharacters && <p className="empty-hint">Nothing here yet.</p>
        ) : (
          <>
            {inCharacters && <h2 className="folder-subhead">Other pages</h2>}
            <FolderTiles nodes={others} />
          </>
        )}
      </div>
    </div>
  );
}
