import { FolderOpen, Plus, Settings, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { pickFolder } from "../lib/api";
import { coverColor, folderTitle, forgetBook, loadLibrary, relativeTime, type LibraryBook } from "../lib/library";
import { useStore } from "../lib/store";

/** A book on the shelf: a cover in a steady colour, then its title, author and when it was last opened. */
function BookCard({ book, busy, onOpen, onSettings, onForget }: { book: LibraryBook; busy: boolean; onOpen: () => void; onSettings: () => void; onForget: () => void }) {
  const title = book.title?.trim() || folderTitle(book.path);
  const opened = relativeTime(book.openedAt, Date.now(), navigator.language);
  return (
    <li className={`book-card${book.missing ? " missing" : ""}`}>
      <button className="book-open" disabled={busy || book.missing} onClick={onOpen} title={book.missing ? "This folder can't be found" : `Open ${title}`}>
        <span className="book-cover" style={{ background: book.missing ? undefined : coverColor(title) }} aria-hidden>
          <span className="book-cover-title">{title}</span>
          {book.author && <span className="book-cover-author">{book.author}</span>}
        </span>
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

function NewBookForm({ busy, autoFocus, onCreate, onCancel }: { busy: boolean; autoFocus?: boolean; onCreate: (title: string, author: string) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  return (
    <form
      className="welcome-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onCreate(title.trim(), author.trim());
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
  const { createBook, createSampleBook, openBook, openDialog } = useStore.getState();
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

  const create = (title: string, author: string) =>
    run(async () => {
      const parent = await pickFolder("Choose where to create the book");
      if (parent) await createBook(parent, title, author);
    });
  const openFolder = () =>
    run(async () => {
      const folder = await pickFolder("Open a book folder (.book)");
      if (folder) await openBook(folder);
    });
  const trySample = () =>
    run(async () => {
      const parent = await pickFolder("Choose where to create the sample book");
      if (parent) await createSampleBook(parent);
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
          <NewBookForm busy={busy} autoFocus onCreate={(t, a) => void create(t, a)} />
          <div className="welcome-open">
            <h2>Already have one?</h2>
            <div className="welcome-row">
              <button disabled={busy} onClick={() => void openFolder()}>
                <FolderOpen size={15} /> Open a book folder…
              </button>
              <button disabled={busy} className="sample-btn" onClick={() => void trySample()} title="A made-up book with characters, notes, a map and a canvas, to try everything out">
                <Sparkles size={15} /> Try the sample book…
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
            <button disabled={busy} onClick={() => void openFolder()}>
              <FolderOpen size={15} /> Open a folder…
            </button>
            <button disabled={busy} onClick={() => void trySample()} title="A made-up book with characters, notes, a map and a canvas, to try everything out">
              <Sparkles size={15} /> Sample book
            </button>
          </div>
        </header>

        {creating && (
          <section className="library-new">
            <NewBookForm busy={busy} autoFocus onCreate={(t, a) => void create(t, a)} onCancel={() => setCreating(false)} />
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
