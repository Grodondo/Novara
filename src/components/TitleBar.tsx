import { getCurrentWindow } from "@tauri-apps/api/window";
import { HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import logoUrl from "../../branding/logo.png";
import { useStore } from "../lib/store";
import { MenuBar } from "./MenuBar";
import { t } from "../i18n";
import { openExternal, REPO_URL } from "../lib/external";
import { GitHubIcon } from "./GitHubIcon";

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

/** The book's title, editable in place like a document name in Google Docs. */
function BookTitle() {
  const title = useStore((s) => s.meta?.title ?? "");
  const updateMeta = useStore((s) => s.updateMeta);
  const [draft, setDraft] = useState(title);
  useEffect(() => setDraft(title), [title]);

  return (
    <input
      className="book-title"
      value={draft}
      aria-label={t("Book title")}
      spellCheck={false}
      style={{ width: `${Math.min(34, Math.max(8, draft.length + 1))}ch` }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() ? draft.trim() !== title && updateMeta({ title: draft.trim() }) : setDraft(title))}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(title);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

/** Laid out like Google Docs: logo on the left, the title and its status above the menus. */
export function TitleBar() {
  const meta = useStore((s) => s.meta);
  const saveState = useStore((s) => s.saveState);
  const { openDialog, closeBook } = useStore.getState();

  // Ctrl+Shift+\ shows or hides the sidebar, Ctrl+O opens the quick switcher, Ctrl+Shift+K/Y the calendar and timeline, from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const state = useStore.getState();
      if (e.shiftKey && (e.key === "\\" || e.key === "|")) {
        e.preventDefault();
        state.toggleSidebar();
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && state.root) {
        e.preventDefault();
        state.openDialog({ kind: "find" });
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === "o" && state.root) {
        e.preventDefault();
        state.openOverview();
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === "k" && state.root) {
        e.preventDefault();
        state.openCalendar();
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === "y" && state.root) {
        e.preventDefault();
        state.openTimeline();
      } else if (!e.shiftKey && !e.altKey && e.key.toLowerCase() === "o" && state.root) {
        e.preventDefault();
        state.openDialog({ kind: "switcher" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="topbar">
      <div className="titlebar" data-tauri-drag-region>
        {meta ? (
          <>
            <button className="logo-btn" onClick={() => void closeBook()} title={t("Back to your books")} aria-label={t("Back to your books")}>
              <img className="app-logo" src={logoUrl} alt="" draggable={false} />
            </button>
            <div className="titleblock" data-tauri-drag-region>
              <div className="title-line" data-tauri-drag-region>
                <BookTitle />
                <span className={`save-pill ${saveState}`} title={t("Everything is saved in your book's folder on this computer")}>
                  <HardDrive size={14} strokeWidth={1.9} />
                  {saveState === "saved" ? t("Saved on this computer") : saveState === "saving" ? t("Saving…") : t("Save failed")}
                </span>
              </div>
              <MenuBar />
            </div>
            <div className="titlebar-spacer" data-tauri-drag-region />
            <button className="icon-btn titlebar-github" onClick={() => void openExternal(REPO_URL)} title={t("Novara on GitHub")} aria-label={t("Novara on GitHub")}>
              <GitHubIcon />
            </button>
            <button className="titlebar-export" onClick={() => openDialog({ kind: "export" })}>
              {t("Export")}</button>
          </>
        ) : (
          <>
            <img className="app-logo" src={logoUrl} alt="" draggable={false} />
            <span className="wordmark" data-tauri-drag-region>
              Novara</span>
            <div className="titlebar-spacer" data-tauri-drag-region />
            <button className="icon-btn titlebar-github" onClick={() => void openExternal(REPO_URL)} title={t("Novara on GitHub")} aria-label={t("Novara on GitHub")}>
              <GitHubIcon />
            </button>
          </>
        )}
        {!isMac && (
          <div className="window-controls">
            <button aria-label={t("Minimize")} className="wc wc-min" onClick={() => windowAction("minimize")} />
            <button aria-label={t("Maximize")} className="wc wc-max" onClick={() => windowAction("toggleMaximize")} />
            <button aria-label={t("Close")} className="wc wc-close" onClick={() => windowAction("close")} />
          </div>
        )}
      </div>
    </header>
  );
}
