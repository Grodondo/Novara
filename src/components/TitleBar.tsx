import { getCurrentWindow } from "@tauri-apps/api/window";
import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";

const isMac = navigator.userAgent.includes("Mac");

function windowAction(action: "minimize" | "toggleMaximize" | "close") {
  try {
    const win = getCurrentWindow();
    if (action === "close") void useStore.getState().flush().then(() => win.destroy());
    else void win[action]();
  } catch {
    /* not running inside the desktop shell */
  }
}

function Breadcrumbs() {
  const tree = useStore((s) => s.tree);
  const view = useStore((s) => s.view);
  const open = useStore((s) => s.open);
  if (view.kind === "none") return null;

  const parts = view.path.split("/");
  return (
    <nav className="crumbs" aria-label="Location" data-tauri-drag-region>
      {parts.map((_, i) => {
        const path = parts.slice(0, i + 1).join("/");
        const node = findNode(tree, path);
        const last = i === parts.length - 1;
        return (
          <span key={path} className="crumb-wrap" data-tauri-drag-region>
            {last || !node ? (
              <span className="crumb current">{node?.title ?? path}</span>
            ) : (
              <button className="crumb" onClick={() => open(path)}>
                {node.title}
              </button>
            )}
            {!last && <span className="crumb-sep" data-tauri-drag-region>/</span>}
          </span>
        );
      })}
    </nav>
  );
}

export function TitleBar() {
  const meta = useStore((s) => s.meta);
  const canGoBack = useStore((s) => s.history.length > 0);
  const { goBack, closeBook, openDialog } = useStore.getState();

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-left" data-tauri-drag-region>
        {meta ? (
          <>
            <button className="titlebar-book" onClick={() => void closeBook()} title="Close this book">
              {meta.title}
            </button>
            <button className="titlebar-back" onClick={goBack} disabled={!canGoBack}>
              Back
            </button>
          </>
        ) : (
          <span className="wordmark" data-tauri-drag-region>
            Book Writing App
          </span>
        )}
      </div>
      <Breadcrumbs />
      <div className="titlebar-right" data-tauri-drag-region>
        {meta && (
          <>
            <button className="titlebar-action" onClick={() => openDialog({ kind: "export" })}>
              Export
            </button>
            <button className="titlebar-action" onClick={() => openDialog({ kind: "settings", tab: "details" })}>
              Settings
            </button>
          </>
        )}
      </div>
      {!isMac && (
        <div className="window-controls">
          <button aria-label="Minimize" className="wc wc-min" onClick={() => windowAction("minimize")} />
          <button aria-label="Maximize" className="wc wc-max" onClick={() => windowAction("toggleMaximize")} />
          <button aria-label="Close" className="wc wc-close" onClick={() => windowAction("close")} />
        </div>
      )}
    </header>
  );
}
