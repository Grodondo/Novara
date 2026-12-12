import { FileUp, FolderOpen, Plus, Settings, X } from "lucide-react";
import { useEffect, useState } from "react";
import { pickFolder, pickImportFile } from "../lib/api";
import { systemLanguageCode } from "../lib/languages";
import type { NewBookOptions } from "../lib/newBook";
import { NewBookDialog } from "./NewBookDialog";
import { coverColor, folderTitle, forgetBook, loadLibrary, relativeTime, type LibraryBook } from "../lib/library";
import { openSampleBook } from "../lib/sampleBook";
import { useStore } from "../lib/store";
import { BookCover, useCoverUrl } from "./BookCover";
import { currentLanguage, t, nWords } from "../i18n";
import { LanguagePicker } from "./LanguagePicker";

/** A book on the shelf: a cover in a steady colour, then its title, author and when it was last opened. */
function BookCard({ book, busy, onOpen, onSettings, onForget }: { book: LibraryBook; busy: boolean; onOpen: () => void; onSettings: () => void; onForget: () => void }) {
  const title = book.title?.trim() || folderTitle(book.path);
  const opened = relativeTime(book.openedAt, Date.now(), currentLanguage());
  const art = useCoverUrl(book.missing ? null : book.path, book.cover?.file);
  return (
    <li className={`book-card${book.missing ? " missing" : ""}`}>
      <button className="book-open" disabled={busy || book.missing} onClick={onOpen} title={book.missing ? t("This folder can't be found") : t("Open {title}", { title })}>
        <BookCover title={title} author={book.author} art={art} text={book.cover?.text} color={book.missing ? undefined : (book.coverColor ?? coverColor(title))} />
        <span className="book-name">{title}</span>
        <span className="book-meta">
          {book.missing ? t("Folder not found") : [book.words ? nWords(book.words) : "", opened && t("opened {when}", { when: opened })].filter(Boolean).join(" · ")}
        </span>
        <span className="book-path" title={book.path}>
          {book.path}
        </span>
      </button>
      <span className="book-actions">
        {!book.missing && (
          <button className="icon-btn small" onClick={onSettings} disabled={busy} title={t("Open with the book's settings")} aria-label={t("Settings for {title}", { title })}>
            <Settings size={15} />
          </button>
        )}
        <button className="icon-btn small" onClick={onForget} title={t("Remove from this list (the files stay where they are)")} aria-label={t("Remove {title} from the list", { title })}>
          <X size={15} />
        </button>
      </span>
    </li>
  );
}

/** The home screen: your books as a catalogue. Starting a new book is only the main event when there are none yet. */
export function Welcome() {
  const { createBook, openBook, openDialog } = useStore.getState();
  const [books, setBooks] = useState<LibraryBook[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => void loadLibrary().then(setBooks);
  useEffect(refresh, []);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const create = (parent: string, title: string, author: string, language: string, options: NewBookOptions) =>
    run(async () => {
      await createBook(parent, title, author, language, options);
      setCreating(false);
    });
  const dialog = creating ? <NewBookDialog busy={busy} onCreate={(p, t, a, l, o) => void create(p, t, a, l, o)} onClose={() => setCreating(false)} /> : null;
  /** A new book made from a Word, Markdown, text or HTML file: pick the file, then where the book goes. */
  const importBook = () =>
    run(async () => {
      const source = await pickImportFile();
      if (!source) return;
      const parent = await pickFolder(t("Choose where to create the book"));
      if (!parent) return;
      const title = (source.split(/[\\/]/).pop() ?? t("Imported book")).replace(/\.[^.]+$/, "");
      const store = useStore.getState();
      await createBook(parent, title, "", systemLanguageCode());
      await store.importFile(source, true);
      // The starter chapter is only worth keeping if the writer has typed in it.
      const starter = "Manuscript/Chapter 1/Scene 1.html";
      if (!(useStore.getState().docs[starter] ?? "").trim()) await useStore.getState().discardFile("Manuscript/Chapter 1");
    });
  const openFolder = () =>
    run(async () => {
      const folder = await pickFolder(t("Open a book folder (.book)"));
      if (folder) await openBook(folder);
    });

  if (books === null) return <div className="welcome" />;

  // No books yet (or none we can still find): the way in is to begin one.
  const missing = books.filter((b) => b.missing);
  if (books.length === missing.length) {
    return (
      <div className="welcome intro">
        <div className="intro-grid">
          <div className="intro-text">
            <p className="eyebrow">{t("Welcome to Novara")}</p>
            <h1 className="intro-title">
              {t("Write your book.")} <br />
              {t("Keep it yours.")}</h1>
            <p className="welcome-lede">{t("A quiet, fast place to write, with your characters, maps and notes beside your pages. Everything stays in a folder on this computer: no account, no cloud.")}</p>
            <div className="intro-actions">
              <button className="primary welcome-start" disabled={busy} onClick={() => setCreating(true)}>
                {t("Create your first book")}</button>
              <button disabled={busy} onClick={() => void run(openSampleBook)} title={t("A finished example book, with a short tour")}>
                {t("Explore the sample book")}</button>
            </div>
            <p className="intro-more">
              {t("Already writing somewhere else?")}{" "}
              <button className="link-btn" disabled={busy} onClick={() => void openFolder()}>
                {t("Open a book folder")}</button>{" "}
              {t("or")}{" "}
              <button className="link-btn" disabled={busy} onClick={() => void importBook()}>
                {t("import a Word, EPUB or Markdown file")}</button>
              .
            </p>
            {missing.length > 0 && (
              <ul className="recents">
                {missing.map((book) => (
                  <li key={book.path}>
                    <button
                      className="link-button"
                      onClick={() => {
                        forgetBook(book.path);
                        refresh();
                      }}
                      title={t("Remove from the list")}
                    >
                      {book.title || folderTitle(book.path)}
                      <span className="recent-path">{t("{path}: not found. Click to remove it from the list.", { path: book.path })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="error">{error}</p>}
            <div className="intro-language">
              <LanguagePicker />
            </div>
          </div>
          <div className="intro-art" aria-hidden>
            <span className="intro-book one">
              <BookCover title={t("Letters")} author={t("Your name")} color="#3e5a3a" />
            </span>
            <span className="intro-book two">
              <BookCover title={t("The Salt Road")} author={t("Your name")} color="#2f4d6b" />
            </span>
            <span className="intro-book three">
              <BookCover title={t("Your story")} author={t("Your name")} color="#7a2e2a" />
            </span>
          </div>
        </div>
        <ul className="intro-points">
          <li>
            <strong>{t("Private")}</strong>
            <span>{t("Works offline. Your book is a plain folder you own.")}</span>
          </li>
          <li>
            <strong>{t("Everything beside your pages")}</strong>
            <span>{t("Characters that light up in the text, maps you can draw, notes and canvases.")}</span>
          </li>
          <li>
            <strong>{t("Export anywhere")}</strong>
            <span>{t("PDF, Word, EPUB and more, with your cover and maps.")}</span>
          </li>
        </ul>
        {dialog}
      </div>
    );
  }

  const q = filter.trim().toLowerCase();
  const shown = books.filter((b) => !q || (b.title ?? folderTitle(b.path)).toLowerCase().includes(q) || (b.author ?? "").toLowerCase().includes(q));

  return (
    <div className="welcome library">
      <div className="library-inner">
        <header className="library-head">
          <div>
            <p className="eyebrow">{t("Library")}</p>
            <h1 className="welcome-title">{t("Your books")}</h1>
          </div>
          <div className="library-tools">
            {books.length > 6 && <input type="search" className="library-search" placeholder={t("Find a book…")} value={filter} onChange={(e) => setFilter(e.target.value)} />}
            <button className="primary" disabled={busy} onClick={() => setCreating(true)}>
              <Plus size={15} /> {t("New book")}</button>
            <button disabled={busy} onClick={() => void importBook()} title={t("Start a book from a Word, EPUB, Markdown, text or HTML file")}>
              <FileUp size={15} /> {t("Import…")}</button>
            <button disabled={busy} onClick={() => void openFolder()}>
              <FolderOpen size={15} /> {t("Open a folder…")}</button>
            <LanguagePicker />
          </div>
        </header>

        {error && <p className="error">{error}</p>}

        <ul className="shelf">
          {shown.map((book) => (
            <BookCard
              key={book.path}
              book={book}
              busy={busy}
              onOpen={() => void run(() => openBook(book.path))}
              onSettings={() =>
                void run(async () => {
                  await openBook(book.path);
                  openDialog({ kind: "settings", tab: "details" });
                })
              }
              onForget={() => {
                forgetBook(book.path);
                refresh();
              }}
            />
          ))}
          <li className="book-card new">
            <button className="book-open" disabled={busy} onClick={() => setCreating(true)}>
              <span className="book-cover blank" aria-hidden>
                <Plus size={30} />
              </span>
              <span className="book-name">{t("New book")}</span>
              <span className="book-meta">{t("Start another one")}</span>
            </button>
          </li>
        </ul>
        {dialog}
        {shown.length === 0 && <p className="empty-hint">{t("No book matches “{query}”.", { query: filter })}</p>}
      </div>
    </div>
  );
}
