import { fsApi } from "../lib/api";
import { extensionOf } from "../lib/tree";
import type { ExportImage } from "./ir";
import { t } from "../i18n";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
const MAX_EDGE = 2400;

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t("The picture could not be read.")));
    };
    img.src = url;
  });
}

/**
 * Turns a picture from the book into something Word, EPUB and HTML can all embed: PNG, JPEG and GIF are
 * kept as they are, anything else (SVG, WebP) is drawn onto a canvas and saved as PNG.
 */
export async function prepareImage(bytes: Uint8Array, ext: string): Promise<ExportImage> {
  const kind = ext === "jpeg" ? "jpg" : ext;
  const img = await loadImage(new Blob([bytes.slice()], { type: MIME[ext] ?? "image/png" }));
  const width = img.naturalWidth || 800;
  const height = img.naturalHeight || 600;
  if (kind === "png" || kind === "jpg" || kind === "gif") return { data: bytes, ext: kind, width, height };

  // Vector pictures are drawn at twice their size so they stay sharp in print.
  const scale = Math.min(kind === "svg" ? 2 : 1, MAX_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error(t("The picture could not be converted."));
  return { data: new Uint8Array(await blob.arrayBuffer()), ext: "png", width: canvas.width, height: canvas.height };
}

/** Reads and prepares each picture. One that can't be read is left out, so a missing file never stops an export. */
export async function loadExportImages(root: string, assets: string[]): Promise<Record<string, ExportImage>> {
  const out: Record<string, ExportImage> = {};
  for (const asset of assets) {
    try {
      out[asset] = await prepareImage(new Uint8Array(await fsApi.readBinary(root, asset)), extensionOf(asset));
    } catch {
      /* skipped */
    }
  }
  return out;
}
