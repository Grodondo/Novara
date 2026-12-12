import { fsApi } from "./api";
import { loadImageUrl } from "./images";
import { extensionOf } from "./tree";
import { t } from "../i18n";

/** Longest side kept for a cover: sharp on a big shelf, small enough to load a whole library quickly. */
const MAX_SIDE = 1600;

/** The size to scale a picture down to so its longest side is at most `max`. Never scales up. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

function decode(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t("That picture could not be read.")));
    img.src = url;
  });
}

const coverName = (ext: string) => `.cover-${Date.now().toString(36)}.${ext}`;

/**
 * Copies a picture from the computer into the book as its cover (scaled down, saved as a hidden file in the book folder).
 * The previous cover file is deleted. Returns the new file name.
 */
export async function importCover(root: string, source: string, previous?: string): Promise<string> {
  const ext = extensionOf(source);
  if (ext === "svg") {
    const name = coverName("svg");
    await fsApi.importFile(root, name, source);
    if (previous) await fsApi.remove(root, previous).catch(() => undefined);
    return name;
  }
  const temp = `.cover-source.${ext || "png"}`;
  await fsApi.importFile(root, temp, source);
  try {
    const bytes = await fsApi.readBinary(root, temp);
    const url = URL.createObjectURL(new Blob([bytes]));
    try {
      const img = await decode(url);
      const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error(t("That picture could not be saved as a cover."));
      const name = coverName("jpg");
      await fsApi.writeBinary(root, name, new Uint8Array(await blob.arrayBuffer()));
      if (previous) await fsApi.remove(root, previous).catch(() => undefined);
      return name;
    } finally {
      URL.revokeObjectURL(url);
    }
  } finally {
    await fsApi.remove(root, temp).catch(() => undefined);
  }
}

export const removeCover = (root: string, file: string) => fsApi.remove(root, file).catch(() => undefined);

/** A displayable URL for a book's cover file, or null when it can't be read. */
export const coverUrl = (root: string, file: string) => loadImageUrl(root, file).catch(() => null);
