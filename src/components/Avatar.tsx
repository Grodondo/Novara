import { UserRound } from "lucide-react";
import type { Character } from "../lib/types";

/** A character's small icon: the classic filled profile bust on a disc in their colour. (Never their portrait.) */
export function Avatar({ character, size }: { character: Character; size: number }) {
  return (
    <span className="avatar avatar-fallback" style={{ width: size, height: size, background: character.color }} aria-label={character.name}>
      <UserRound size={Math.round(size * 0.68)} strokeWidth={1.6} color="#fff" fill="#fff" />
    </span>
  );
}
