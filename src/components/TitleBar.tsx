import { getCurrentWindow } from "@tauri-apps/api/window";
import { useStore } from "../lib/store";
import { MenuBar } from "./MenuBar";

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
            <MenuBar />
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
      <div className="titlebar-spacer" data-tauri-drag-region />
      <div className="titlebar-right" data-tauri-drag-region>
        {meta && (
          <button className="titlebar-export" onClick={() => openDialog({ kind: "export" })}>
            Export
          </button>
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
