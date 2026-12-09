import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { sanitizeName } from "../lib/tree";
import type { Book } from "./ir";
import { toHtml } from "./html";
import type { ExportFormat } from "./options";
import { toMarkdown, toPlainText } from "./text";
import { toTypst } from "./typst";

export const FORMATS: Record<ExportFormat, { label: string; ext: string; note: string }> = {
  pdf: { label: "PDF", ext: "pdf", note: "Typeset book, ready to print or share" },
  docx: { label: "Word", ext: "docx", note: "Editable .docx with real styles and headings" },
  epub: { label: "EPUB", ext: "epub", note: "E-book for Kindle apps, Apple Books, Kobo" },
  html: { label: "HTML", ext: "html", note: "One web page with a table of contents" },
  md: { label: "Markdown", ext: "md", note: "Plain Markdown text" },
  txt: { label: "Plain text", ext: "txt", note: "Text only, no formatting" },
};

const encoder = new TextEncoder();

/** Typesets the book into the bytes of the chosen format. */
export async function renderExport(book: Book): Promise<Uint8Array> {
  switch (book.settings.format) {
    case "pdf":
      return new Uint8Array(await invoke<ArrayBuffer>("compile_pdf", { source: toTypst(book) }));
    case "docx":
      return (await import("./docx")).toDocx(book);
    case "epub":
      return (await import("./epub")).toEpub(book);
    case "html":
      return encoder.encode(toHtml(book));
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
