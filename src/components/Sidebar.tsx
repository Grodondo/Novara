import { CalendarDays, ChartGantt, Network, PanelLeftClose } from "lucide-react";
import { NARROW_QUERY } from "../lib/useNarrow";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { pickImage } from "../lib/api";
import { useStore } from "../lib/store";
import { cardOf, displayTitle, findNode, inManuscript, isRootFolder, parentOf, planMove, totalsByPath, type DropPosition } from "../lib/tree";
import type { NodeKind, TreeNode } from "../lib/types";
import { Avatar } from "./Avatar";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { t } from "../i18n";

interface Drop {
  path: string;
  position: DropPosition;
}

interface Dnd {
  dragPath: string | null;
  drop: Drop | null;
  begin: (event: React.PointerEvent, node: TreeNode) => void;
}

const DRAG_THRESHOLD = 5;
const AUTO_EXPAND_MS = 700;

export function formatCount(n: number): string {
  return n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function RenameInput({ node }: { node: TreeNode }) {
  const rename = useStore((s) => s.rename);
  const setRenaming = useStore((s) => s.setRenaming);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => ref.current?.select(), []);

  return (
    <input
      ref={ref}
      className="row-rename"
      autoFocus
      defaultValue={node.title}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => void rename(node.path, e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setRenaming(null);
      }}
    />
  );
}

const Row = memo(function Row({
  node,
  depth,
  totals,
  dnd,
  onMenu,
}: {
  node: TreeNode;
  depth: number;
  totals: Map<string, number>;
  dnd: Dnd;
  onMenu: (x: number, y: number, path: string) => void;
}) {
  const open = useStore((s) => s.open);
  const toggle = useStore((s) => s.toggle);
  const expanded = useStore((s) => Boolean(s.expanded[node.path]));
  // A character (or map) folder opens its card (or map), so the folder counts as the open item too.
  const active = useStore((s) => s.view.kind !== "none" && (s.view.path === node.path || (node.kind === "folder" && (s.view.kind === "character" || s.view.kind === "map") && parentOf(s.view.path) === node.path)));
  const renaming = useStore((s) => s.renaming === node.path);
  // A character folder, or a loose card, shows the character's portrait; a card inside its own folder doesn't repeat it.
  const character = useStore((s) => {
    const card = node.kind === "character" ? node : cardOf(node);
    if (!card) return undefined;
    if (node.kind === "character" && cardOf(findNode(s.tree, parentOf(node.path)) ?? node)) return undefined;
    return s.characters.find((c) => c.id === card.path);
  });
  const locked = isRootFolder(node.path);
  const dropHere = dnd.drop?.path === node.path ? dnd.drop.position : null;
  const total = totals.get(node.path) ?? 0;

  return (
    <li role="treeitem" aria-expanded={node.kind === "folder" ? expanded : undefined}>
      <div
        className={`row kind-${node.kind}${locked ? " root" : ""}${active ? " active" : ""}${dropHere ? ` drop-${dropHere}` : ""}${dnd.dragPath === node.path ? " dragging" : ""}`}
        style={{ paddingLeft: 10 + depth * 16 }}
        data-path={node.path}
        onPointerDown={(e) => !renaming && !locked && e.button === 0 && e.pointerType !== "touch" && dnd.begin(e, node)}
        onClick={() => {
          open(node.path);
          // On a small screen the sidebar is a drawer: choosing something closes it, even if it was already open.
          if (window.matchMedia(NARROW_QUERY).matches) useStore.setState({ sidebarOpen: false });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(e.clientX, e.clientY, node.path);
        }}
      >
        {node.kind === "folder" ? (
          <button
            className={`chevron${expanded ? " open" : ""}`}
            aria-label={expanded ? t("Collapse") : t("Expand")}
            tabIndex={-1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              toggle(node.path);
            }}
          />
        ) : (
          <span className="chevron-space" />
        )}
        {character && <Avatar character={character} size={16} />}
        {renaming ? <RenameInput node={node} /> : <span className="row-title">{displayTitle(node.path, node.title)}</span>}
        {!renaming && total > 0 && <span className="row-count">{formatCount(total)}</span>}
      </div>
      {node.kind === "folder" && expanded && node.children && node.children.length > 0 && (
        <ul role="group" className="tree">
          {node.children.map((child) => (
            <Row key={child.path} node={child} depth={depth + 1} totals={totals} dnd={dnd} onMenu={onMenu} />
          ))}
        </ul>
      )}
    </li>
  );
});

function positionFor(node: TreeNode, ratio: number): DropPosition {
  if (isRootFolder(node.path)) return "inside";
  if (node.kind === "folder") return ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside";
  return ratio < 0.5 ? "before" : "after";
}

export function Sidebar() {
  const tree = useStore((s) => s.tree);
  const bookTitle = useStore((s) => s.meta?.title);
  const words = useStore((s) => s.words);
  const view = useStore((s) => s.view);
  const width = useStore((s) => s.sidebarWidth);
  const { createItem, createCharacter, createCanvas, addImage, setRenaming, remove, move, setSidebarWidth, toggle, toggleSidebar, openOverview, openCalendar, openTimeline, openRoot, openDialog } = useStore.getState();

  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null);
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const treeRef = useRef(tree);
  treeRef.current = tree;
  const justDragged = useRef(false);

  /**
   * Dragging is done with pointer events rather than HTML5 drag-and-drop, which is unreliable inside
   * the desktop webview. A folder or character moves together with everything inside it.
   */
  const beginDrag = (event: React.PointerEvent, node: TreeNode) => {
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    let current: Drop | null = null;
    let expandTimer: ReturnType<typeof setTimeout> | undefined;
    let expandTarget = "";

    const update = (e: PointerEvent) => {
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".row[data-path]");
      const target = row ? findNode(treeRef.current, row.dataset.path!) : undefined;
      let next: Drop | null = null;
      if (row && target && target.path !== node.path) {
        const rect = row.getBoundingClientRect();
        const position = positionFor(target, (e.clientY - rect.top) / rect.height);
        if (planMove(treeRef.current, node.path, target.path, position)) next = { path: target.path, position };
      }
      if (next?.path !== current?.path || next?.position !== current?.position) {
        current = next;
        setDrop(next);
      }
      // Hovering over a closed folder for a moment opens it, so items can be dropped deep inside.
      const hoverFolder = next?.position === "inside" ? next.path : "";
      if (hoverFolder !== expandTarget) {
        clearTimeout(expandTimer);
        expandTarget = hoverFolder;
        if (hoverFolder && !useStore.getState().expanded[hoverFolder]) expandTimer = setTimeout(() => toggle(hoverFolder), AUTO_EXPAND_MS);
      }
      const list = listRef.current;
      if (list) {
        const box = list.getBoundingClientRect();
        if (e.clientY < box.top + 28) list.scrollTop -= 14;
        else if (e.clientY > box.bottom - 28) list.scrollTop += 14;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD) return;
        dragging = true;
        setDragPath(node.path);
        document.body.classList.add("dragging-item");
      }
      setGhost({ x: e.clientX, y: e.clientY, label: node.title });
      update(e);
    };

    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("keydown", onKey);
      clearTimeout(expandTimer);
      document.body.classList.remove("dragging-item");
      setDragPath(null);
      setDrop(null);
      setGhost(null);
    };
    const onUp = () => {
      const target = current;
      if (dragging) {
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 0);
        if (target) void move(node.path, target.path, target.position);
      }
      finish();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        current = null;
        finish();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("keydown", onKey);
  };

  const dnd: Dnd = { dragPath, drop, begin: beginDrag };

  const menuItems = (path: string): MenuItem[] => {
    const node = findNode(tree, path);
    if (!node) return [];
    const items: MenuItem[] = [];
    if (node.kind === "folder" && inManuscript(path)) {
      items.push({ label: t("New document"), onSelect: () => void createItem(path, "document") }, { label: t("New folder"), onSelect: () => void createItem(path, "folder") });
    } else if (node.kind === "folder") {
      items.push(
        { label: t("New document"), onSelect: () => void createItem(path, "document") },
        { label: t("New character"), onSelect: () => void createCharacter(path) },
        { label: t("New folder"), onSelect: () => void createItem(path, "folder") },
        { label: t("New canvas"), onSelect: () => void createCanvas(path) },
        {
          label: t("New map…"),
          onSelect: () => openDialog({ kind: "newmap", folder: path }),
        },
        { label: t("New character card"), onSelect: () => void createItem(path, "character"), separatorBefore: true },
        {
          label: t("Add image…"),
          onSelect: () =>
            void pickImage().then((source) => {
              if (source) void addImage(path, source);
            }),
        },
      );
    }
    if (!isRootFolder(path)) {
      const parent = parentOf(path);
      items.push({ label: t("Rename"), onSelect: () => setRenaming(path), separatorBefore: items.length > 0 });
      // Lifts the item (with everything inside it) out of its folder, to sit right after that folder.
      if (!isRootFolder(parent)) items.push({ label: t("Move out of folder"), onSelect: () => void move(path, parent, "after") });
      items.push({ label: t("Delete"), onSelect: () => void remove(path), danger: true });
    }
    items.push({ label: t("Copy name"), onSelect: () => void navigator.clipboard?.writeText(node.title), separatorBefore: true });
    return items;
  };

  const startResize = (event: React.PointerEvent) => {
    event.preventDefault();
    const onMove = (e: PointerEvent) => setSidebarWidth(e.clientX);
    const up = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("resizing");
    };
    document.body.classList.add("resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
  };

  return (
    <aside
      className="sidebar"
      style={{ width }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || view.kind === "none" || view.kind === "overview" || view.kind === "calendar" || view.kind === "timeline" || view.path === "") return;
        if (e.key === "F2" && !isRootFolder(view.path)) setRenaming(view.path);
        if (e.key === "Delete") void remove(view.path);
      }}
      onClickCapture={(e) => {
        // The click that ends a drag must not also open the item.
        if (justDragged.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <div className="sidebar-header">
        <button className="sidebar-title" onClick={openRoot} title={t("The whole book: all its sections")}>
          {bookTitle || t("Book")}
        </button>
        <span className="sidebar-header-tools">
          <button className="icon-btn small" onClick={openOverview} title={t("Book overview: everything on one canvas (Ctrl+Shift+O)")} aria-label={t("Book overview")}>
            <Network size={16} strokeWidth={1.9} />
          </button>
          <button className="icon-btn small" onClick={openCalendar} title={t("The world’s calendar (Ctrl+Shift+K)")} aria-label={t("Calendar")}>
            <CalendarDays size={16} strokeWidth={1.9} />
          </button>
          <button className="icon-btn small" onClick={openTimeline} title={t("The world’s timeline (Ctrl+Shift+Y)")} aria-label={t("Timeline")}>
            <ChartGantt size={16} strokeWidth={1.9} />
          </button>
          <button className="icon-btn small" onClick={toggleSidebar} title={t("Hide the sidebar (Ctrl+Shift+\\)")} aria-label={t("Hide sidebar")}>
            <PanelLeftClose size={17} strokeWidth={1.9} />
          </button>
        </span>
      </div>
      <ul className="tree root-tree" role="tree" ref={listRef}>
        {tree.map((node) => (
          <Row key={node.path} node={node} depth={0} totals={totals} dnd={dnd} onMenu={(x, y, path) => setMenu({ x, y, path })} />
        ))}
      </ul>
      <div className="resizer" onPointerDown={startResize} role="separator" aria-orientation="vertical" />
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.path)} onClose={() => setMenu(null)} />}
      {ghost && (
        <div className="drag-ghost" style={{ left: ghost.x + 12, top: ghost.y + 8 }}>
          {ghost.label}
        </div>
      )}
    </aside>
  );
}

export const KIND_LABEL: Record<NodeKind, string> = { folder: t("Folder"), document: t("Document"), character: t("Character card"), image: t("Image"), canvas: t("Canvas"), map: t("Map") };
