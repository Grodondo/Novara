import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { fsApi } from "../lib/api";
import { useStore } from "../lib/store";
import { sanitizeName } from "../lib/tree";
import { assetsOf, type Book } from "./ir";
import { toHtml } from "./html";
import { loadExportImages } from "./images";
import type { ExportFormat } from "./options";
import { toMarkdown, toPlainText } from "./text";
import { toTypst } from "./typst";
import { t } from "../i18n";

export const FORMATS: Record<ExportFormat, { label: string; ext: string; note: string }> = {
  pdf: { label: "PDF", ext: "pdf", note: t("Typeset book, ready to print or share") },
  docx: { label: t("Word"), ext: "docx", note: t("Editable .docx with real styles and headings") },
  epub: { label: "EPUB", ext: "epub", note: t("E-book for Kindle apps, Apple Books, Kobo") },
  html: { label: "HTML", ext: "html", note: t("One web page with a table of contents") },
  md: { label: "Markdown", ext: "md", note: t("Plain Markdown text") },
  txt: { label: t("Plain text"), ext: "txt", note: t("Text only, no formatting") },
};

const encoder = new TextEncoder();

/** Typesets the book into the bytes of the chosen format. */
export async function renderExport(book: Book): Promise<Uint8Array> {
  const root = useStore.getState().root ?? "";
  const assets = [...new Set([...assetsOf(book.body), ...(book.cover ? [book.cover] : [])])];
  switch (book.settings.format) {
    case "pdf": {
      // The typesetter reads the pictures straight from the book folder; only the ones that exist are used.
      const present: string[] = [];
      for (const asset of assets) if (await fsApi.exists(root, asset).catch(() => false)) present.push(asset);
      return new Uint8Array(await invoke<ArrayBuffer>("compile_pdf", { source: toTypst(book, new Set(present)), root, images: present }));
    }
    case "docx":
      return (await import("./docx")).toDocx({ ...book, images: await loadExportImages(root, assets) });
    case "epub":
      return (await import("./epub")).toEpub({ ...book, images: await loadExportImages(root, assets) });
    case "html":
      return encoder.encode(toHtml({ ...book, images: await loadExportImages(root, assets) }));
    case "md":
      return encoder.encode(toMarkdown(book));
    case "txt":
      return encoder.encode(toPlainText(book));
  }
}

/** Asks where to save and writes the file. Returns the chosen path, or null if cancelled. */
export async function saveExport(bytes: Uint8Array, format: ExportFormat, title: string): Promise<string | null> {
  const { label, ext } = FORMATS[format];
  const path = await save({
    title: `Export ${label}`,
    defaultPath: `${sanitizeName(title) || "Book"}.${ext}`,
    filters: [{ name: label, extensions: [ext] }],
  });
  if (!path) return null;
  await invoke("write_export", bytes, { headers: { path: encodeURIComponent(path) } });
  return path;
}
