import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, BookOpen, ChevronRight, PanelLeftOpen } from "lucide-react";
import { useStore } from "../lib/store";
import { displayTitle, findNode } from "../lib/tree";
import { CALENDAR_PATH, TIMELINE_PATH, type TreeNode } from "../lib/types";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { t } from "../i18n";

const SEP = /Win/i.test(navigator.platform || navigator.userAgent) ? "\\" : "/";
const isFolder = (n: TreeNode) => n.kind === "folder";

/** Where the open item lives in the book, as an address bar like a file manager's: back, up, then the path as clickable steps. */
export function Crumbs({ reopen = true }: { reopen?: boolean }) {
  const tree = useStore((s) => s.tree);
  const view = useStore((s) => s.view);
  const title = useStore((s) => s.meta?.title ?? t("Book"));
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const canGoBack = useStore((s) => s.history.length > 0);
  const open = useStore((s) => s.open);
  const openRoot = useStore((s) => s.openRoot);
  const goBack = useStore((s) => s.goBack);
  const root = useStore((s) => s.root);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  if (view.kind === "none") return null;

  // The calendar and timeline are not files: their step is just a name.
  const virtual = view.path === CALENDAR_PATH ? t("Calendar") : view.path === TIMELINE_PATH ? t("Timeline") : null;
  const location = () => (root ?? "").replace(/[\\/]+$/, "") + (view.path && !virtual ? SEP + view.path.split("/").join(SEP) : "");
  const edit = () => {
    setText(location());
    setEditing(true);
  };
  const go = (value: string) => {
    setEditing(false);
    const base = (root ?? "").replace(/[\\/]+$/, "").replace(/\\/g, "/");
    const typed = value.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    const rel = typed === base ? "" : typed.startsWith(base + "/") ? typed.slice(base.length + 1) : typed;
    if (rel === "") openRoot();
    else if (findNode(tree, rel)) open(rel);
  };
  // The little arrow after a step lists the folders inside it, like a file manager.
  const showChildren = (e: React.MouseEvent, path: string) => {
    const kids = (path === "" ? tree : (findNode(tree, path)?.children ?? [])).filter(isFolder);
    if (!kids.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ x: r.left, y: r.bottom + 2, items: kids.map((k) => ({ label: displayTitle(k.path, k.title), onSelect: () => open(k.path) })) });
  };

  const atRoot = view.path === "";
  const parts = atRoot ? [] : view.path.split("/");
  const up = () => (parts.length <= 1 ? openRoot() : open(parts.slice(0, -1).join("/")));

  return (
    <nav className="crumbs" aria-label={t("Location")}>
      {!sidebarOpen && reopen && (
        <button className="crumbs-back" onClick={toggleSidebar} title={t("Show sidebar (Ctrl+Shift+\\)")} aria-label={t("Show sidebar")}>
          <PanelLeftOpen size={16} strokeWidth={2} />
        </button>
      )}
      <button className="crumbs-back" onClick={goBack} disabled={!canGoBack} title={t("Back")} aria-label={t("Back")}>
        <ArrowLeft size={16} strokeWidth={2} />
      </button>
      <button className="crumbs-back" onClick={up} disabled={atRoot} title={t("Up one level")} aria-label={t("Up one level")}>
        <ArrowUp size={16} strokeWidth={2} />
      </button>
      <div
        className={`address${editing ? " editing" : ""}`}
        onClick={(e) => {
          if (!editing && e.target === e.currentTarget) edit();
        }}
        title={editing ? undefined : location()}
      >
        {editing ? (
          <input
            ref={input}
            className="address-input"
            value={text}
            spellCheck={false}
            aria-label={t("Location")}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") go(text);
              if (e.key === "Escape") setEditing(false);
            }}
          />
        ) : (
          <>
        {atRoot ? (
          <span className="crumb current">
            <BookOpen size={14} /> {title}
          </span>
        ) : (
          <button className="crumb" onClick={openRoot} title={t("The whole book")}>
            <BookOpen size={14} /> {title}
          </button>
        )}
        <button className="crumb-arrow" onClick={(e) => showChildren(e, "")} aria-label={t("Sections of the book")}><ChevronRight size={14} /></button>
        {parts.map((_, i) => {
          const path = parts.slice(0, i + 1).join("/");
          const node = findNode(tree, path);
          const last = i === parts.length - 1;
          return (
            <span key={path} className="crumb-wrap">
              {last || !node ? (
                <span className="crumb current">{node ? displayTitle(path, node.title) : (virtual ?? path)}</span>
              ) : (
                <button className="crumb" onClick={() => open(path)}>
                  {displayTitle(path, node.title)}
                </button>
              )}
            {!virtual && <button className="crumb-arrow" onClick={(e) => showChildren(e, path)} aria-label={t("Folders inside")}><ChevronRight size={14} /></button>}
            </span>
          );
        })}
          </>
        )}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </nav>
  );
}
