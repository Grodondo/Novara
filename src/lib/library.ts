import { fsApi } from "./api";
import type { ProjectMeta } from "./types";

const RECENTS_KEY = "recent-books";
const MAX_BOOKS = 40;

/** A book the writer has opened before, with enough remembered to show it in the library at once. */
export interface RecentBook {
  path: string;
  openedAt: number;
  title?: string;
  author?: string;
  words?: number;
}

export interface LibraryBook extends RecentBook {
  subtitle?: string;
  cover?: ProjectMeta["cover"];
  coverColor?: string;
  /** The folder is gone (moved, renamed or on a drive that isn't connected). */
  missing: boolean;
}

/** Reads the saved list, also understanding the first version, which stored plain paths. */
export function getRecents(): RecentBook[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item, i): RecentBook[] => {
      if (typeof item === "string") return [{ path: item, openedAt: 0 - i }];
      if (item && typeof item === "object" && typeof (item as RecentBook).path === "string") {
        const b = item as RecentBook;
        return [{ path: b.path, openedAt: Number(b.openedAt) || 0, title: b.title, author: b.author, words: b.words }];
      }
      return [];
    });
  } catch {
    return [];
  }
}

const save = (books: RecentBook[]) => localStorage.setItem(RECENTS_KEY, JSON.stringify(books.slice(0, MAX_BOOKS)));

/** Puts a book at the top of the library, as just opened. */
export function rememberBook(book: Omit<RecentBook, "openedAt">) {
  save([{ ...book, openedAt: Date.now() }, ...getRecents().filter((b) => b.path !== book.path)]);
}

/** Refreshes what is remembered about a book without changing when it was last opened. */
export function updateBook(path: string, patch: Partial<Omit<RecentBook, "path" | "openedAt">>) {
  save(getRecents().map((b) => (b.path === path ? { ...b, ...patch } : b)));
}

/** Takes a book off the list. Its files are left alone. */
export function forgetBook(path: string) {
  save(getRecents().filter((b) => b.path !== path));
}

/** The remembered books, newest first, checked against the disk: titles are re-read and vanished folders flagged. */
export async function loadLibrary(): Promise<LibraryBook[]> {
  const books = getRecents().sort((a, b) => b.openedAt - a.openedAt);
  return Promise.all(
    books.map(async (book): Promise<LibraryBook> => {
      try {
        const text = await fsApi.readText(book.path, "book.json");
        if (!text) return { ...book, missing: true };
        const meta = JSON.parse(text) as Partial<ProjectMeta>;
        return { ...book, title: meta.title || book.title, author: meta.author ?? book.author, subtitle: meta.subtitle, cover: meta.cover, coverColor: meta.coverColor, missing: false };
      } catch {
        return { ...book, missing: true };
      }
    }),
  );
}

/** A folder name without the .book ending, for books that have no title yet. */
export const folderTitle = (path: string) => path.split(/[\\/]/).pop()?.replace(/\.book$/, "") ?? path;

export const COVER_COLORS = ["#7a2e2a", "#2f4d6b", "#3e5a3a", "#6a4a2a", "#55386b", "#2a5a5a", "#7a5a1f", "#3a3f4b"];

/** A steady cover colour for a title, so a book always looks the same on the shelf. */
export function coverColor(title: string): string {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COVER_COLORS[hash % COVER_COLORS.length];
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "3 days ago", "yesterday"… in the writer's language. Books never opened since the list began have no time. */
export function relativeTime(then: number, now = Date.now(), locale?: string): string {
  if (then <= 0) return "";
  const seconds = Math.round((then - now) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return formatter.format(0, "second") === "now" ? "just now" : formatter.format(0, "second");
}
