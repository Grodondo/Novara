import { User } from "lucide-react";
import type { Character } from "../lib/types";

/** A character's small icon: a profile silhouette on a disc in their colour. (Never their portrait.) */
export function Avatar({ character, size }: { character: Character; size: number }) {
  return (
    <span className="avatar avatar-fallback" style={{ width: size, height: size, background: character.color }} aria-label={character.name}>
      <User size={Math.round(size * 0.66)} strokeWidth={2.2} color="#fff" />
    </span>
  );
}
