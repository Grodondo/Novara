import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../lib/store";
import { Avatar } from "./Avatar";

interface Props {
  characterId: string;
  anchor: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: () => void;
}

const CARD_WIDTH = 320;
const GAP = 8;

export function CharacterHoverCard({ characterId, anchor, onEnter, onLeave, onOpen }: Props) {
  const character = useStore((s) => s.characters.find((c) => c.id === characterId));
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.left, top: anchor.bottom + GAP });

  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 0;
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - CARD_WIDTH - 8));
    const below = anchor.bottom + GAP;
    const top = below + height > window.innerHeight ? Math.max(8, anchor.top - height - GAP) : below;
    setPos({ left, top });
  }, [anchor, character]);

  if (!character) return null;

  return createPortal(
    <div
      ref={ref}
      className="hover-card"
      style={{ left: pos.left, top: pos.top, width: CARD_WIDTH, borderTopColor: character.color }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <Avatar character={character} size={64} />
      <div className="hover-card-body">
        <div className="hover-card-name">{character.name}</div>
        {(character.role || character.age) && (
          <div className="hover-card-meta">{[character.role, character.age && `Age ${character.age}`].filter(Boolean).join(" · ")}</div>
        )}
        {character.aliases.length > 0 && (
          <div className="hover-card-meta">aka {character.aliases.join(", ")}</div>
        )}
        {character.summary && <p className="hover-card-summary">{character.summary}</p>}
        <button className="link-button" onClick={onOpen}>
          Open character →
        </button>
      </div>
    </div>,
    document.body,
  );
}
