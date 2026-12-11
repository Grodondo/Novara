/** Blob URLs of the book's pictures, by book and path. A path can come to hold a different picture (a new portrait is renamed "Portrait"), so every file change drops what it touched. */
export const imageCache = new Map<string, Promise<string>>();

let version = 0;
const listeners = new Set<() => void>();

export const imageVersion = () => version;
export const subscribeImages = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Forgets a picture, or every picture inside a folder, and tells pictures on screen to load again. */
export function forgetImage(root: string, rel: string) {
  const exact = `${root}|${rel}`;
  let dropped = false;
  for (const key of [...imageCache.keys()]) {
    if (key === exact || key.startsWith(`${exact}/`)) {
      imageCache.delete(key);
      dropped = true;
    }
  }
  if (dropped) {
    version += 1;
    listeners.forEach((l) => l());
  }
}
