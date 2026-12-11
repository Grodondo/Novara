import { ArrowLeft, ArrowUp, BookOpen, ChevronRight, PanelLeftOpen } from "lucide-react";
import { useStore } from "../lib/store";
import { displayTitle, findNode } from "../lib/tree";

/** Where the open item lives in the book, as an address bar like a file manager's: back, up, then the path as clickable steps. */
export function Crumbs({ reopen = true }: { reopen?: boolean }) {
  const tree = useStore((s) => s.tree);
  const view = useStore((s) => s.view);
  const title = useStore((s) => s.meta?.title ?? "Book");
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const canGoBack = useStore((s) => s.history.length > 0);
  const open = useStore((s) => s.open);
  const openRoot = useStore((s) => s.openRoot);
  const goBack = useStore((s) => s.goBack);
  if (view.kind === "none") return null;

  const atRoot = view.path === "";
  const parts = atRoot ? [] : view.path.split("/");
  const up = () => (parts.length <= 1 ? openRoot() : open(parts.slice(0, -1).join("/")));

  return (
    <nav className="crumbs" aria-label="Location">
      {!sidebarOpen && reopen && (
        <button className="crumbs-back" onClick={toggleSidebar} title="Show sidebar (Ctrl+Shift+\)" aria-label="Show sidebar">
          <PanelLeftOpen size={16} strokeWidth={2} />
        </button>
      )}
      <button className="crumbs-back" onClick={goBack} disabled={!canGoBack} title="Back" aria-label="Back">
        <ArrowLeft size={16} strokeWidth={2} />
      </button>
      <button className="crumbs-back" onClick={up} disabled={atRoot} title="Up one level" aria-label="Up one level">
        <ArrowUp size={16} strokeWidth={2} />
      </button>
      <div className="address">
        {atRoot ? (
          <span className="crumb current">
            <BookOpen size={14} /> {title}
          </span>
        ) : (
          <button className="crumb" onClick={openRoot} title="The whole book">
            <BookOpen size={14} /> {title}
          </button>
        )}
        {parts.map((_, i) => {
          const path = parts.slice(0, i + 1).join("/");
          const node = findNode(tree, path);
          const last = i === parts.length - 1;
          return (
            <span key={path} className="crumb-wrap">
              <ChevronRight size={14} className="crumb-sep" />
              {last || !node ? (
                <span className="crumb current">{node ? displayTitle(path, node.title) : path}</span>
              ) : (
                <button className="crumb" onClick={() => open(path)}>
                  {displayTitle(path, node.title)}
                </button>
              )}
            </span>
          );
        })}
      </div>
    </nav>
  );
}
