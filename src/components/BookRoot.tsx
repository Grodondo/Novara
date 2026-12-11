import { useMemo } from "react";
import { useStore } from "../lib/store";
import { totalsByPath } from "../lib/tree";
import { Crumbs } from "./Crumbs";
import { FolderTiles } from "./Tiles";

/** The top of the book: its sections (Manuscript, Characters, Places, Notes, Research) as big tiles. */
export function BookRoot() {
  const tree = useStore((s) => s.tree);
  const meta = useStore((s) => s.meta);
  const words = useStore((s) => s.words);
  const total = useMemo(() => [...totalsByPath(tree, words).entries()].filter(([p]) => !p.includes("/")).reduce((n, [, w]) => n + w, 0), [tree, words]);

  return (
    <div className="page-scroll">
      <div className="folder-page wide">
        <Crumbs />
        <p className="eyebrow">Book</p>
        <h1 className="folder-title">{meta?.title ?? "Book"}</h1>
        <p className="muted">
          {meta?.author ? `${meta.author} · ` : ""}
          {total.toLocaleString()} words in the manuscript
        </p>
        <FolderTiles nodes={tree} />
      </div>
    </div>
  );
}
