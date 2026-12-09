import { memo, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { pickImage } from "../lib/api";
import { useStore } from "../lib/store";
import { cardOf, findNode, isRootFolder, parentOf, planMove, totalsByPath, type DropPosition } from "../lib/tree";
import type { NodeKind, TreeNode } from "../lib/types";
import { Avatar } from "./Avatar";
import { ContextMenu, type MenuItem } from "./ContextMenu";

interface Dnd {
  dragPath: string | null;
  drop: { path: string; position: DropPosition } | null;
  start: (path: string) => void;
  over: (event: DragEvent<HTMLElement>, node: TreeNode) => void;
  end: () => void;
  commit: () => void;
}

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
  const setRenaming = useStore((s) => s.setRenaming);
  const expanded = useStore((s) => Boolean(s.expanded[node.path]));
  const active = useStore((s) => s.view.kind !== "none" && s.view.path === node.path);
  const renaming = useStore((s) => s.renaming === node.path);
  const character = useStore((s) => {
    const card = node.kind === "character" ? node : cardOf(node);
    return card ? s.characters.find((c) => c.id === card.path) : undefined;
  });
  const locked = isRootFolder(node.path);
  const dropHere = dnd.drop?.path === node.path ? dnd.drop.position : null;
  const total = totals.get(node.path) ?? 0;

  return (
    <li role="treeitem" aria-expanded={node.kind === "folder" ? expanded : undefined}>
      <div
        className={`row kind-${node.kind}${locked ? " root" : ""}${active ? " active" : ""}${dropHere ? ` drop-${dropHere}` : ""}${dnd.dragPath === node.path ? " dragging" : ""}`}
        style={{ paddingLeft: 10 + depth * 16 }}
        draggable={!renaming && !locked}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", node.path);
          dnd.start(node.path);
        }}
        onDragEnd={dnd.end}
        onDragOver={(e) => dnd.over(e, node)}
        onDrop={(e) => {
          e.preventDefault();
          dnd.commit();
        }}
        onClick={() => open(node.path)}
        onDoubleClick={() => !locked && setRenaming(node.path)}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(e.clientX, e.clientY, node.path);
        }}
      >
        {node.kind === "folder" ? (
          <button
            className={`chevron${expanded ? " open" : ""}`}
            aria-label={expanded ? "Collapse" : "Expand"}
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              toggle(node.path);
            }}
          />
        ) : (
          <span className="chevron-space" />
        )}
        {character && <Avatar character={character} size={18} />}
        {renaming ? <RenameInput node={node} /> : <span className="row-title">{node.title}</span>}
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

export function Sidebar() {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const view = useStore((s) => s.view);
  const width = useStore((s) => s.sidebarWidth);
  const { createItem, createCharacter, addImage, setRenaming, remove, move, setSidebarWidth } = useStore.getState();

  const totals = useMemo(() => totalsByPath(tree, words), [tree, words]);
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null);
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [drop, setDrop] = useState<Dnd["drop"]>(null);

  // New items go into the selected folder, or next to the selected item.
  const targetFolder = (() => {
    if (view.kind === "none") return "Manuscript";
    const node = findNode(tree, view.path);
    return node?.kind === "folder" ? node.path : parentOf(view.path) || "Manuscript";
  })();

  const dnd: Dnd = {
    dragPath,
    drop,
    start: setDragPath,
    end: () => {
      setDragPath(null);
      setDrop(null);
    },
    over: (event, node) => {
      if (!dragPath || dragPath === node.path) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const ratio = (event.clientY - rect.top) / rect.height;
      const position: DropPosition =
        node.kind === "folder" ? (ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside") : ratio < 0.5 ? "before" : "after";
      if (!planMove(tree, dragPath, node.path, position)) {
        setDrop(null);
        return;
      }
      event.preventDefault();
      setDrop((current) => (current?.path === node.path && current.position === position ? current : { path: node.path, position }));
    },
    commit: () => {
      if (dragPath && drop) void move(dragPath, drop.path, drop.position);
      setDragPath(null);
      setDrop(null);
    },
  };

  const menuItems = (path: string): MenuItem[] => {
    const node = findNode(tree, path);
    if (!node) return [];
    const items: MenuItem[] = [];
    if (node.kind === "folder") {
      items.push(
        { label: "New document", onSelect: () => void createItem(path, "document") },
        { label: "New character", onSelect: () => void createCharacter(path) },
        { label: "New folder", onSelect: () => void createItem(path, "folder") },
        { label: "New character card", onSelect: () => void createItem(path, "character"), separatorBefore: true },
        {
          label: "Add image…",
          onSelect: () =>
            void pickImage().then((source) => {
              if (source) void addImage(path, source);
            }),
        },
      );
    }
    if (!isRootFolder(path)) {
      items.push(
        { label: "Rename", onSelect: () => setRenaming(path), separatorBefore: items.length > 0 },
        { label: "Delete", onSelect: () => void remove(path), danger: true },
      );
    }
    return items;
  };

  const startResize = (event: React.PointerEvent) => {
    event.preventDefault();
    const move = (e: PointerEvent) => setSidebarWidth(e.clientX);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("resizing");
    };
    document.body.classList.add("resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const targetTitle = findNode(tree, targetFolder)?.title ?? "";

  return (
    <aside
      className="sidebar"
      style={{ width }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || view.kind === "none") return;
        if (e.key === "F2" && !isRootFolder(view.path)) setRenaming(view.path);
        if (e.key === "Delete") void remove(view.path);
      }}
    >
      <div className="sidebar-actions" title={`New items go in “${targetTitle}”`}>
        <button onClick={() => void createItem(targetFolder, "document")}>New document</button>
        <button onClick={() => void createCharacter(targetFolder.startsWith("Characters") ? targetFolder : "Characters")}>Character</button>
        <button onClick={() => void createItem(targetFolder, "folder")}>Folder</button>
      </div>
      <ul className="tree root-tree" role="tree">
        {tree.map((node) => (
          <Row key={node.path} node={node} depth={0} totals={totals} dnd={dnd} onMenu={(x, y, path) => setMenu({ x, y, path })} />
        ))}
      </ul>
      <div className="resizer" onPointerDown={startResize} role="separator" aria-orientation="vertical" />
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.path)} onClose={() => setMenu(null)} />}
    </aside>
  );
}

export const KIND_LABEL: Record<NodeKind, string> = { folder: "Folder", document: "Document", character: "Character card", image: "Image" };
