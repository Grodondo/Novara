import { useEffect, useMemo, useRef, useState } from "react";
import { compileBook, isExcluded } from "../export/compile";
import { FORMATS, renderExport, saveExport } from "../export";
import {
  DEFAULT_EXPORT,
  FONTS,
  PAGE_SIZES,
  PRESETS,
  withPreset,
  type ExportFormat,
  type ExportSettings,
  type MarginLevel,
  type PageSize,
  type PresetId,
} from "../export/options";
import { parseMap } from "../lib/boards";
import { useStore } from "../lib/store";
import { childrenOf, collect, joinPath, parentOf } from "../lib/tree";
import type { TreeNode } from "../lib/types";
import { exportQuoteStyle } from "../lib/writing";
import { Modal } from "./Modal";

function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`check-row${disabled ? " disabled" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function IncludeTree({ nodes, depth, excluded, toggle }: { nodes: TreeNode[]; depth: number; excluded: string[]; toggle: (path: string) => void }) {
  return (
    <ul className="include-tree">
      {nodes
        .filter((n) => n.kind !== "character")
        .map((node) => {
          const off = isExcluded(node.path, excluded);
          const parentOff = excluded.some((e) => node.path.startsWith(`${e}/`));
          return (
            <li key={node.path}>
              <label className={`check-row${parentOff ? " disabled" : ""}`} style={{ paddingLeft: depth * 16 }}>
                <input type="checkbox" checked={!off} disabled={parentOff} onChange={() => toggle(node.path)} />
                <span className={node.kind === "folder" ? "strong" : ""}>{node.title}</span>
              </label>
              {node.kind === "folder" && node.children && <IncludeTree nodes={node.children} depth={depth + 1} excluded={excluded} toggle={toggle} />}
            </li>
          );
        })}
    </ul>
  );
}

export function ExportDialog() {
  const meta = useStore((s) => s.meta);
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const boards = useStore((s) => s.boards);
  const { updateMeta, openDialog, notify } = useStore.getState();

  const [settings, setSettings] = useState<ExportSettings>(() => ({ ...DEFAULT_EXPORT, ...meta?.export }));
  const [busy, setBusy] = useState<"preview" | "export" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  // Remember the choices with the book (not on first render, which changes nothing).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = setTimeout(() => updateMeta({ export: settings }), 400);
    return () => clearTimeout(timer);
  }, [settings, updateMeta]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const book = useMemo(
    () => {
      if (!meta) return null;
      const maps = collect(tree, "map").flatMap((node) => {
        const image = parseMap(boards[node.path]).image;
        const folder = parentOf(node.path);
        return image ? [{ title: folder.split("/").pop() ?? node.title, asset: joinPath(folder, image) }] : [];
      });
      return compileBook({ tree, docs, meta, settings, quotes: exportQuoteStyle(meta), extras: { cover: meta.cover?.file, maps } });
    },
    [tree, docs, boards, meta, settings],
  );
  if (!meta || !book) return null;

  const set = (patch: Partial<ExportSettings>) => setSettings((s) => ({ ...s, ...patch, preset: "custom" }));
  const format = settings.format;
  const paged = format === "pdf" || format === "docx";
  const styled = paged || format === "epub" || format === "html";
  const chapters = book.body.filter((i) => i.k === "heading" && i.level === 1).length;
  const pages = Math.max(1, Math.round(book.wordCount / (settings.fontSize <= 10.5 ? 330 : settings.lineSpacing >= 2 ? 250 : 290)));

  const run = async (mode: "preview" | "export") => {
    setBusy(mode);
    setError(null);
    try {
      const bytes = await renderExport(book);
      if (mode === "preview") {
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
        urlRef.current = url;
        setPreviewUrl(url);
      } else {
        const path = await saveExport(bytes, format, meta.title);
        if (path) {
          notify(`Exported to ${path}`);
          openDialog(null);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleExcluded = (path: string) =>
    setSettings((s) => ({ ...s, excluded: s.excluded.includes(path) ? s.excluded.filter((p) => p !== path) : [...s.excluded, path] }));

  return (
    <Modal
      title="Export your book"
      wide
      onClose={() => openDialog(null)}
      footer={
        <>
          <span className="modal-footer-note">
            {book.wordCount.toLocaleString()} words · {chapters} chapter{chapters === 1 ? "" : "s"}
            {paged && ` · about ${pages} page${pages === 1 ? "" : "s"}`}
          </span>
          {format === "pdf" && (
            <button disabled={busy !== null} onClick={() => void run("preview")}>
              {busy === "preview" ? "Typesetting…" : "Preview"}
            </button>
          )}
          <button className="primary" disabled={busy !== null || book.body.length === 0} onClick={() => void run("export")}>
            {busy === "export" ? "Exporting…" : `Export ${FORMATS[format].label}…`}
          </button>
        </>
      }
    >
      <div className="export-layout">
        <div className="export-options">
          <section>
            <h3>Format</h3>
            <div className="segmented">
              {(Object.keys(FORMATS) as ExportFormat[]).map((f) => (
                <button key={f} className={f === format ? "on" : ""} onClick={() => setSettings((s) => ({ ...s, format: f }))}>
                  {FORMATS[f].label}
                </button>
              ))}
            </div>
            <p className="muted small">{FORMATS[format].note}</p>
            {format === "docx" && settings.toc && <p className="muted small">Word will ask to update the table of contents when you open the file.</p>}
          </section>

          {styled && (
            <section>
              <h3>Style</h3>
              <div className="preset-grid">
                {(Object.keys(PRESETS) as PresetId[])
                  .filter((p) => (paged ? p !== "ebook" : p === "ebook"))
                  .map((p) => (
                    <button key={p} className={`preset${settings.preset === p ? " on" : ""}`} onClick={() => setSettings((s) => withPreset(s, p))}>
                      <strong>{PRESETS[p].label}</strong>
                      <small>{PRESETS[p].note}</small>
                    </button>
                  ))}
              </div>
            </section>
          )}

          <section>
            <h3>Front matter</h3>
            <Check label="Cover picture" checked={settings.cover} onChange={(cover) => set({ cover })} disabled={!meta?.cover} />
            <Check label="Title page" checked={settings.titlePage} onChange={(titlePage) => set({ titlePage })} />
            <Check label="Copyright page" checked={settings.copyrightPage} onChange={(copyrightPage) => set({ copyrightPage })} />
            <Check label="Dedication" checked={settings.dedication} onChange={(dedication) => set({ dedication })} />
            <Check label="Table of contents" checked={settings.toc} onChange={(toc) => set({ toc })} />
            <Check label="Maps at the end" checked={settings.maps} onChange={(maps) => set({ maps })} />
            <p className="muted small">Edit the title, author and copyright text in Book settings.</p>
          </section>

          <section>
            <h3>Chapters and scenes</h3>
            <Check label="Number chapters" checked={settings.numberChapters} onChange={(numberChapters) => set({ numberChapters })} />
            {settings.numberChapters && (
              <label className="inline-field">
                Label
                <input value={settings.chapterLabel} onChange={(e) => set({ chapterLabel: e.target.value })} />
              </label>
            )}
            <label className="inline-field">
              Scene break
              <input value={settings.sceneBreak} onChange={(e) => set({ sceneBreak: e.target.value })} />
            </label>
            <Check label="Show scene titles" checked={settings.sceneTitles} onChange={(sceneTitles) => set({ sceneTitles })} />
            <Check label="Start each chapter on a new page" checked={settings.chapterNewPage} onChange={(chapterNewPage) => set({ chapterNewPage })} />
            <Check label="Curly quotes (smart quotes)" checked={settings.smartQuotes} onChange={(smartQuotes) => set({ smartQuotes })} />
          </section>

          {paged && (
            <section>
              <h3>Page layout</h3>
              <label className="inline-field">
                Page size
                <select value={settings.pageSize} onChange={(e) => set({ pageSize: e.target.value as PageSize })}>
                  {(Object.keys(PAGE_SIZES) as PageSize[]).map((p) => (
                    <option key={p} value={p}>
                      {PAGE_SIZES[p].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-field">
                Font
                <select value={settings.font} onChange={(e) => set({ font: e.target.value })}>
                  {FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="inline-row">
                <label className="inline-field">
                  Size (pt)
                  <input type="number" min={8} max={16} step={0.5} value={settings.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) || 11 })} />
                </label>
                <label className="inline-field">
                  Line spacing
                  <input type="number" min={1} max={2.5} step={0.05} value={settings.lineSpacing} onChange={(e) => set({ lineSpacing: Number(e.target.value) || 1.2 })} />
                </label>
                <label className="inline-field">
                  Margins
                  <select value={settings.margins} onChange={(e) => set({ margins: e.target.value as MarginLevel })}>
                    <option value="narrow">Narrow</option>
                    <option value="normal">Normal</option>
                    <option value="wide">Wide</option>
                  </select>
                </label>
              </div>
              <Check label="Justify text" checked={settings.justify} onChange={(justify) => set({ justify })} />
              <Check label="Indent first lines" checked={settings.indent} onChange={(indent) => set({ indent })} />
              <Check label="Page numbers" checked={settings.pageNumbers} onChange={(pageNumbers) => set({ pageNumbers })} />
              <Check label="Running header (title and author)" checked={settings.runningHeader} onChange={(runningHeader) => set({ runningHeader })} />
            </section>
          )}

          <section>
            <h3>Include</h3>
            <p className="muted small">Untick drafts or notes to leave them out.</p>
            <IncludeTree nodes={childrenOf(tree, "Manuscript")} depth={0} excluded={settings.excluded} toggle={toggleExcluded} />
          </section>
        </div>

        <div className="export-preview">
          {format === "pdf" && previewUrl ? (
            <iframe title="PDF preview" src={previewUrl} />
          ) : (
            <div className="preview-empty">
              <p className="eyebrow">{FORMATS[format].label}</p>
              <p>
                {format === "pdf"
                  ? "Press Preview to typeset the book and see it here before exporting."
                  : "Your manuscript, front matter and chapters are compiled from the Manuscript section, in the order you see in the sidebar."}
              </p>
              {book.body.length === 0 && <p className="error">There is nothing to export yet. Write something in the Manuscript section first.</p>}
            </div>
          )}
          {error && <p className="error export-error">{error}</p>}
        </div>
      </div>
    </Modal>
  );
}
