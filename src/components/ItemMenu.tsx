import { useState, type MouseEvent } from "react";
import { useStore } from "../lib/store";
import { cardOf, findNode, isRootFolder, parentOf } from "../lib/tree";
import type { TreeNode } from "../lib/types";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { t } from "../i18n";

/** The folder that stands for an item: a map or a character card lives in a folder named after it, and that folder is what is renamed or deleted. */
export function targetOf(tree: TreeNode[], node: TreeNode): TreeNode {
  if (node.kind === "map" || node.kind === "character") {
    const parent = findNode(tree, parentOf(node.path));
    if (parent && !isRootFolder(parent.path) && parent.kind === "folder") return parent;
  }
  return node;
}

/** What a right-click on an item offers, like a file manager: open, rename, copy its name, delete. */
export function itemMenuItems(node: TreeNode): MenuItem[] {
  const { tree, open, openDialog, remove } = useStore.getState();
  const target = targetOf(tree, node);
  const card = cardOf(target) ?? (target.kind === "character" ? target : undefined);
  const character = card ? useStore.getState().characters.find((c) => c.id === card.path) : undefined;
  const name = character?.name ?? target.title;
  const items: MenuItem[] = [{ label: t("Open"), onSelect: () => open(node.path) }];
  if (!isRootFolder(target.path)) items.push({ label: t("Rename…"), onSelect: () => openDialog({ kind: "rename", path: target.path }) });
  items.push({ label: t("Copy name"), onSelect: () => void navigator.clipboard?.writeText(name) });
  if (!isRootFolder(target.path)) items.push({ label: t("Delete"), danger: true, separatorBefore: true, onSelect: () => void remove(target.path) });
  return items;
}

/** Right-click on the empty part of a folder page: what can be created there, like a file manager's "New" menu. */
export function useBackgroundMenu(items: () => MenuItem[]) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  return {
    onContextMenu: (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, button, a, [contenteditable]")) return;
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, items: items() });
    },
    element: menu ? <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null,
  };
}

/** Right-click menus for items shown as tiles or rows: call `show` from onContextMenu and render `element` once. */
export function useItemMenu() {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  return {
    show: (e: MouseEvent, node: TreeNode | undefined) => {
      if (!node) return;
      e.preventDefault();
      e.stopPropagation();
      setMenu({ x: e.clientX, y: e.clientY, items: itemMenuItems(node) });
    },
    element: menu ? <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null,
  };
}
