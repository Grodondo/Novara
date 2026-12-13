import { useEffect, useRef } from "react";
import { useNarrow } from "./lib/useNarrow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LinksPanel } from "./components/LinksPanel";
import { CanvasView } from "./components/CanvasView";
import { MapView } from "./components/MapView";
import { OverviewView } from "./components/OverviewView";
import { CalendarView } from "./components/CalendarView";
import { TimelineView } from "./components/TimelineView";
import { NewMapDialog } from "./components/NewMapDialog";
import { FindDialog } from "./components/FindDialog";
import { RenameDialog } from "./components/RenameDialog";
import { HistoryDialog } from "./components/HistoryDialog";
import { ExtensionLayer, ExtensionsDialog } from "./components/ExtensionsDialog";
import { Tour, tourPending, useTour } from "./components/Tour";
import { GoalsDialog } from "./components/GoalsDialog";
import { CommentDialog } from "./components/CommentDialog";
import { initStats } from "./lib/stats";
import { useExtensions } from "./extensions/runtime";
import { ImportDialog } from "./components/ImportDialog";
import { NotesHub } from "./components/NotesHub";
import { QuickSwitcher } from "./components/QuickSwitcher";
import { DocumentEditor } from "./editor/DocumentEditor";
import { BookSettings } from "./components/BookSettings";
import { ExportDialog } from "./components/ExportDialog";
import { AboutDialog, LicensesDialog, ShortcutsDialog } from "./components/HelpDialogs";
import { CharacterSheet } from "./components/CharacterSheet";
import { FolderPage } from "./components/FolderPage";
import { ManuscriptPage } from "./components/ManuscriptPage";
import { BookRoot } from "./components/BookRoot";
import { inManuscript } from "./lib/tree";
import { ImageView } from "./components/ImageView";
import { RadialReveal } from "./components/RadialReveal";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { TitleBar } from "./components/TitleBar";
import { WordCount } from "./components/WordCount";
import { Welcome } from "./components/Welcome";
import { useStore } from "./lib/store";
import { htmlLang, languageOf } from "./lib/languages";
import { t, takeReopen } from "./i18n";
import { UpdateNotice } from "./components/UpdateNotice";
import { CALENDAR_PATH, OVERVIEW_PATH, TIMELINE_PATH } from "./lib/types";

/** Sections that open as a hub (search, tags) instead of a plain folder listing. */
const HUBS = ["Notes", "Research", "Places"];

function Workspace() {
  const view = useStore((s) => s.view);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const linksPanel = useStore((s) => s.linksPanel);
  const revision = useStore((s) => s.revision);
  const hub = view.kind === "folder" && HUBS.includes(view.path);
  const narrow = useNarrow();
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const first = useRef(true);

  // The tour opens by itself the first time a book is opened.
  useEffect(() => {
    if (tourPending()) useTour.getState().start();
  }, []);

  // On a small screen the sidebar is a drawer: closed to begin with, and closed again once something is chosen.
  useEffect(() => {
    if (!narrow) return;
    if (first.current) useStore.setState({ linksPanel: false });
    useStore.setState({ sidebarOpen: false });
    first.current = false;
  }, [narrow, view]);

  return (
    <>
      <div className={`body${narrow ? " narrow" : ""}`}>
        {narrow && sidebarOpen && <div className="drawer-backdrop" onClick={toggleSidebar} />}
        {sidebarOpen && <Sidebar />}
        <main className="main">
          {view.kind === "document" && <DocumentEditor key={`${view.path}:${revision}`} path={view.path} />}
          {view.kind === "character" && (
            <div className="page-scroll">
              <CharacterSheet key={view.path} characterId={view.path} />
            </div>
          )}
          {view.kind === "folder" && (view.path === "" ? <BookRoot /> : hub ? <NotesHub key={view.path} path={view.path} /> : inManuscript(view.path) ? <ManuscriptPage key={view.path} path={view.path} /> : <FolderPage key={view.path} path={view.path} />)}
          {view.kind === "image" && <ImageView key={view.path} path={view.path} />}
          {view.kind === "canvas" && <CanvasView key={view.path} path={view.path} />}
          {view.kind === "map" && <MapView key={view.path} path={view.path} />}
          {view.kind === "overview" && <OverviewView />}
          {view.kind === "calendar" && <CalendarView />}
          {view.kind === "timeline" && <TimelineView />}
          {view.kind === "none" && <div className="empty-state">{t("Select something in the sidebar to begin.")}</div>}
        </main>
        {view.kind === "document" && linksPanel && <LinksPanel key={view.path} path={view.path} />}
      </div>
      <StatusBar />
      <RadialReveal />
    </>
  );
}

export default function App() {
  const root = useStore((s) => s.root);
  const dialog = useStore((s) => s.dialog);
  const focus = useStore((s) => s.focus && s.root !== null);
  const language = useStore((s) => s.meta?.language);

  // Text boxes outside the editor (notes on a canvas, pin descriptions…) are checked by the webview in the book's language.
  useEffect(() => {
    document.documentElement.lang = language ? htmlLang(languageOf(language)) : navigator.language || "en";
  }, [language]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && useStore.getState().focus && !useStore.getState().dialog && useStore.getState().setFocus(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // After switching the app's language the interface restarts: come back to the book and page that were open.
  useEffect(() => {
    const reopen = takeReopen();
    if (!reopen) return;
    const s = useStore.getState();
    s.openBook(reopen.book)
      .then(() => {
        if (reopen.path === OVERVIEW_PATH) useStore.getState().openOverview();
        else if (reopen.path === CALENDAR_PATH) useStore.getState().openCalendar();
        else if (reopen.path === TIMELINE_PATH) useStore.getState().openTimeline();
        else if (reopen.path !== undefined) useStore.getState().open(reopen.path);
      })
      .catch((e) => s.notify(String(e?.message ?? e)));
  }, []);

  // Keep today's word count for the writing goals.
  useEffect(() => initStats(), []);

  // Find the installed extensions once at start-up.
  useEffect(() => {
    useExtensions.getState().refresh().catch(() => undefined);
  }, []);

  // Make sure pending edits reach the disk before the window closes (e.g. Alt+F4).
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    try {
      void getCurrentWindow()
        .onCloseRequested(async (event) => {
          event.preventDefault();
          await useStore.getState().flush();
          await getCurrentWindow().destroy();
        })
        .then((fn) => (unlisten = fn));
    } catch {
      /* not running inside the desktop shell */
    }
    return () => unlisten?.();
  }, []);

  return (
    <div className={`app${focus ? " focus" : ""}`}>
      <TitleBar />
      {focus && (
        <button className="focus-exit" onClick={() => useStore.getState().setFocus(false)} title={t("Leave focus mode (Esc)")}>
          {t("Leave focus mode")}</button>
      )}
      {root ? <Workspace /> : <Welcome />}
      {dialog?.kind === "settings" && <BookSettings tab={dialog.tab} />}
      {dialog?.kind === "export" && <ExportDialog />}
      {dialog?.kind === "wordcount" && <WordCount />}
      {dialog?.kind === "shortcuts" && <ShortcutsDialog />}
      {dialog?.kind === "about" && <AboutDialog />}
      {dialog?.kind === "licenses" && <LicensesDialog />}
      <UpdateNotice />
      {dialog?.kind === "switcher" && <QuickSwitcher />}
      {dialog?.kind === "newmap" && <NewMapDialog folder={dialog.folder} />}
      {dialog?.kind === "find" && <FindDialog />}
      {dialog?.kind === "rename" && <RenameDialog path={dialog.path} />}
      {dialog?.kind === "history" && <HistoryDialog />}
      {dialog?.kind === "import" && <ImportDialog />}
      {dialog?.kind === "extensions" && <ExtensionsDialog />}
      {dialog?.kind === "goals" && <GoalsDialog />}
      {dialog?.kind === "comment" && <CommentDialog />}
      <ExtensionLayer />
      <Tour />
    </div>
  );
}
