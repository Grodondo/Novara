import { invoke } from "@tauri-apps/api/core";
import { ask, open } from "@tauri-apps/plugin-dialog";
import { forgetImage } from "./imageCache";
import { t } from "../i18n";

export interface ScanEntry {
  name: string;
  is_dir: boolean;
  children: ScanEntry[];
}

export const fsApi = {
  scanTree: (root: string) => invoke<ScanEntry[]>("scan_tree", { root }),
  readText: (root: string, rel: string) => invoke<string | null>("read_text", { root, rel }),
  readMany: (root: string, rels: string[]) => invoke<(string | null)[]>("read_many", { root, rels }),
  writeText: (root: string, rel: string, content: string) => invoke<void>("write_text", { root, rel, content }),
  readBinary: (root: string, rel: string) => invoke<ArrayBuffer>("read_binary", { root, rel }),
  importFile: (root: string, rel: string, source: string) => invoke<void>("import_file", { root, rel, source }).finally(() => forgetImage(root, rel)),
  /** Saves bytes (a pasted picture, say) into the book. */
  writeBinary: (root: string, rel: string, bytes: Uint8Array) =>
    invoke<void>("write_binary", bytes, { headers: { root: encodeURIComponent(root), rel: encodeURIComponent(rel) } }).finally(() => forgetImage(root, rel)),
  makeDir: (root: string, rel: string) => invoke<void>("make_dir", { root, rel }),
  move: (root: string, from: string, to: string) =>
    invoke<void>("move_path", { root, from, to }).finally(() => {
      forgetImage(root, from);
      forgetImage(root, to);
    }),
  remove: (root: string, rel: string) => invoke<void>("remove_path", { root, rel }).finally(() => forgetImage(root, rel)),
  exists: (root: string, rel: string) => invoke<boolean>("path_exists", { root, rel }),
};

export async function pickFolder(title: string): Promise<string | null> {
  const result = await open({ directory: true, multiple: false, title });
  return typeof result === "string" ? result : null;
}

export async function pickImage(): Promise<string | null> {
  const result = await open({
    multiple: false,
    title: t("Choose an image"),
    filters: [{ name: t("Images"), extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg"] }],
  });
  return typeof result === "string" ? result : null;
}

export async function pickImportFile(): Promise<string | null> {
  const result = await open({
    multiple: false,
    title: t("Choose a file to import"),
    filters: [{ name: t("Documents"), extensions: ["docx", "epub", "md", "markdown", "txt", "html", "htm"] }],
  });
  return typeof result === "string" ? result : null;
}

export function confirmAction(message: string): Promise<boolean> {
  return ask(message, { title: t("Please confirm"), kind: "warning" });
}
