import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import { findNode, parentOf } from "../lib/tree";
import { Crumbs } from "./Crumbs";
import { useImageUrl } from "./useImageUrl";

/** An image from the book, shown large. In a character's folder it can become their portrait. */
export function ImageView({ path }: { path: string }) {
  const node = useStore((s) => findNode(s.tree, path));
  const card = useStore((s) => s.characters.find((c) => parentOf(c.id) === parentOf(path)));
  const updateCharacter = useStore((s) => s.updateCharacter);
  const url = useImageUrl(path);
  const [dimensions, setDimensions] = useState<string>("");

  useEffect(() => setDimensions(""), [path]);

  if (!node) return <div className="empty-state">This image no longer exists.</div>;
  const isPortrait = card?.image === node.name;

  return (
    <div className="page-scroll">
      <div className="image-view">
        <Crumbs />
        <h1 className="folder-title">{node.name}</h1>
        {dimensions && <p className="muted">{dimensions}</p>}
        <div className="image-frame">{url ? <img src={url} alt={node.name} onLoad={(e) => setDimensions(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} px`)} /> : <p className="muted">Loading…</p>}</div>
        {card && (
          <div className="folder-actions">
            <button className="primary" disabled={isPortrait} onClick={() => updateCharacter({ ...card, image: node.name, gallery: [...card.gallery.filter((g) => g !== node.name), ...(card.image && card.image !== node.name ? [card.image] : [])] })}>
              {isPortrait ? `Portrait of ${card.name}` : `Use as ${card.name}'s portrait`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
