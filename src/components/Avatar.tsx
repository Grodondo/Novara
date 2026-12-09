import type { Character } from "../lib/types";
import { useImageUrl } from "./useImageUrl";

export function Avatar({ character, size }: { character: Character; size: number }) {
  const url = useImageUrl(character.image);
  const style = { width: size, height: size, background: character.color };
  return url ? (
    <img className="avatar" style={{ width: size, height: size }} src={url} alt={character.name} />
  ) : (
    <div className="avatar avatar-fallback" style={{ ...style, fontSize: size * 0.45 }}>
      {character.name.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}
