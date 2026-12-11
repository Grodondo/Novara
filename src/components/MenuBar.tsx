import { useEffect, useRef, useState } from "react";
import { getActiveEditor } from "../editor/editorRef";
import { changeIndent, clearFormatting, setLineHeight, setParagraphStyle } from "../editor/commands";
import { insertPickedPicture } from "../editor/pictures";
import { pickImage } from "../lib/api";
import { DEFAULT_VIEW } from "../lib/paper";
import { useStore } from "../lib/store";
import { ACCENTS, THEMES } from "../lib/themes";
import { findNode, inManuscript, parentOf } from "../lib/tree";
import { useExtensions } from "../extensions/runtime";
import { useTour } from "./Tour";
import { openSampleBook } from "../lib/sampleBook";
import { startComment } from "../editor/comments";

export interface MenuEntry {
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect?: () => void;
  children?: MenuEntry[];
}

const ZOOMS = [50, 75, 90, 100, 110, 125, 150, 200];

/** Folder that "New …" commands should use: the selected folder, or the one holding the selected item. */
function targetFolder(): string {
  const { view, tree } = useStore.getState();
  if (view.kind === "none") return "Manuscript";
  const node = findNode(tree, view.path);
  return node?.kind === "folder" ? node.path : parentOf(view.path) || "Manuscript";
}

/** Commands of the extensions the user turned on, then the manager. */
function extensionItems(openDialog: (d: { kind: "extensions" }) => void): MenuEntry[] {
  const ext = useExtensions.getState();
  const groups = ext.loaded.filter((l) => ext.isEnabled(l.manifest.id) && l.manifest.commands.length > 0);
  const items: MenuEntry[] = groups.map((l) => ({
    label: l.manifest.name,
    children: l.manifest.commands.map((c) => ({ label: c.title, onSelect: () => void ext.runCommand(l.manifest.id, c.id) })),
  }));
  items.push({ label: "Manage extensions…", separatorBefore: items.length > 0, onSelect: () => openDialog({ kind: "extensions" }) });
  return items;
}

function buildMenus(): { label: string; items: MenuEntry[] }[] {
  const s = useStore.getState();
  const onNotePage = s.view.kind === "document" && ["Notes", "Places", "Research"].includes(s.view.path.split("/")[0]);
  const editor = getActiveEditor();
  const has = Boolean(editor) && s.view.kind === "document";
  const chain = () => editor!.chain().focus();
  const run = (fn: () => void) => () => has && fn();

  const addImage = async () => {
    const source = await pickImage();
    if (source) await useStore.getState().addImage(targetFolder(), source);
  };

  return [
    {
      label: "File",
      items: [
        { label: "New document", onSelect: () => void s.createItem(targetFolder(), "document") },
        { label: "New chapter folder", onSelect: () => void s.createItem(targetFolder(), "folder") },
        { label: "New character", onSelect: () => void s.createCharacter("Characters") },
        {
          label: "New note",
          onSelect: async () => {
            const created = await s.createNote("Untitled note");
            if (created) s.open(created);
          },
        },
        { label: "Today’s note", onSelect: () => void s.openDailyNote() },
        { label: "New canvas", onSelect: () => void s.createCanvas(targetFolder() === "Manuscript" ? "Notes" : targetFolder()) },
        {
          label: "New map…",
          onSelect: () => s.openDialog({ kind: "newmap", folder: "Places" }),
        },
        { label: "Add image to this folder…", disabled: inManuscript(targetFolder()), onSelect: () => void addImage() },
        { label: "Import a Word, EPUB or Markdown file…", separatorBefore: true, onSelect: () => s.openDialog({ kind: "import" }) },
        { label: "Version history…", onSelect: () => s.openDialog({ kind: "history" }) },
        { label: "Export…", onSelect: () => s.openDialog({ kind: "export" }) },
        { label: "Book settings…", onSelect: () => s.openDialog({ kind: "settings", tab: "details" }) },
        { label: "Close book", separatorBefore: true, onSelect: () => void s.closeBook() },
      ],
    },
    {
      label: "Edit",
      items: [
        { label: "Undo", shortcut: "Ctrl+Z", disabled: !has, onSelect: run(() => chain().undo().run()) },
        { label: "Redo", shortcut: "Ctrl+Y", disabled: !has, onSelect: run(() => chain().redo().run()) },
        { label: "Find and replace…", shortcut: "Ctrl+Shift+F", separatorBefore: true, onSelect: () => s.openDialog({ kind: "find" }) },
        { label: "Select all", shortcut: "Ctrl+A", separatorBefore: true, disabled: !has, onSelect: run(() => chain().selectAll().run()) },
        { label: "Clear formatting", shortcut: "Ctrl+\\", disabled: !has, onSelect: run(() => clearFormatting(editor!)) },
      ],
    },
    {
      label: "View",
      items: [
        { label: "Focus mode", shortcut: "Esc to leave", onSelect: () => s.setFocus(true) },
        { label: "Comments in the text", checked: s.showComments, onSelect: () => s.toggleComments() },
        {
          label: "Formatting toolbar",
          checked: onNotePage ? s.formattingBar.note : s.formattingBar.doc,
          onSelect: () => s.toggleFormattingBar(onNotePage ? "note" : "doc"),
        },
        {
          label: "Theme",
          children: [
            { label: "Match system", checked: s.theme === "auto", onSelect: () => s.setTheme("auto") },
            ...THEMES.map((t, i) => ({ label: t.label, checked: s.theme === t.id, separatorBefore: i === 0, onSelect: () => s.setTheme(t.id) })),
          ],
        },
        {
          label: "Accent colour",
          children: ACCENTS.map((a) => ({ label: a.label, checked: s.accent === a.id, onSelect: () => s.setAccent(a.id) })),
        },
        { label: "Zoom", children: ZOOMS.map((z) => ({ label: `${z}%`, checked: s.zoom === z, onSelect: () => s.setZoom(z) })) },
        {
          label: "Show page layout",
          separatorBefore: true,
          checked: s.meta?.view?.pages ?? DEFAULT_VIEW.pages,
          onSelect: () => s.updateMeta({ view: { ...s.meta?.view, pages: !(s.meta?.view?.pages ?? DEFAULT_VIEW.pages) } }),
        },
        { label: "Show sidebar", checked: s.sidebarOpen, shortcut: "Ctrl+Shift+\\", onSelect: s.toggleSidebar },
        { label: "Show connections panel", checked: s.linksPanel, onSelect: s.toggleLinksPanel },
        { label: "Book overview", shortcut: "Ctrl+Shift+O", separatorBefore: true, checked: s.view.kind === "overview", onSelect: s.openOverview },
        { label: "Go to…", shortcut: "Ctrl+O", onSelect: () => s.openDialog({ kind: "switcher" }) },
      ],
    },
    {
      label: "Insert",
      items: [
        { label: "Picture in the text…", disabled: !has, onSelect: () => editor && void insertPickedPicture(editor) },
        { label: "Comment on the selection…", shortcut: "Ctrl+Alt+M", disabled: !has, onSelect: () => editor && startComment(editor) },
        { label: "Link to a page or character", shortcut: "[[", disabled: !has, onSelect: run(() => chain().insertContent("[[").run()) },
        { label: "Scene break", disabled: !has, onSelect: run(() => chain().setHorizontalRule().run()) },
        { label: "Image file into the sidebar folder…", disabled: inManuscript(targetFolder()), onSelect: () => void addImage() },
      ],
    },
    {
      label: "Format",
      items: [
        {
          label: "Text",
          disabled: !has,
          children: [
            { label: "Bold", shortcut: "Ctrl+B", onSelect: run(() => chain().toggleBold().run()) },
            { label: "Italic", shortcut: "Ctrl+I", onSelect: run(() => chain().toggleItalic().run()) },
            { label: "Underline", shortcut: "Ctrl+U", onSelect: run(() => chain().toggleUnderline().run()) },
            { label: "Strikethrough", onSelect: run(() => chain().toggleStrike().run()) },
          ],
        },
        {
          label: "Paragraph style",
          disabled: !has,
          children: [
            { label: "Normal text", onSelect: run(() => setParagraphStyle(editor!, "p")) },
            { label: "Heading 1", onSelect: run(() => setParagraphStyle(editor!, "h1")) },
            { label: "Heading 2", onSelect: run(() => setParagraphStyle(editor!, "h2")) },
            { label: "Heading 3", onSelect: run(() => setParagraphStyle(editor!, "h3")) },
            { label: "Quote", onSelect: run(() => setParagraphStyle(editor!, "quote")) },
          ],
        },
        {
          label: "Align",
          disabled: !has,
          children: (["left", "center", "right", "justify"] as const).map((a) => ({
            label: a === "justify" ? "Justified" : a[0].toUpperCase() + a.slice(1),
            onSelect: run(() => chain().setTextAlign(a).run()),
          })),
        },
        {
          label: "Line spacing",
          disabled: !has,
          children: [1, 1.15, 1.5, 2].map((n) => ({ label: n === 1 ? "Single" : n === 2 ? "Double" : String(n), onSelect: run(() => setLineHeight(editor!, n)) })),
        },
        {
          label: "Lists and indent",
          disabled: !has,
          children: [
            { label: "Bulleted list", onSelect: run(() => chain().toggleBulletList().run()) },
            { label: "Numbered list", onSelect: run(() => chain().toggleOrderedList().run()) },
            { label: "Increase indent", separatorBefore: true, onSelect: run(() => changeIndent(editor!, 1)) },
            { label: "Decrease indent", onSelect: run(() => changeIndent(editor!, -1)) },
          ],
        },
      ],
    },
    {
      label: "Tools",
      items: [
        { label: "Word count…", onSelect: () => s.openDialog({ kind: "wordcount" }) },
        { label: "Writing goals…", onSelect: () => s.openDialog({ kind: "goals" }) },
        { label: "Spelling and autocorrect…", onSelect: () => s.openDialog({ kind: "settings", tab: "writing" }) },
        { label: "Text style of this book…", onSelect: () => s.openDialog({ kind: "settings", tab: "style" }) },
      ],
    },
    {
      label: "Extensions",
      items: extensionItems(s.openDialog),
    },
    {
      label: "Help",
      items: [
        { label: "Take the tour", onSelect: () => useTour.getState().start() },
        { label: "Open the sample book", onSelect: () => void openSampleBook().catch((e) => s.notify(String(e?.message ?? e))) },
        { label: "Keyboard shortcuts", separatorBefore: true, onSelect: () => s.openDialog({ kind: "shortcuts" }) },
        { label: "About", onSelect: () => s.openDialog({ kind: "about" }) },
      ],
    },
  ];
}

function MenuList({ items, onClose, depth = 0 }: { items: MenuEntry[]; onClose: () => void; depth?: number }) {
  const [openChild, setOpenChild] = useState<string | null>(null);
  return (
    <div className={`dropdown${depth ? " sub" : ""}`} role="menu">
      {items.map((item) => (
        <div key={item.label}>
          {item.separatorBefore && <div className="context-separator" />}
          <div className="dropdown-row" onMouseEnter={() => setOpenChild(item.children ? item.label : null)}>
            <button
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (item.children) return setOpenChild(item.label);
                onClose();
                item.onSelect?.();
              }}
            >
              <span className="dropdown-check">{item.checked ? "✓" : ""}</span>
              <span className="dropdown-label">{item.label}</span>
              {item.shortcut && <span className="dropdown-shortcut">{item.shortcut}</span>}
              {item.children && <span className="dropdown-arrow">›</span>}
            </button>
            {item.children && openChild === item.label && !item.disabled && <MenuList items={item.children} onClose={onClose} depth={depth + 1} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** File / Edit / View / Insert / Format / Tools, like a document editor's menu bar. */
export function MenuBar() {
  // Re-render when anything the menus show changes.
  useStore((s) => s.theme);
  useStore((s) => s.accent);
  useStore((s) => s.zoom);
  useStore((s) => s.sidebarOpen);
  useStore((s) => s.linksPanel);
  useStore((s) => s.formattingBar);
  useStore((s) => s.showComments);
  useStore((s) => s.view);
  useStore((s) => s.tree);
  useStore((s) => s.meta);
  useExtensions((s) => s.loaded);
  useExtensions((s) => s.grants);
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", () => setOpen(null));
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menus = buildMenus();
  return (
    <nav className="menubar" ref={ref} aria-label="Menu">
      {menus.map((menu) => (
        <div key={menu.label} className="menubar-item">
          <button
            className={open === menu.label ? "on" : ""}
            onClick={() => setOpen(open === menu.label ? null : menu.label)}
            onMouseEnter={() => open && setOpen(menu.label)}
          >
            {menu.label}
          </button>
          {open === menu.label && <MenuList items={menu.items} onClose={() => setOpen(null)} />}
        </div>
      ))}
    </nav>
  );
}
