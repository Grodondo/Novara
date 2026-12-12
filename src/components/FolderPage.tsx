import { useMemo, useState } from "react";
import { pickImage } from "../lib/api";
import { useStore } from "../lib/store";
import { cardOf, displayTitle, findNode, totalsByPath } from "../lib/tree";
import { CharacterTiles } from "./CharacterTiles";
import { Crumbs } from "./Crumbs";
import { useBackgroundMenu } from "./ItemMenu";
import { FolderTiles } from "./Tiles";
import { t, nItems, nWords } from "../i18n";

export function FolderPage({ path }: { path: string }) {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const characters = useStore((s) => s.characters);
  const [query, setQuery] = useState("");
  const { createItem, createCharacter, addImage } = useStore.getState();
  const node = findNode(tree, path);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  const bg = useBackgroundMenu(() => {
    const picture = async () => {
      const source = await pickImage();
      if (source) await addImage(path, source);
    };
    const doc = { label: t("New document"), onSelect: () => void createItem(path, "document") };
    const character = { label: t("New character"), onSelect: () => void createCharacter(path) };
    const folder = { label: path === "Characters" || path.startsWith("Characters/") ? t("New group") : t("New folder"), onSelect: () => void createItem(path, "folder") };
    const inCharacters = path === "Characters" || path.startsWith("Characters/");
    return [...(inCharacters ? [character, folder, doc] : [doc, character, folder]), { label: t("Add image…"), onSelect: () => void picture(), separatorBefore: true }];
  });

  if (!node) return <div className="empty-state">{t("This folder no longer exists.")}</div>;
  const children = node.children ?? [];
  // In the Characters section a folder shows its characters as cards instead of a plain list.
  const inCharacters = path === "Characters" || path.startsWith("Characters/");
  const others = inCharacters ? children.filter((c) => c.kind !== "character" && c.kind !== "folder") : children;
  const needle = query.trim().toLowerCase();
  const shown = !needle
    ? children
    : children.filter((n) => {
        const card = n.kind === "character" ? n : cardOf(n);
        const c = card && characters.find((x) => x.id === card.path);
        const hay = c ? [c.name, c.role, c.summary, ...c.aliases].join(" ") : n.title;
        return hay.toLowerCase().includes(needle);
      });
  const addPicture = async () => {
    const source = await pickImage();
    if (source) await addImage(path, source);
  };

  return (
    <div className="page-scroll" onContextMenu={bg.onContextMenu}>
      {bg.element}
      <div className={`folder-page${inCharacters ? " wide" : ""}`}>
        <Crumbs />
        <h1 className="folder-title">{displayTitle(path, node.title)}</h1>
        <p className="muted">
          {nItems(children.length)} · {nWords(totals.get(path) ?? 0)}
        </p>

        {inCharacters && children.length > 0 && (
          <input className="char-search" type="search" placeholder={t("Search characters")} aria-label={t("Search characters")} value={query} onChange={(e) => setQuery(e.target.value)} />
        )}

        <div className="folder-actions">
          {inCharacters ? (
            <>
              <button className="primary" onClick={() => void createCharacter(path)}>
                {t("New character")}</button>
              <button onClick={() => void createItem(path, "folder")}>{t("New group")}</button>
              <button onClick={() => void createItem(path, "document")}>{t("New document")}</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => void createItem(path, "document")}>
                {t("New document")}</button>
              <button onClick={() => void createCharacter(path)}>{t("New character")}</button>
              <button onClick={() => void createItem(path, "folder")}>{t("New folder")}</button>
            </>
          )}
          <button onClick={() => void addPicture()}>{t("Add image…")}</button>
        </div>

        {inCharacters && (
          <>
            <CharacterTiles nodes={shown} />
            {children.length > 0 && shown.length === 0 && <p className="empty-hint">{t("No characters match “{query}”.", { query })}</p>}
            {children.length === 0 && <p className="empty-hint">{t("No characters yet. Create one to start their card.")}</p>}
          </>
        )}

        {others.length === 0 ? (
          !inCharacters && <p className="empty-hint">{t("Nothing here yet.")}</p>
        ) : (
          <>
            {inCharacters && <h2 className="folder-subhead">{t("Other pages")}</h2>}
            <FolderTiles nodes={others} />
          </>
        )}
      </div>
    </div>
  );
}
