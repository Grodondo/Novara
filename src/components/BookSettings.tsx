import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { pickImage } from "../lib/api";
import { formatReplacements, parseReplacements, type QuoteStyle } from "../lib/autocorrect";
import { importCover, removeCover } from "../lib/cover";
import { EDITOR_FONTS, FONT_GROUPS } from "../lib/fonts";
import { languageOf, LANGUAGES } from "../lib/languages";
import { COVER_COLORS, coverColor } from "../lib/library";
import { DEFAULT_VIEW, PAPERS, type PaperSize, type ViewSettings } from "../lib/paper";
import { useStore } from "../lib/store";
import { DEFAULT_TEXT_STYLE, type BookCoverSettings, type TextStyleSettings, type WritingSettings } from "../lib/types";
import { writingSettings } from "../lib/writing";
import { BookCover, useCoverUrl } from "./BookCover";
import { CommitField, Modal } from "./Modal";
import { t } from "../i18n";

const QUOTE_LABELS: Record<QuoteStyle | "auto", string> = {
  auto: t("Follow the book language"),
  curly: t("“Curly” quotes"),
  guillemets: "«Guillemets»",
  german: "„German“ quotes",
  straight: t("Straight quotes (off)"),
};

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`toggle${disabled ? " disabled" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

export function BookSettings({ tab: initialTab }: { tab: "details" | "writing" | "style" }) {
  const meta = useStore((s) => s.meta);
  const root = useStore((s) => s.root);
  const dictionary = useStore((s) => s.dictionary);
  const { updateMeta, openDialog, setDictionary } = useStore.getState();
  const [tab, setTab] = useState(initialTab);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const coverArt = useCoverUrl(root, meta?.cover?.file);
  if (!meta) return null;

  const chooseCover = async () => {
    const source = await pickImage();
    if (!source || !root) return;
    setCoverBusy(true);
    setCoverError(null);
    try {
      const file = await importCover(root, source, meta.cover?.file);
      updateMeta({ cover: { file, text: meta.cover?.text ?? "bottom" } });
    } catch (e) {
      setCoverError(e instanceof Error ? e.message : String(e));
    } finally {
      setCoverBusy(false);
    }
  };
  const dropCover = async () => {
    if (!root || !meta.cover) return;
    await removeCover(root, meta.cover.file);
    updateMeta({ cover: undefined });
  };

  const writing = writingSettings(meta);
  const setWriting = (patch: Partial<WritingSettings>) => updateMeta({ writing: { ...meta.writing, ...patch } });
  const language = languageOf(meta.language);
  const style = { ...DEFAULT_TEXT_STYLE, ...meta.textStyle };
  const setStyle = (patch: Partial<TextStyleSettings>) => updateMeta({ textStyle: { ...meta.textStyle, ...patch } });
  const view = { ...DEFAULT_VIEW, ...meta.view };
  const setView = (patch: Partial<ViewSettings>) => updateMeta({ view: { ...meta.view, ...patch } });

  return (
    <Modal title={t("Book settings")} onClose={() => openDialog(null)}>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "details"} className={tab === "details" ? "on" : ""} onClick={() => setTab("details")}>
          {t("Details")}</button>
        <button role="tab" aria-selected={tab === "style"} className={tab === "style" ? "on" : ""} onClick={() => setTab("style")}>
          {t("Text style")}</button>
        <button role="tab" aria-selected={tab === "writing"} className={tab === "writing" ? "on" : ""} onClick={() => setTab("writing")}>
          {t("Writing aids")}</button>
      </div>

      {tab === "style" && (
        <div className="form-grid">
          <p className="muted small">{t("The default look of every document in this book, like “Normal text” in Google Docs. Anything you format by hand overrides it.")}</p>
          <div className="segmented">
            <button onClick={() => setStyle({ font: "source-sans", size: 11, lineHeight: 1.5, paragraphSpacing: 8, firstLineIndent: false })}>{t("Document")}</button>
            <button onClick={() => setStyle({ font: "literata", size: 12, lineHeight: 1.6, paragraphSpacing: 0, firstLineIndent: true })}>{t("Novel")}</button>
            <button onClick={() => setStyle({ ...DEFAULT_TEXT_STYLE })}>{t("Default")}</button>
          </div>
          <label className="field">
            <span>{t("Font")}</span>
            <select value={style.font} onChange={(e) => setStyle({ font: e.target.value })}>
              {FONT_GROUPS.map((group) => (
                <optgroup key={group} label={t(group)}>
                  {EDITOR_FONTS.filter((f) => f.group === group).map((f) => (
                    <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="inline-row">
            <label className="inline-field">
              {t("Size (pt)")} <input type="number" min={8} max={24} step={0.5} value={style.size} onChange={(e) => setStyle({ size: Number(e.target.value) || 12 })} />
            </label>
            <label className="inline-field">
              {t("Line spacing")} <input type="number" min={1} max={3} step={0.05} value={style.lineHeight} onChange={(e) => setStyle({ lineHeight: Number(e.target.value) || 1.5 })} />
            </label>
            <label className="inline-field">
              {t("Space after paragraph (pt)")} <input type="number" min={0} max={36} step={1} value={style.paragraphSpacing} onChange={(e) => setStyle({ paragraphSpacing: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <Toggle label={t("Indent the first line of each paragraph")} hint={t("The usual look of a printed novel")} checked={style.firstLineIndent} onChange={(firstLineIndent) => setStyle({ firstLineIndent })} />
          <Toggle label={t("Show the book as pages")} hint={t("Like Google Docs. Turn off for one continuous page with no page breaks.")} checked={view.pages} onChange={(pages) => setView({ pages })} />
          <label className="field">
            <span>{t("Page size")}</span>
            <select value={view.paper} disabled={!view.pages} onChange={(e) => setView({ paper: e.target.value as PaperSize })}>
              {(Object.keys(PAPERS) as PaperSize[]).map((p) => (
                <option key={p} value={p}>
                  {PAPERS[p].label}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">{t("Exports (PDF, Word, EPUB) have their own typography, set in Export.")}</p>
        </div>
      )}

      {tab === "details" && (
        <div className="form-grid">
          <div className="field">
            <span>{t("Cover")}</span>
            <div className="cover-editor">
              <BookCover title={meta.title} author={meta.author} art={coverArt} text={meta.cover?.text} color={meta.coverColor ?? coverColor(meta.title)} />
              <div className="cover-controls">
                <p className="muted small">{t("Shown on your bookshelf, and the face of the book if you share it. Any picture works; it is cropped to the shape of a book cover.")}</p>
                <div className="welcome-row">
                  <button disabled={coverBusy} onClick={() => void chooseCover()}>
                    <ImagePlus size={15} /> {meta.cover ? t("Change cover…") : t("Choose a cover…")}
                  </button>
                  {meta.cover && (
                    <button disabled={coverBusy} onClick={() => void dropCover()}>
                      {t("Remove")}</button>
                  )}
                </div>
                {meta.cover && (
                  <label className="field">
                    <span>{t("Title and author on the cover")}</span>
                    <select value={meta.cover.text} onChange={(e) => updateMeta({ cover: { ...meta.cover!, text: e.target.value as BookCoverSettings["text"] } })}>
                      <option value="bottom">{t("At the bottom")}</option>
                      <option value="top">{t("At the top")}</option>
                      <option value="center">{t("In the middle")}</option>
                      <option value="none">{t("Not shown (my picture already has them)")}</option>
                    </select>
                  </label>
                )}
                {!meta.cover && (
                  <div className="nb-colors" role="radiogroup" aria-label={t("Cover colour")}>
                    {COVER_COLORS.map((c) => (
                      <button type="button" key={c} role="radio" aria-checked={(meta.coverColor ?? coverColor(meta.title)) === c} className={(meta.coverColor ?? coverColor(meta.title)) === c ? "on" : ""} style={{ background: c }} onClick={() => updateMeta({ coverColor: c })} title={t("Cover colour")} aria-label={t("Cover colour {c}", { c })} />
                    ))}
                  </div>
                )}
                {coverError && <p className="error">{coverError}</p>}
              </div>
            </div>
          </div>
          <CommitField label={t("Title")} value={meta.title} onCommit={(title) => updateMeta({ title: title.trim() || meta.title })} />
          <CommitField label={t("Subtitle")} value={meta.subtitle ?? ""} onCommit={(subtitle) => updateMeta({ subtitle })} />
          <CommitField label={t("Author")} value={meta.author} onCommit={(author) => updateMeta({ author })} />
          <label className="field">
            <span>{t("Language")}</span>
            <select value={language.code} onChange={(e) => updateMeta({ language: e.target.value })}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <CommitField label={t("Copyright page")} multiline rows={4} value={meta.copyright ?? ""} placeholder={"Copyright © 2026 Your Name.\n\nAll rights reserved."} onCommit={(copyright) => updateMeta({ copyright })} />
          <CommitField label={t("Dedication")} multiline rows={2} value={meta.dedication ?? ""} placeholder={t("For …")} onCommit={(dedication) => updateMeta({ dedication })} />
        </div>
      )}

      {tab === "writing" && (
        <div className="form-grid">
          <label className="field">
            <span>{t("When you open a scene")}</span>
            <select value={writing.resume} onChange={(e) => setWriting({ resume: e.target.value as WritingSettings["resume"] })}>
              <option value="last">{t("Go back to where I left off")}</option>
              <option value="top">{t("Always start at the top")}</option>
            </select>
          </label>
          <label className="field">
            <span>{t("Character names in the text")}</span>
            <select value={writing.names} onChange={(e) => setWriting({ names: e.target.value as WritingSettings["names"] })}>
              <option value="color">{t("Coloured letters")}</option>
              <option value="soft">{t("Coloured letters, toned down")}</option>
              <option value="background">{t("Coloured background")}</option>
              <option value="underline">{t("Coloured underline")}</option>
              <option value="underline-plain">{t("Plain underline")}</option>
              <option value="none">{t("Not highlighted")}</option>
            </select>
          </label>
          <Toggle label={t("Check spelling as I write")} hint={t("Uses the built-in {language} dictionary. Character names are never flagged.", { language: language.label })} checked={writing.spellcheck} onChange={(spellcheck) => setWriting({ spellcheck })} />
          <Toggle label={t("Autocorrect")} hint={t("Fixes quotes, dashes and typos as you type. Press Backspace right after a correction to undo it.")} checked={writing.autocorrect} onChange={(autocorrect) => setWriting({ autocorrect })} />

          <fieldset className="subsettings" disabled={!writing.autocorrect}>
            <label className="field">
              <span>{t("Quotation marks")}</span>
              <select value={writing.quotes} onChange={(e) => setWriting({ quotes: e.target.value as WritingSettings["quotes"] })}>
                {(Object.keys(QUOTE_LABELS) as (keyof typeof QUOTE_LABELS)[]).map((q) => (
                  <option key={q} value={q}>
                    {QUOTE_LABELS[q]}
                  </option>
                ))}
              </select>
            </label>
            <Toggle label={t("Dashes")} hint={t("Two hyphens (--) become an em dash (—)")} checked={writing.dashes} onChange={(dashes) => setWriting({ dashes })} />
            <Toggle label={t("Ellipsis")} hint={t("Three dots become …")} checked={writing.ellipsis} onChange={(ellipsis) => setWriting({ ellipsis })} />
            <Toggle label={t("Capitalize sentences")} hint={t("Not after a closing quote, so “Where?” he asked stays as written")} checked={writing.capitalize} onChange={(capitalize) => setWriting({ capitalize })} />
            <Toggle label={t("Collapse double spaces")} checked={writing.doubleSpace} onChange={(doubleSpace) => setWriting({ doubleSpace })} />
            <Toggle label={t("Fix TWo INitial CApitals")} checked={writing.initialCaps} onChange={(initialCaps) => setWriting({ initialCaps })} />
            <CommitField
              label={t("Your own corrections (one per line: typo = correction)")}
              multiline
              rows={5}
              value={formatReplacements(writing.replacements)}
              placeholder={"teh = the\nalot = a lot"}
              onCommit={(text) => setWriting({ replacements: parseReplacements(text) })}
            />
            <p className="muted small">
              {t("{n} common {language} corrections are built in. Yours take priority.", { n: Object.keys(language.replacements).length, language: language.label })}
            </p>
          </fieldset>

          <CommitField
            label={t("This book's dictionary (one word per line)")}
            multiline
            rows={5}
            value={dictionary.join("\n")}
            placeholder={t("Words you add from the right-click menu appear here")}
            onCommit={(text) => setDictionary(text.split(/\r?\n/))}
          />
        </div>
      )}
    </Modal>
  );
}
