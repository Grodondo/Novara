import { useEffect, useMemo, useState } from "react";
import { pickImage } from "../lib/api";
import { buildMatcher, countMentions } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { collect, isRootFolder, joinPath, parentOf } from "../lib/tree";
import type { Character } from "../lib/types";
import { Crumbs } from "./Crumbs";
import { useImageUrl } from "./useImageUrl";
import { t, nMentions } from "../i18n";

type TextKey = "role" | "age" | "summary" | "appearance" | "personality" | "backstory" | "notes";

function Field({ label, value, onChange, multiline }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? <textarea value={value} rows={4} onChange={(e) => onChange(e.target.value)} spellCheck /> : <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck />}
    </label>
  );
}

function GalleryImage({ path, isMain, onMain, onRemove }: { path: string; isMain: boolean; onMain: () => void; onRemove: () => void }) {
  const url = useImageUrl(path);
  return (
    <div className={`gallery-item${isMain ? " main" : ""}`}>
      {url ? <img src={url} alt="" /> : <div className="gallery-loading" />}
      <div className="gallery-actions">
        {!isMain && <button onClick={onMain}>{t("Set as portrait")}</button>}
        <button onClick={onRemove}>{t("Remove from card")}</button>
      </div>
    </div>
  );
}

function Appearances({ character }: { character: Character }) {
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);

  const rows = useMemo(() => {
    const matcher = buildMatcher([{ ...character, highlight: true }]);
    return collect(tree, "document")
      .map((node) => ({ node, count: countMentions(htmlToText(docs[node.path] ?? ""), matcher).get(character.id) ?? 0 }))
      .filter((row) => row.count > 0);
  }, [tree, docs, character]);

  return (
    <section className="sheet-section">
      <h3>{t("Appears in")}</h3>
      {rows.length === 0 ? (
        <p className="empty-hint">{t("Not mentioned in any document yet.")}</p>
      ) : (
        <ul className="appearances">
          {rows.map(({ node, count }) => (
            <li key={node.path}>
              <button className="link-button" onClick={() => open(node.path)}>
                {node.path.split("/").slice(0, -1).concat(node.title).join(" / ")}
              </button>
              <span className="muted">
                {nMentions(count)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NameField({ character }: { character: Character }) {
  const renameCharacter = useStore((s) => s.renameCharacter);
  const [draft, setDraft] = useState(character.name);
  useEffect(() => setDraft(character.name), [character.name]);

  return (
    <label className="field">
      <span>{t("Name")}</span>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => (draft.trim() ? void renameCharacter(character.id, draft) : setDraft(character.name))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
}

export function CharacterSheet({ characterId }: { characterId: string }) {
  const character = useStore((s) => s.characters.find((c) => c.id === characterId));
  const { updateCharacter, remove, addImage, setPortrait } = useStore.getState();
  const [aliasDraft, setAliasDraft] = useState("");

  const folder = parentOf(characterId);
  const resolve = (name: string | undefined) => (name ? joinPath(folder, name) : undefined);
  const mainUrl = useImageUrl(resolve(character?.image));

  if (!character) return <div className="empty-state">{t("Character not found.")}</div>;

  const set = (patch: Partial<Character>) => updateCharacter({ ...character, ...patch });
  const text = (key: TextKey) => ({ value: character[key], onChange: (value: string) => set({ [key]: value } as Partial<Character>) });

  const addAlias = () => {
    const alias = aliasDraft.trim().replace(/,$/, "");
    if (alias && !character.aliases.includes(alias) && alias !== character.name) set({ aliases: [...character.aliases, alias] });
    setAliasDraft("");
  };

  /** The picture is copied into this character's folder, where it also shows up in the tree. A portrait is renamed "Portrait". */
  const pickInto = async (asPortrait: boolean) => {
    const source = await pickImage();
    if (!source) return;
    const name = await addImage(folder, source);
    if (!name) return;
    if (asPortrait || !character.image) await setPortrait(character.id, name, false);
    else set({ gallery: [...character.gallery, name] });
  };

  const makePortrait = (name: string) => void setPortrait(character.id, name, true);

  const unlink = (name: string) => (character.image === name ? set({ image: undefined }) : set({ gallery: character.gallery.filter((g) => g !== name) }));

  return (
    <div className="sheet">
      <Crumbs />
      <div className="sheet-top">
        <div className="sheet-image" style={{ borderColor: character.color }}>
          {mainUrl ? <img src={mainUrl} alt={character.name} /> : <div className="sheet-image-empty">{t("No portrait yet")}</div>}
          <button onClick={() => void pickInto(true)}>{character.image ? t("Change portrait") : t("Add a portrait")}</button>
        </div>
        <div className="sheet-main">
          <NameField character={character} />
          <div className="field">
            <span>{t("Also goes by (aliases, nicknames, titles)")}</span>
            <div className="chips">
              {character.aliases.map((alias) => (
                <span className="chip" key={alias}>
                  {alias}
                  <button onClick={() => set({ aliases: character.aliases.filter((a) => a !== alias) })}>×</button>
                </span>
              ))}
              <input
                value={aliasDraft}
                placeholder={t("Add a name and press Enter")}
                onChange={(e) => setAliasDraft(e.target.value)}
                onBlur={addAlias}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addAlias();
                  }
                }}
              />
            </div>
          </div>
          <div className="field-row">
            <Field label={t("Role")} {...text("role")} />
            <Field label={t("Age")} {...text("age")} />
            <label className="field color-field">
              <span>{t("Colour")}</span>
              <input type="color" value={character.color} onChange={(e) => set({ color: e.target.value })} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={character.highlight} onChange={(e) => set({ highlight: e.target.checked })} />
            {t("Highlight this character's names in the text")}</label>
        </div>
      </div>

      <Field label={t("Summary (shown when you click their name in the text)")} {...text("summary")} multiline />
      <Field label={t("Appearance")} {...text("appearance")} multiline />
      <Field label={t("Personality")} {...text("personality")} multiline />
      <Field label={t("Backstory")} {...text("backstory")} multiline />

      <section className="sheet-section">
        <h3>{t("Custom facts")}</h3>
        {character.fields.map((field, i) => (
          <div className="field-row custom-field" key={i}>
            <input placeholder={t("Fact (e.g. Eye colour)")} value={field.key} onChange={(e) => set({ fields: character.fields.map((f, j) => (j === i ? { ...f, key: e.target.value } : f)) })} />
            <input placeholder={t("Value")} value={field.value} onChange={(e) => set({ fields: character.fields.map((f, j) => (j === i ? { ...f, value: e.target.value } : f)) })} />
            <button onClick={() => set({ fields: character.fields.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button onClick={() => set({ fields: [...character.fields, { key: "", value: "" }] })}>{t("+ Add fact")}</button>
      </section>

      <section className="sheet-section">
        <h3>{t("Design gallery")}</h3>
        <div className="gallery">
          {character.image && <GalleryImage path={resolve(character.image)!} isMain onMain={() => undefined} onRemove={() => unlink(character.image!)} />}
          {character.gallery.map((name) => (
            <GalleryImage key={name} path={resolve(name)!} isMain={false} onMain={() => makePortrait(name)} onRemove={() => unlink(name)} />
          ))}
        </div>
        <button onClick={() => void pickInto(false)}>{t("+ Add image")}</button>
        <p className="muted small">{t("Images are saved in this character's folder, next to their documents.")}</p>
      </section>

      <Field label={t("Notes")} {...text("notes")} multiline />
      <Appearances character={character} />

      <div className="danger-zone">
        <button className="danger" onClick={() => void remove(isRootFolder(folder) ? characterId : folder)}>
          {isRootFolder(folder) ? t("Delete this card") : t("Delete character and folder")}
        </button>
      </div>
    </div>
  );
}
