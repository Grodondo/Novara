import type { Character } from "../lib/types";
import { joinPath, parentOf } from "../lib/tree";
import { useImageUrl } from "./useImageUrl";

/** A character's portrait, or a plain disc in their colour when they have none. */
export function Avatar({ character, size }: { character: Character; size: number }) {
  const url = useImageUrl(character.image ? joinPath(parentOf(character.id), character.image) : undefined);
  return url ? (
    <img className="avatar" style={{ width: size, height: size }} src={url} alt={character.name} />
  ) : (
    <span className="avatar avatar-fallback" style={{ width: size, height: size, background: character.color }} aria-label={character.name} />
  );
}
