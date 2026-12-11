import { BookOpen, FileUp, FolderOpen, Plus, Settings, X } from "lucide-react";
import { useEffect, useState } from "react";
import { pickFolder, pickImportFile } from "../lib/api";
import { LANGUAGES, systemLanguageCode } from "../lib/languages";
import { coverColor, folderTitle, forgetBook, loadLibrary, relativeTime, type LibraryBook } from "../lib/library";
import { openSampleBook } from "../lib/sampleBook";
import { useStore } from "../lib/store";
import { BookCover, useCoverUrl } from "./BookCover";

/** A book on the shelf: a cover in a steady colour, then its title, author and when it was last opened. */
function BookCard({ book, busy, onOpen, onSettings, onForget }: { book: LibraryBook; busy: boolean; onOpen: () => void; onSettings: () => void; onForget: () => void }) {
  const title = book.title?.trim() || folderTitle(book.path);
  const opened = relativeTime(book.openedAt, Date.now(), navigator.language);
  const art = useCoverUrl(book.missing ? null : book.path, book.cover?.file);
  return (
    <li className={`book-card${book.missing ? " missing" : ""}`}>
      <button className="book-open" disabled={busy || book.missing} onClick={onOpen} title={book.missing ? "This folder can't be found" : `Open ${title}`}>
        <BookCover title={title} author={book.author} art={art} text={book.cover?.text} color={book.missing ? undefined : coverColor(title)} />
        <span className="book-name">{title}</span>
        <span className="book-meta">
          {book.missing ? "Folder not found" : [book.words ? `${book.words.toLocaleString()} words` : "", opened && `opened ${opened}`].filter(Boolean).join(" · ")}
        </span>
        <span className="book-path" title={book.path}>
          {book.path}
        </span>
      </button>
      <span className="book-actions">
        {!book.missing && (
          <button className="icon-btn small" onClick={onSettings} disabled={busy} title="Open with the book's settings" aria-label={`Settings for ${title}`}>
            <Settings size={15} />
          </button>
        )}
        <button className="icon-btn small" onClick={onForget} title="Remove from this list (the files stay where they are)" aria-label={`Remove ${title} from the list`}>
          <X size={15} />
        </button>
      </span>
    </li>
  );
}

function NewBookForm({ busy, autoFocus, onCreate, onCancel }: { busy: boolean; autoFocus?: boolean; onCreate: (title: string, author: string, language: string) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [language, setLanguage] = useState(systemLanguageCode);
  return (
    <form
      className="welcome-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onCreate(title.trim(), author.trim(), language);
      }}
    >
      <label className="field">
        <span>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled" autoFocus={autoFocus} />
      </label>
      <label className="field">
        <span>Author</span>
        <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Your name" />
      </label>
      <label className="field">
        <span>Language of the book</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} title="Spelling, autocorrect and quotation marks follow this. You can change it later in Book settings.">
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <div className="welcome-form-actions">
        <button type="submit" className="primary" disabled={busy || !title.trim()}>
          Choose a folder and begin
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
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

  const create = (title: string, author: string, language: string) =>
    run(async () => {
      const parent = await pickFolder("Choose where to create the book");
      if (parent) await createBook(parent, title, author, language);
    });
  /** A new book made from a Word, Markdown, text or HTML file: pick the file, then where the book goes. */
  const importBook = () =>
    run(async () => {
      const source = await pickImportFile();
      if (!source) return;
      const parent = await pickFolder("Choose where to create the book");
      if (!parent) return;
      const title = (source.split(/[\\/]/).pop() ?? "Imported book").replace(/\.[^.]+$/, "");
      const store = useStore.getState();
      await createBook(parent, title, "", systemLanguageCode());
      await store.importFile(source, true);
      // The starter chapter is only worth keeping if the writer has typed in it.
      const starter = "Manuscript/Chapter 1/Scene 1.html";
      if (!(useStore.getState().docs[starter] ?? "").trim()) await useStore.getState().discardFile("Manuscript/Chapter 1");
    });
  const openFolder = () =>
    run(async () => {
      const folder = await pickFolder("Open a book folder (.book)");
      if (folder) await openBook(folder);
    });

  if (books === null) return <div className="welcome" />;

  // No books yet (or none we can still find): the way in is to begin one.
  const missing = books.filter((b) => b.missing);
  if (books.length === missing.length) {
    return (
      <div className="welcome">
        <div className="welcome-inner">
          <p className="eyebrow">Your book, on your computer</p>
          <h1 className="welcome-title">Begin your first book</h1>
          <p className="welcome-lede">Everything is stored in a plain folder you own. No accounts, no cloud.</p>
          <NewBookForm busy={busy} autoFocus onCreate={(t, a, l) => void create(t, a, l)} />
          <div className="welcome-sample">
            <div>
              <strong>New here?</strong>
              <span>Explore a finished example book (and a short tour) before starting your own.</span>
            </div>
            <button disabled={busy} onClick={() => void run(openSampleBook)}>
              <BookOpen size={15} /> Explore the sample book
            </button>
          </div>
          <div className="welcome-open">
            <h2>Already have one?</h2>
            <div className="welcome-row">
              <button disabled={busy} onClick={() => void importBook()}>
                <FileUp size={15} /> Import a Word, EPUB or Markdown file…
              </button>
              <button disabled={busy} onClick={() => void openFolder()}>
                <FolderOpen size={15} /> Open a book folder…
              </button>
            </div>
            {missing.length > 0 && (
              <ul className="recents">
                {missing.map((b) => (
                  <li key={b.path}>
                    <button
                      className="link-button"
                      onClick={() => {
                        forgetBook(b.path);
                        refresh();
                      }}
                      title="Remove from the list"
                    >
                      {b.title || folderTitle(b.path)}
                      <span className="recent-path">{b.path}: not found. Click to remove it from the list.</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {error && <p className="error">{error}</p>}
        </div>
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
            <p className="eyebrow">Library</p>
            <h1 className="welcome-title">Your books</h1>
          </div>
          <div className="library-tools">
            {books.length > 6 && <input type="search" className="library-search" placeholder="Find a book…" value={filter} onChange={(e) => setFilter(e.target.value)} />}
            <button className="primary" disabled={busy} onClick={() => setCreating(!creating)}>
              <Plus size={15} /> New book
            </button>
            <button disabled={busy} onClick={() => void importBook()} title="Start a book from a Word, EPUB, Markdown, text or HTML file">
              <FileUp size={15} /> Import…
            </button>
            <button disabled={busy} onClick={() => void openFolder()}>
              <FolderOpen size={15} /> Open a folder…
            </button>
          </div>
        </header>

        {creating && (
          <section className="library-new">
            <NewBookForm busy={busy} autoFocus onCreate={(t, a, l) => void create(t, a, l)} onCancel={() => setCreating(false)} />
          </section>
        )}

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
              <span className="book-name">New book</span>
              <span className="book-meta">Start another one</span>
            </button>
          </li>
        </ul>
        {shown.length === 0 && <p className="empty-hint">No book matches “{filter}”.</p>}
      </div>
    </div>
  );
}
