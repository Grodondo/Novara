import { ArrowLeft, PanelLeftOpen } from "lucide-react";
import { useStore } from "../lib/store";
import { displayTitle, findNode } from "../lib/tree";

/** Back arrow plus where the open item lives in the book, as clickable folder names. */
export function Crumbs({ reopen = true }: { reopen?: boolean }) {
  const tree = useStore((s) => s.tree);
  const view = useStore((s) => s.view);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const canGoBack = useStore((s) => s.history.length > 0);
  const open = useStore((s) => s.open);
  const goBack = useStore((s) => s.goBack);
  if (view.kind === "none") return null;

  const parts = view.path.split("/");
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
      {parts.map((_, i) => {
        const path = parts.slice(0, i + 1).join("/");
        const node = findNode(tree, path);
        const last = i === parts.length - 1;
        return (
          <span key={path} className="crumb-wrap">
            {last || !node ? (
              <span className="crumb current">{node ? displayTitle(path, node.title) : path}</span>
            ) : (
              <button className="crumb" onClick={() => open(path)}>
                {displayTitle(path, node.title)}
              </button>
            )}
            {!last && <span className="crumb-sep">/</span>}
          </span>
        );
      })}
    </nav>
  );
}
