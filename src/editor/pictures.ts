import type { Editor } from "@tiptap/core";
import { pickImage, fsApi } from "../lib/api";
import { useStore } from "../lib/store";
import { extensionOf, sanitizeName } from "../lib/tree";
import { t } from "../i18n";

const ASSETS = ".assets";
const KNOWN = ["png", "jpg", "jpeg", "gif", "webp", "svg"];

/** A file name in the book's hidden .assets folder that nothing else uses yet. */
async function freeName(root: string, base: string, ext: string): Promise<string> {
  const clean = sanitizeName(base) || t("Picture");
  let name = `${clean}.${ext}`;
  for (let n = 2; await fsApi.exists(root, `${ASSETS}/${name}`); n++) name = `${clean} ${n}.${ext}`;
  return `${ASSETS}/${name}`;
}

/** Copies a picture chosen on the computer into the book. Returns its path inside the book. */
export async function importPicture(source: string): Promise<string | null> {
  const root = useStore.getState().root;
  if (!root) return null;
  const file = source.split(/[\\/]/).pop() ?? "Picture.png";
  const ext = extensionOf(file);
  const rel = await freeName(root, file.replace(/\.[^.]+$/, ""), KNOWN.includes(ext) ? ext : "png");
  await fsApi.importFile(root, rel, source);
  return rel;
}

/** Saves a pasted picture (raw bytes) into the book. Returns its path inside the book. */
export async function savePastedPicture(bytes: Uint8Array, mime: string): Promise<string | null> {
  const root = useStore.getState().root;
  if (!root) return null;
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/svg+xml" ? "svg" : (mime.split("/")[1] ?? "png");
  const rel = await freeName(root, t("Pasted picture"), KNOWN.includes(ext) ? ext : "png");
  await fsApi.writeBinary(root, rel, bytes);
  return rel;
}

/** Insert → Image: pick a file and put it where the cursor is. */
export async function insertPickedPicture(editor: Editor) {
  const source = await pickImage();
  if (!source) return;
  const asset = await importPicture(source);
  if (asset) editor.chain().focus().insertBookImage({ asset }).run();
}
