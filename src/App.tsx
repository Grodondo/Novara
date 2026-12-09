import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { DocumentEditor } from "./editor/DocumentEditor";
import { BookSettings } from "./components/BookSettings";
import { ExportDialog } from "./components/ExportDialog";
import { AboutDialog, ShortcutsDialog } from "./components/HelpDialogs";
import { CharacterSheet } from "./components/CharacterSheet";
import { FolderPage } from "./components/FolderPage";
import { ImageView } from "./components/ImageView";
import { RadialReveal } from "./components/RadialReveal";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { TitleBar } from "./components/TitleBar";
import { WordCount } from "./components/WordCount";
import { Welcome } from "./components/Welcome";
import { useStore } from "./lib/store";

function Workspace() {
  const view = useStore((s) => s.view);
  const sidebarOpen = useStore((s) => s.sidebarOpen);

  return (
    <>
      <div className="body">
        {sidebarOpen && <Sidebar />}
        <main className="main">
          {view.kind === "document" && <DocumentEditor key={view.path} path={view.path} />}
          {view.kind === "character" && (
            <div className="page-scroll">
              <CharacterSheet key={view.path} characterId={view.path} />
            </div>
          )}
          {view.kind === "folder" && <FolderPage key={view.path} path={view.path} />}
          {view.kind === "image" && <ImageView key={view.path} path={view.path} />}
          {view.kind === "none" && <div className="empty-state">Select something in the sidebar to begin.</div>}
        </main>
      </div>
      <StatusBar />
      <RadialReveal />
    </>
  );
}

export default function App() {
  const root = useStore((s) => s.root);
  const dialog = useStore((s) => s.dialog);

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
    <div className="app">
      <TitleBar />
      {root ? <Workspace /> : <Welcome />}
      {dialog?.kind === "settings" && <BookSettings tab={dialog.tab} />}
      {dialog?.kind === "export" && <ExportDialog />}
      {dialog?.kind === "wordcount" && <WordCount />}
      {dialog?.kind === "shortcuts" && <ShortcutsDialog />}
      {dialog?.kind === "about" && <AboutDialog />}
    </div>
  );
}
