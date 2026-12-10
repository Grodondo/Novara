import { useEffect, useState } from "react";
import { coverUrl } from "../lib/cover";
import type { BookCoverSettings } from "../lib/types";

/** The picture of a book's cover once it has loaded (null while loading, or when there is none). */
export function useCoverUrl(root: string | null, file: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    if (root && file) void coverUrl(root, file).then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [root, file]);
  return url;
}

/**
 * A book as an object: a tall cover with a spine and page edges. With a picture, the title and author are printed over it
 * (or left off, for covers that already carry them); without one, a plain colour cover.
 */
export function BookCover({ title, author, art, text = "bottom", color }: { title: string; author?: string; art?: string | null; text?: BookCoverSettings["text"]; color?: string }) {
  const showText = !art || text !== "none";
  return (
    <span className={`book-cover${art ? ` has-art text-${text}` : ""}`} style={{ background: art ? "#2b2622" : color }} aria-hidden>
      {art && <img className="book-cover-art" src={art} alt="" draggable={false} />}
      {showText && (
        <span className="book-cover-text">
          <span className="book-cover-title">{title}</span>
          {author && <span className="book-cover-author">{author}</span>}
        </span>
      )}
    </span>
  );
}
