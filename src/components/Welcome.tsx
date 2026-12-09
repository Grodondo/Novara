import { useState } from "react";
import { pickFolder } from "../lib/api";
import { getRecents, useStore } from "../lib/store";

export function Welcome() {
  const { createBook, createSampleBook, openBook } = useStore.getState();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    run(async () => {
      const parent = await pickFolder("Choose where to create the book");
      if (parent) await createBook(parent, title.trim(), author.trim());
    });

  const open = () =>
    run(async () => {
      const folder = await pickFolder("Open a book folder (.book)");
      if (folder) await openBook(folder);
    });

  const recents = getRecents();

  return (
    <div className="welcome">
      <div className="welcome-inner">
        <p className="eyebrow">Your book, on your computer</p>
        <h1 className="welcome-title">Begin a new book</h1>
        <p className="welcome-lede">Everything is stored in a plain folder you own. No accounts, no cloud.</p>

        <div className="welcome-form">
          <label className="field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled" autoFocus />
          </label>
          <label className="field">
            <span>Author</span>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Your name" />
          </label>
          <button className="primary" disabled={busy || !title.trim()} onClick={() => void create()}>
            Choose a folder and begin
          </button>
        </div>

        <div className="welcome-open">
          <h2>Continue writing</h2>
          <button disabled={busy} onClick={() => void open()}>
            Open an existing book…
          </button>
          <button
            className="sample-btn"
            disabled={busy}
            title="A made-up book with characters, notes, a map and a canvas, to try everything out"
            onClick={() =>
              void run(async () => {
                const parent = await pickFolder("Choose where to create the sample book");
                if (parent) await createSampleBook(parent);
              })
            }
          >
            Try the sample book…
          </button>
          {recents.length > 0 && (
            <ul className="recents">
              {recents.map((path) => (
                <li key={path}>
                  <button className="link-button" onClick={() => void run(() => openBook(path))}>
                    {path.split(/[\\/]/).pop()?.replace(/\.book$/, "")}
                    <span className="recent-path">{path}</span>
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
