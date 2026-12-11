import { FileText, Folder, LayoutDashboard, Library, Map as MapIcon, PenLine, StickyNote, Users } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { parseMap } from "../lib/boards";
import { SECTION_COLOR } from "../lib/links";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { cardOf, isRootFolder, joinPath, mapOf, parentOf, totalsByPath } from "../lib/tree";
import type { TreeNode } from "../lib/types";
import { Avatar } from "./Avatar";
import { useImageUrl } from "./useImageUrl";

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

function ImageThumb({ rel }: { rel: string | undefined }) {
  const url = useImageUrl(rel);
  return <span className="ms-picture">{url ? <img src={url} alt="" draggable={false} /> : <FileText size={34} strokeWidth={1.2} />}</span>;
}

/** One item as a tile: a picture of what it is above its name. Click selects, a second click on the name renames, a double-click opens. */
export function Tile({
  title,
  meta,
  thumb,
  selected,
  renamePath,
  onSelect,
  onOpen,
}: {
  title: string;
  meta: string;
  thumb: ReactNode;
  selected: boolean;
  /** Set for items that can be renamed here. */
  renamePath?: string;
  onSelect: () => void;
  onOpen: () => void;
}) {
  // Renaming here is local to the tile, so the sidebar's own rename box doesn't open and fight for focus.
  const [renaming, setRenaming] = useState(false);
  const { rename } = useStore.getState();
  const selectedAt = useRef(0);

  const startRename = () => renamePath && setRenaming(true);
  // Remember when it was selected: only a later click on the name renames, so the first click never does.
  const select = () => {
    selectedAt.current = Date.now();
    onSelect();
  };
  const onKey = (e: KeyboardEvent) => {
    if (renaming) return;
    if (e.key === "Enter") onOpen();
    else if (e.key === "F2") startRename();
    else if (e.key === " ") {
      e.preventDefault();
      select();
    }
  };

  return (
    <li>
      <div
        className={`ms-tile${selected ? " is-selected" : ""}`}
        tabIndex={0}
        role="button"
        aria-pressed={selected}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          if (selected && renamePath && (e.target as HTMLElement).closest(".ms-name") && Date.now() - selectedAt.current > 500) startRename();
          else if (!selected) select();
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!renaming) onOpen();
        }}
        onKeyDown={onKey}
        onFocus={() => !selected && select()}
      >
        {thumb}
        {renaming && renamePath ? (
          <input
            className="ms-rename"
            autoFocus
            defaultValue={title}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onBlur={(e) => {
              setRenaming(false);
              if (e.target.value.trim() && e.target.value !== title) void rename(renamePath, e.target.value);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.value = title;
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <span className="ms-name">{title}</span>
        )}
        <span className="ms-meta">{meta}</span>
      </div>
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
  const [selected, setSelected] = useState<string | null>(null);
  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);

  return (
    <ul className="ms-tiles" onClick={() => setSelected(null)}>
      {nodes.map((node) => {
        const card = node.kind === "character" ? node : cardOf(node);
        const character = card ? characters.find((c) => c.id === card.path) : undefined;
        const map = node.kind === "map" ? node : mapOf(node);
        const count = (node.children ?? []).length;
        const wordCount = totals.get(node.path) ?? 0;
        const wordsLabel = `${wordCount.toLocaleString()} words`;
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
          thumb = (
            <span className="ms-thumb is-character" style={{ background: character.color }}>
              <Avatar character={character} size={64} />
            </span>
          );
          title = character.name;
          meta = character.role || "Character";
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
              <span className="ms-sheet">{preview(docs[node.path] ?? "", 230) || <em>Empty page</em>}</span>
            </span>
          );
        } else if (node.kind === "image") {
          thumb = <ImageThumb rel={node.path} />;
          meta = "Image";
        } else if (node.kind === "canvas") {
          thumb = (
            <span className="ms-thumb is-page">
              <span className="ms-sheet icon">
                <LayoutDashboard size={40} strokeWidth={1.2} />
              </span>
            </span>
          );
          meta = "Canvas";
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
            selected={selected === node.path}
            renamePath={isRootFolder(node.path) || character || map ? undefined : node.path}
            onSelect={() => setSelected(node.path)}
            onOpen={() => open(node.path)}
          />
        );
      })}
    </ul>
  );
}
