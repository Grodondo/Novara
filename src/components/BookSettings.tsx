import { useState } from "react";
import { formatReplacements, parseReplacements, type QuoteStyle } from "../lib/autocorrect";
import { EDITOR_FONTS } from "../lib/fonts";
import { languageOf, LANGUAGES } from "../lib/languages";
import { DEFAULT_VIEW, PAPERS, type PaperSize, type ViewSettings } from "../lib/paper";
import { useStore } from "../lib/store";
import { DEFAULT_TEXT_STYLE, type TextStyleSettings, type WritingSettings } from "../lib/types";
import { writingSettings } from "../lib/writing";
import { CommitField, Modal } from "./Modal";

const QUOTE_LABELS: Record<QuoteStyle | "auto", string> = {
  auto: "Follow the book language",
  curly: "“Curly” quotes",
  guillemets: "«Guillemets»",
  german: "„German“ quotes",
  straight: "Straight quotes (off)",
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
  const dictionary = useStore((s) => s.dictionary);
  const { updateMeta, openDialog, setDictionary } = useStore.getState();
  const [tab, setTab] = useState(initialTab);
  if (!meta) return null;

  const writing = writingSettings(meta);
  const setWriting = (patch: Partial<WritingSettings>) => updateMeta({ writing: { ...meta.writing, ...patch } });
  const language = languageOf(meta.language);
  const style = { ...DEFAULT_TEXT_STYLE, ...meta.textStyle };
  const setStyle = (patch: Partial<TextStyleSettings>) => updateMeta({ textStyle: { ...meta.textStyle, ...patch } });
  const view = { ...DEFAULT_VIEW, ...meta.view };
  const setView = (patch: Partial<ViewSettings>) => updateMeta({ view: { ...meta.view, ...patch } });

  return (
    <Modal title="Book settings" onClose={() => openDialog(null)}>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "details"} className={tab === "details" ? "on" : ""} onClick={() => setTab("details")}>
          Details
        </button>
        <button role="tab" aria-selected={tab === "style"} className={tab === "style" ? "on" : ""} onClick={() => setTab("style")}>
          Text style
        </button>
        <button role="tab" aria-selected={tab === "writing"} className={tab === "writing" ? "on" : ""} onClick={() => setTab("writing")}>
          Writing aids
        </button>
      </div>

      {tab === "style" && (
        <div className="form-grid">
          <p className="muted small">The default look of every document in this book, like “Normal text” in Google Docs. Anything you format by hand overrides it.</p>
          <div className="segmented">
            <button onClick={() => setStyle({ font: "source-sans", size: 11, lineHeight: 1.5, paragraphSpacing: 8, firstLineIndent: false })}>Document</button>
            <button onClick={() => setStyle({ font: "literata", size: 12, lineHeight: 1.6, paragraphSpacing: 0, firstLineIndent: true })}>Novel</button>
            <button onClick={() => setStyle({ ...DEFAULT_TEXT_STYLE })}>Default</button>
          </div>
          <label className="field">
            <span>Font</span>
            <select value={style.font} onChange={(e) => setStyle({ font: e.target.value })}>
              {EDITOR_FONTS.map((f) => (
                <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <div className="inline-row">
            <label className="inline-field">
              Size (pt)
              <input type="number" min={8} max={24} step={0.5} value={style.size} onChange={(e) => setStyle({ size: Number(e.target.value) || 12 })} />
            </label>
            <label className="inline-field">
              Line spacing
              <input type="number" min={1} max={3} step={0.05} value={style.lineHeight} onChange={(e) => setStyle({ lineHeight: Number(e.target.value) || 1.5 })} />
            </label>
            <label className="inline-field">
              Space after paragraph (pt)
              <input type="number" min={0} max={36} step={1} value={style.paragraphSpacing} onChange={(e) => setStyle({ paragraphSpacing: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <Toggle label="Indent the first line of each paragraph" hint="The usual look of a printed novel" checked={style.firstLineIndent} onChange={(firstLineIndent) => setStyle({ firstLineIndent })} />
          <Toggle label="Show the book as pages" hint="Like Google Docs. Turn off for one continuous page with no page breaks." checked={view.pages} onChange={(pages) => setView({ pages })} />
          <label className="field">
            <span>Page size</span>
            <select value={view.paper} disabled={!view.pages} onChange={(e) => setView({ paper: e.target.value as PaperSize })}>
              {(Object.keys(PAPERS) as PaperSize[]).map((p) => (
                <option key={p} value={p}>
                  {PAPERS[p].label}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">Exports (PDF, Word, EPUB) have their own typography, set in Export.</p>
        </div>
      )}

      {tab === "details" && (
        <div className="form-grid">
          <CommitField label="Title" value={meta.title} onCommit={(title) => updateMeta({ title: title.trim() || meta.title })} />
          <CommitField label="Subtitle" value={meta.subtitle ?? ""} onCommit={(subtitle) => updateMeta({ subtitle })} />
          <CommitField label="Author" value={meta.author} onCommit={(author) => updateMeta({ author })} />
          <label className="field">
            <span>Language</span>
            <select value={language.code} onChange={(e) => updateMeta({ language: e.target.value })}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <CommitField label="Copyright page" multiline rows={4} value={meta.copyright ?? ""} placeholder={"Copyright © 2026 Your Name.\n\nAll rights reserved."} onCommit={(copyright) => updateMeta({ copyright })} />
          <CommitField label="Dedication" multiline rows={2} value={meta.dedication ?? ""} placeholder="For …" onCommit={(dedication) => updateMeta({ dedication })} />
        </div>
      )}

      {tab === "writing" && (
        <div className="form-grid">
          <Toggle label="Check spelling as I write" hint={`Uses the built-in ${language.label} dictionary. Character names are never flagged.`} checked={writing.spellcheck} onChange={(spellcheck) => setWriting({ spellcheck })} />
          <Toggle label="Autocorrect" hint="Fixes quotes, dashes and typos as you type. Press Backspace right after a correction to undo it." checked={writing.autocorrect} onChange={(autocorrect) => setWriting({ autocorrect })} />

          <fieldset className="subsettings" disabled={!writing.autocorrect}>
            <label className="field">
              <span>Quotation marks</span>
              <select value={writing.quotes} onChange={(e) => setWriting({ quotes: e.target.value as WritingSettings["quotes"] })}>
                {(Object.keys(QUOTE_LABELS) as (keyof typeof QUOTE_LABELS)[]).map((q) => (
                  <option key={q} value={q}>
                    {QUOTE_LABELS[q]}
                  </option>
                ))}
              </select>
            </label>
            <Toggle label="Dashes" hint="Two hyphens (--) become an em dash (—)" checked={writing.dashes} onChange={(dashes) => setWriting({ dashes })} />
            <Toggle label="Ellipsis" hint="Three dots become …" checked={writing.ellipsis} onChange={(ellipsis) => setWriting({ ellipsis })} />
            <Toggle label="Capitalize sentences" hint={`Not after a closing quote, so “Where?” he asked stays as written`} checked={writing.capitalize} onChange={(capitalize) => setWriting({ capitalize })} />
            <Toggle label="Collapse double spaces" checked={writing.doubleSpace} onChange={(doubleSpace) => setWriting({ doubleSpace })} />
            <Toggle label="Fix TWo INitial CApitals" checked={writing.initialCaps} onChange={(initialCaps) => setWriting({ initialCaps })} />
            <CommitField
              label="Your own corrections (one per line: typo = correction)"
              multiline
              rows={5}
              value={formatReplacements(writing.replacements)}
              placeholder={"teh = the\nalot = a lot"}
              onCommit={(text) => setWriting({ replacements: parseReplacements(text) })}
            />
            <p className="muted small">
              {Object.keys(language.replacements).length} common {language.label} corrections are built in. Yours take priority.
            </p>
          </fieldset>

          <CommitField
            label="This book's dictionary (one word per line)"
            multiline
            rows={5}
            value={dictionary.join("\n")}
            placeholder="Words you add from the right-click menu appear here"
            onCommit={(text) => setDictionary(text.split(/\r?\n/))}
          />
        </div>
      )}
    </Modal>
  );
}
