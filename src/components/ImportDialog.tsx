import { FileUp } from "lucide-react";
import { useState } from "react";
import { pickImportFile } from "../lib/api";
import { useStore } from "../lib/store";
import { Modal } from "./Modal";
import { t } from "../i18n";

/** Bringing in a manuscript written elsewhere: Word, EPUB, Markdown, plain text or HTML. */
export function ImportDialog() {
  const { openDialog, importFile } = useStore.getState();
  const [split, setSplit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    const source = await pickImportFile();
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      await importFile(source, split);
      openDialog(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t("Import a manuscript")} onClose={() => openDialog(null)}>
      <div className="form-grid">
        <p className="muted small">
          {t("Word (.docx), EPUB, Markdown, plain text and HTML files can be imported. Headings, bold, italics, lists and quotes come across; pictures inside a Word file or EPUB do not (add them again with Insert → Image). The file itself is not changed.")}</p>
        <label className="toggle">
          <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />
          <span>
            {t("One page per chapter")} <small>{t("Cut the file at its top-level headings (Heading 1), and use each heading as the page's name")}</small>
          </span>
        </label>
        <div className="welcome-form-actions">
          <button className="primary" disabled={busy} onClick={() => void choose()}>
            <FileUp size={15} /> {busy ? t("Importing…") : t("Choose a file…")}
          </button>
          <button onClick={() => openDialog(null)}>{t("Cancel")}</button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    </Modal>
  );
}
