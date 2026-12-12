import { FolderOpen, ImageIcon } from "lucide-react";
import { useState } from "react";
import { pickFolder } from "../lib/api";
import { LANGUAGES, systemLanguageCode } from "../lib/languages";
import { COVER_COLORS, coverColor } from "../lib/library";
import { STRUCTURES, structureOf, type NewBookOptions, type Structure } from "../lib/newBook";
import { BookCover } from "./BookCover";
import { Modal } from "./Modal";
import { t } from "../i18n";

const PARENT_KEY = "last-book-parent";

/** Setting up a new book: what it is called, how it begins, what it looks like on the shelf, and how you want to work. */
export function NewBookDialog({ busy, onCreate, onClose }: { busy: boolean; onCreate: (parent: string, title: string, author: string, language: string, options: NewBookOptions) => void; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [author, setAuthor] = useState(() => localStorage.getItem("last-author") ?? "");
  const [language, setLanguage] = useState(systemLanguageCode);
  const [structure, setStructure] = useState<Structure>("novel");
  const [color, setColor] = useState<string | null>(null);
  const [daily, setDaily] = useState("");
  const [total, setTotal] = useState("");
  const [spellcheck, setSpellcheck] = useState(true);
  const [autocorrect, setAutocorrect] = useState(true);
  const [parent, setParent] = useState<string | null>(() => localStorage.getItem(PARENT_KEY));

  const shownTitle = title.trim() || "Untitled";
  const cover = color ?? coverColor(shownTitle);
  const number = (v: string) => (v.trim() && Number(v) > 0 ? Math.round(Number(v)) : undefined);

  const choose = async () => {
    const picked = await pickFolder(t("Choose where to create the book"));
    if (picked) setParent(picked);
    return picked ?? parent;
  };

  const submit = async () => {
    if (!title.trim() || busy) return;
    const where = parent ?? (await choose());
    if (!where) return;
    localStorage.setItem(PARENT_KEY, where);
    if (author.trim()) localStorage.setItem("last-author", author.trim());
    onCreate(where, title.trim(), author.trim(), language, {
      subtitle: subtitle.trim() || undefined,
      structure,
      coverColor: color ?? undefined,
      goals: { daily: number(daily), total: number(total) },
      spellcheck,
      autocorrect,
    });
  };

  return (
    <Modal
      title={t("New book")}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="nb-where" title={parent ?? undefined}>
            <FolderOpen size={15} />
            {parent ? <span>{t("Saved in {folder}", { folder: parent })}</span> : <span>{t("You will choose where to save it")}</span>}
            <button className="link-btn" onClick={() => void choose()}>
              {parent ? t("Change") : t("Choose…")}
            </button>
          </span>
          <button onClick={onClose}>{t("Cancel")}</button>
          <button className="primary" disabled={busy || !title.trim()} onClick={() => void submit()}>
            {t("Create book")}</button>
        </>
      }
    >
      <form
        className="nb"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="nb-main">
          <section>
            <h3>{t("About the book")}</h3>
            <label className="field">
              <span>{t("Title")}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Untitled")} autoFocus />
            </label>
            <label className="field">
              <span>{t("Subtitle (optional)")}</span>
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </label>
            <div className="nb-row">
              <label className="field">
                <span>{t("Author")}</span>
                <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder={t("Your name")} />
              </label>
              <label className="field">
                <span>{t("Language")}</span>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} title={t("Spelling, autocorrect and quotation marks follow this. You can change it later in Book settings.")}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section>
            <h3>{t("How it begins")}</h3>
            <div className="nb-structures" role="radiogroup" aria-label={t("Starting structure")}>
              {STRUCTURES.map((s) => (
                <button type="button" key={s.id} role="radio" aria-checked={structure === s.id} className={structure === s.id ? "on" : ""} onClick={() => setStructure(s.id)}>
                  <strong>{s.label}</strong>
                  <small>{s.hint}</small>
                </button>
              ))}
            </div>
            <p className="muted small">{t("You can add, rename and reorder everything later; this only saves you the first few clicks.")}</p>
          </section>

          <section>
            <h3>{t("Goals and writing help")}</h3>
            <div className="nb-row">
              <label className="field">
                <span>{t("Words per day (optional)")}</span>
                <input type="number" min={0} step={50} value={daily} onChange={(e) => setDaily(e.target.value)} placeholder={t("No goal")} />
              </label>
              <label className="field">
                <span>{t("Book length goal (optional)")}</span>
                <input type="number" min={0} step={1000} value={total} onChange={(e) => setTotal(e.target.value)} placeholder={t("No goal")} />
              </label>
            </div>
            <label className="nb-check">
              <input type="checkbox" checked={spellcheck} onChange={(e) => setSpellcheck(e.target.checked)} /> {t("Check spelling as I write")}</label>
            <label className="nb-check">
              <input type="checkbox" checked={autocorrect} onChange={(e) => setAutocorrect(e.target.checked)} /> {t("Autocorrect quotes, dashes and typos")}</label>
          </section>
        </div>

        <aside className="nb-side" aria-label={t("Preview")}>
          <BookCover title={shownTitle} author={author.trim() || undefined} color={cover} />
          <div className="nb-colors" role="radiogroup" aria-label={t("Cover colour")}>
            {COVER_COLORS.map((c) => (
              <button type="button" key={c} role="radio" aria-checked={cover === c} className={cover === c ? "on" : ""} style={{ background: c }} onClick={() => setColor(c)} title={t("Cover colour")} aria-label={t("Cover colour {c}", { c })} />
            ))}
          </div>
          <p className="muted small">
            <ImageIcon size={13} /> {t("Add a picture cover later in Book settings.")}</p>
          <ul className="nb-outline">
            {structureOf(structure).pages.map((p) => (
              <li key={p}>{p.replace(/^Manuscript\//, "").replace(/\.html$/, "")}</li>
            ))}
          </ul>
        </aside>
      </form>
    </Modal>
  );
}
