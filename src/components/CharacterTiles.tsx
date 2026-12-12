import { useMemo } from "react";
import { countMentions } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { cardOf, joinPath, parentOf } from "../lib/tree";
import type { Character, TreeNode } from "../lib/types";
import { Avatar } from "./Avatar";
import { useItemMenu } from "./ItemMenu";
import { useImageUrl } from "./useImageUrl";
import { plural, t } from "../i18n";

/** One character as a card: their portrait (or a colour panel with their icon), name, role and a few lines about them. */
function CharacterTile({ character, scenes, onOpen, onMenu }: { character: Character; scenes: number; onOpen: () => void; onMenu: (e: React.MouseEvent) => void }) {
  const url = useImageUrl(character.image ? joinPath(parentOf(character.id), character.image) : undefined);
  const facts = [character.role, character.age && t("Age {age}", { age: character.age })].filter(Boolean).join(" · ");
  return (
    <li>
      <button className="char-tile" style={{ ["--tile-color" as string]: character.color }} onClick={onOpen} onContextMenu={onMenu}>
        <span className="char-tile-art">{url ? <img src={url} alt="" draggable={false} /> : <Avatar character={character} size={88} />}</span>
        <span className="char-tile-body">
          <strong>{character.name}</strong>
          {facts && <small>{facts}</small>}
          {character.summary && <span className="char-tile-summary">{character.summary}</span>}
          {character.aliases.length > 0 && (
            <span className="char-tile-aliases">
              {character.aliases.slice(0, 3).map((alias) => (
                <em key={alias}>{alias}</em>
              ))}
              {character.aliases.length > 3 && <em>+{character.aliases.length - 3}</em>}
            </span>
          )}
          <span className="char-tile-foot">{scenes > 0 ? plural(scenes, "In {n} scene", "In {n} scenes") : t("Not in the text yet")}</span>
        </span>
      </button>
    </li>
  );
}

/** The characters of a folder as a grid of cards, with any groups (plain sub-folders) beside them. */
export function CharacterTiles({ nodes }: { nodes: TreeNode[] }) {
  const characters = useStore((s) => s.characters);
  const docs = useStore((s) => s.docs);
  const matcher = useStore((s) => s.matcher);
  const open = useStore((s) => s.open);
  const menu = useItemMenu();

  // How many scenes mention each character, counted in one pass over the book.
  const scenes = useMemo(() => {
    const counts = new Map<string, number>();
    if (!matcher) return counts;
    for (const html of Object.values(docs)) {
      for (const id of countMentions(htmlToText(html), matcher).keys()) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [docs, matcher]);

  const entries = nodes.flatMap((node) => {
    const card = node.kind === "character" ? node : cardOf(node);
    const character = card && characters.find((c) => c.id === card.path);
    return character && card ? [{ node, card, character }] : [];
  });
  const groups = nodes.filter((n) => n.kind === "folder" && !cardOf(n));

  return (
    <>
      {entries.length > 0 && (
        <ul className="char-grid">
          {entries.map(({ node, card, character }) => (
            <CharacterTile key={node.path} character={character} scenes={scenes.get(card.path) ?? 0} onOpen={() => open(card.path)} onMenu={(e) => menu.show(e, node)} />
          ))}
        </ul>
      )}
      {menu.element}
      {groups.length > 0 && (
        <>
          <h2 className="folder-subhead">{t("Groups")}</h2>
          <ul className="char-groups">
            {groups.map((g) => {
              const count = (g.children ?? []).filter((c) => c.kind === "character" || cardOf(c)).length;
              return (
                <li key={g.path}>
                  <button className="char-group" onClick={() => open(g.path)}>
                    <strong>{g.title}</strong>
                    <small>
                      {count} {count === 1 ? "character" : "characters"}
                    </small>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
