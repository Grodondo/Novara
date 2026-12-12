import { FileText, Folder, LayoutDashboard, Library, Map as MapIcon, PenLine, StickyNote, Users } from "lucide-react";
import { useMemo, type MouseEvent, type ReactNode } from "react";
import { parseMap } from "../lib/boards";
import { SECTION_COLOR } from "../lib/links";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { cardOf, isRootFolder, joinPath, mapOf, parentOf, totalsByPath } from "../lib/tree";
import type { Character, TreeNode } from "../lib/types";
import { Avatar } from "./Avatar";
import { useItemMenu } from "./ItemMenu";
import { useImageUrl } from "./useImageUrl";
import { t, nWords } from "../i18n";

const preview = (html: string, length: number) => {
  const text = htmlToText(html).replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
};

const SECTION_ICON: Record<string, ReactNode> = {
  Manuscript: <PenLine size={54} strokeWidth={1.2} />,
  Characters: <Users size={54} strokeWidth={1.2} />,
  Places: <MapIcon size={54} strokeWidth={1.2} />,
  Notes: <StickyNote size={54} strokeWidth={1.2} />,
  Research: <Library size={54} strokeWidth={1.2} />,
};
const SECTION_KEY: Record<string, keyof typeof SECTION_COLOR> = { Manuscript: "manuscript", Characters: "characters", Places: "places", Notes: "notes", Research: "research" };

/** A character as a small card: their portrait fills it, with their colour round the edge and their role along the bottom. Without a portrait, their icon on their colour. */
function CharacterThumb({ character }: { character: Character }) {
  const url = useImageUrl(character.image ? joinPath(parentOf(character.id), character.image) : undefined);
  if (!url) {
    return (
      <span className="ms-thumb is-character" style={{ background: character.color }}>
        <Avatar character={character} size={64} />
      </span>
    );
  }
  return (
    <span className="ms-thumb is-portrait" style={{ borderColor: character.color }}>
      <img src={url} alt="" draggable={false} />
      <span className="ms-portrait-foot" style={{ background: character.color }}>
        {character.role || character.name}
      </span>
    </span>
  );
}

function ImageThumb({ rel }: { rel: string | undefined }) {
  const url = useImageUrl(rel);
  return <span className="ms-picture">{url ? <img src={url} alt="" draggable={false} /> : <FileText size={34} strokeWidth={1.2} />}</span>;
}

/** One item as a tile: a picture of what it is above its name. One click opens it. */
export function Tile({ title, meta, thumb, onOpen, onMenu }: { title: string; meta: string; thumb: ReactNode; onOpen: () => void; onMenu: (e: MouseEvent) => void }) {
  return (
    <li>
      <button className="ms-tile" title={title} onClick={onOpen} onContextMenu={onMenu}>
        {thumb}
        <span className="ms-name">{title}</span>
        <span className="ms-meta">{meta}</span>
      </button>
    </li>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The items of a folder as large tiles: folders, written pages, pictures, canvases, and (in their own style) characters and maps. */
export function FolderTiles({ nodes }: { nodes: TreeNode[] }) {
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const words = useStore((s) => s.words);
  const boards = useStore((s) => s.boards);
  const characters = useStore((s) => s.characters);
  const open = useStore((s) => s.open);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  const menu = useItemMenu();

  return (
    <>
    <ul className="ms-tiles">
      {nodes.map((node) => {
        const card = node.kind === "character" ? node : cardOf(node);
        const character = card ? characters.find((c) => c.id === card.path) : undefined;
        const map = node.kind === "map" ? node : mapOf(node);
        const count = (node.children ?? []).length;
        const wordCount = totals.get(node.path) ?? 0;
        const wordsLabel = nWords(wordCount);
        let thumb: ReactNode;
        let meta = wordsLabel;
        let title = node.title;

        if (isRootFolder(node.path)) {
          const key = SECTION_KEY[node.name];
          thumb = (
            <span className="ms-thumb is-section" style={{ color: key ? SECTION_COLOR[key] : undefined }}>
              {SECTION_ICON[node.name] ?? <Folder size={54} strokeWidth={1.2} />}
            </span>
          );
          meta = `${plural(count, "item")} · ${wordsLabel}`;
        } else if (character) {
          thumb = <CharacterThumb character={character} />;
          title = character.name;
          meta = character.role || t("Character");
        } else if (map) {
          const image = parseMap(boards[map.path]).image;
          thumb = <ImageThumb rel={image ? joinPath(parentOf(map.path), image) : undefined} />;
          meta = "Map";
        } else if (node.kind === "folder") {
          thumb = (
            <span className="ms-thumb is-folder">
              <Folder size={64} strokeWidth={0.8} />
              <span className="ms-badge">{count}</span>
            </span>
          );
          meta = `${plural(count, "item")} · ${wordsLabel}`;
        } else if (node.kind === "document") {
          thumb = (
            <span className="ms-thumb is-page">
              <span className="ms-sheet">{preview(docs[node.path] ?? "", 230) || <em>{t("Empty page")}</em>}</span>
            </span>
          );
        } else if (node.kind === "image") {
          thumb = <ImageThumb rel={node.path} />;
          meta = t("Image");
        } else if (node.kind === "canvas") {
          thumb = (
            <span className="ms-thumb is-page">
              <span className="ms-sheet icon">
                <LayoutDashboard size={40} strokeWidth={1.2} />
              </span>
            </span>
          );
          meta = t("Canvas");
        } else {
          thumb = <ImageThumb rel={undefined} />;
          meta = "";
        }

        return (
          <Tile
            key={node.path}
            title={title}
            meta={meta}
            thumb={thumb}
            onOpen={() => open(node.path)}
            onMenu={(e) => menu.show(e, node)}
          />
        );
      })}
    </ul>
    {menu.element}
    </>
  );
}
