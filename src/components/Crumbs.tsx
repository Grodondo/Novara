import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";

/** Where the open item lives in the book, as clickable folder names. */
export function Crumbs() {
  const tree = useStore((s) => s.tree);
  const view = useStore((s) => s.view);
  const open = useStore((s) => s.open);
  if (view.kind === "none") return null;

  const parts = view.path.split("/");
  return (
    <nav className="crumbs" aria-label="Location">
      {parts.map((_, i) => {
        const path = parts.slice(0, i + 1).join("/");
        const node = findNode(tree, path);
        const last = i === parts.length - 1;
        return (
          <span key={path} className="crumb-wrap">
            {last || !node ? (
              <span className="crumb current">{node?.title ?? path}</span>
            ) : (
              <button className="crumb" onClick={() => open(path)}>
                {node.title}
              </button>
            )}
            {!last && <span className="crumb-sep">/</span>}
          </span>
        );
      })}
    </nav>
  );
}
