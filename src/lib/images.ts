import { fsApi } from "./api";

const cache = new Map<string, Promise<string>>();

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
};

/** Returns a blob URL for a project image. Image file names are unique, so caching is safe. */
export function loadImageUrl(root: string, rel: string): Promise<string> {
  const key = `${root}|${rel}`;
  let pending = cache.get(key);
  if (!pending) {
    const ext = rel.split(".").pop()?.toLowerCase() ?? "png";
    pending = fsApi
      .readBinary(root, rel)
      .then((buffer) => URL.createObjectURL(new Blob([buffer], { type: MIME[ext] ?? "image/png" })));
    pending.catch(() => cache.delete(key));
    cache.set(key, pending);
  }
  return pending;
}
