import { useEffect, useMemo, useState } from "react";
import { fsApi, pickImage } from "../lib/api";
import { buildMatcher, countMentions } from "../lib/mentions";
import { importImage } from "../lib/project";
import { useStore } from "../lib/store";
import { collect } from "../lib/tree";
import type { Character } from "../lib/types";
import { useImageUrl } from "./useImageUrl";

type TextKey = "role" | "age" | "summary" | "appearance" | "personality" | "backstory" | "notes";

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={value} rows={4} onChange={(e) => onChange(e.target.value)} spellCheck />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck />
      )}
    </label>
  );
}

function GalleryImage({
  path,
  isMain,
  onMain,
  onRemove,
}: {
  path: string;
  isMain: boolean;
  onMain: () => void;
  onRemove: () => void;
}) {
  const url = useImageUrl(path);
  return (
    <div className={`gallery-item${isMain ? " main" : ""}`}>
      {url ? <img src={url} alt="" /> : <div className="gallery-loading" />}
      <div className="gallery-actions">
        {!isMain && <button onClick={onMain}>Set as main</button>}
        <button onClick={onRemove}>Remove</button>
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
      .map((node) => ({
        node,
        count: countMentions(docs[node.path] ?? "", matcher).get(character.id) ?? 0,
      }))
      .filter((row) => row.count > 0);
  }, [tree, docs, character]);

  return (
    <section className="sheet-section">
      <h3>Appears in</h3>
      {rows.length === 0 ? (
        <p className="empty-hint">Not mentioned in any document yet.</p>
      ) : (
        <ul className="appearances">
          {rows.map(({ node, count }) => (
            <li key={node.path}>
              <button className="link-button" onClick={() => open(node.path)}>
                {node.path.split("/").slice(0, -1).concat(node.title).join(" / ")}
              </button>
              <span className="muted">
                {count} mention{count === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NameField({ character }: { character: Character }) {
  const rename = useStore((s) => s.rename);
  const [draft, setDraft] = useState(character.name);
  useEffect(() => setDraft(character.name), [character.name]);

  return (
    <label className="field">
      <span>Name</span>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => (draft.trim() ? void rename(character.id, draft) : setDraft(character.name))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
}

export function CharacterSheet({ characterId }: { characterId: string }) {
  const character = useStore((s) => s.characters.find((c) => c.id === characterId));
  const root = useStore((s) => s.root);
  const { updateCharacter, remove } = useStore.getState();
  const [aliasDraft, setAliasDraft] = useState("");
  const mainUrl = useImageUrl(character?.image);

  if (!character || !root) return <div className="empty-state">Character not found.</div>;

  const set = (patch: Partial<Character>) => updateCharacter({ ...character, ...patch });
  const text = (key: TextKey) => ({
    value: character[key],
    onChange: (value: string) => set({ [key]: value } as Partial<Character>),
  });

  const addAlias = () => {
    const alias = aliasDraft.trim().replace(/,$/, "");
    if (alias && !character.aliases.includes(alias) && alias !== character.name) {
      set({ aliases: [...character.aliases, alias] });
    }
    setAliasDraft("");
  };

  const addImage = async (asMain: boolean) => {
    const source = await pickImage();
    if (!source) return;
    const rel = await importImage(root, source);
    if (asMain || !character.image) {
      set({ image: rel });
    } else {
      set({ gallery: [...character.gallery, rel] });
    }
  };

  const makeMain = (rel: string) =>
    set({
      image: rel,
      gallery: [...character.gallery.filter((g) => g !== rel), ...(character.image ? [character.image] : [])],
    });

  const removeImage = (rel: string) => {
    void fsApi.remove(root, rel);
    if (character.image === rel) set({ image: undefined });
    else set({ gallery: character.gallery.filter((g) => g !== rel) });
  };

  return (
    <div className="sheet">
      <div className="sheet-top">
        <div className="sheet-image" style={{ borderColor: character.color }}>
          {mainUrl ? <img src={mainUrl} alt={character.name} /> : <div className="sheet-image-empty">No design image</div>}
          <button onClick={() => void addImage(true)}>{character.image ? "Change image" : "Add character sheet image"}</button>
        </div>
        <div className="sheet-main">
          <NameField character={character} />
          <div className="field">
            <span>Also goes by (aliases, nicknames, titles)</span>
            <div className="chips">
              {character.aliases.map((alias) => (
                <span className="chip" key={alias}>
                  {alias}
                  <button onClick={() => set({ aliases: character.aliases.filter((a) => a !== alias) })}>×</button>
                </span>
              ))}
              <input
                value={aliasDraft}
                placeholder="Add a name and press Enter"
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
            <Field label="Role" {...text("role")} />
            <Field label="Age" {...text("age")} />
            <label className="field color-field">
              <span>Colour</span>
              <input type="color" value={character.color} onChange={(e) => set({ color: e.target.value })} />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={character.highlight}
              onChange={(e) => set({ highlight: e.target.checked })}
            />
            Highlight this character's names in the text
          </label>
        </div>
      </div>

      <Field label="Short summary (shown on hover)" {...text("summary")} multiline />
      <Field label="Appearance" {...text("appearance")} multiline />
      <Field label="Personality" {...text("personality")} multiline />
      <Field label="Backstory" {...text("backstory")} multiline />

      <section className="sheet-section">
        <h3>Custom fields</h3>
        {character.fields.map((field, i) => (
          <div className="field-row custom-field" key={i}>
            <input
              placeholder="Field (e.g. Eye colour)"
              value={field.key}
              onChange={(e) =>
                set({ fields: character.fields.map((f, j) => (j === i ? { ...f, key: e.target.value } : f)) })
              }
            />
            <input
              placeholder="Value"
              value={field.value}
              onChange={(e) =>
                set({ fields: character.fields.map((f, j) => (j === i ? { ...f, value: e.target.value } : f)) })
              }
            />
            <button onClick={() => set({ fields: character.fields.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button onClick={() => set({ fields: [...character.fields, { key: "", value: "" }] })}>+ Add field</button>
      </section>

      <section className="sheet-section">
        <h3>Design gallery</h3>
        <div className="gallery">
          {character.image && (
            <GalleryImage path={character.image} isMain onMain={() => undefined} onRemove={() => removeImage(character.image!)} />
          )}
          {character.gallery.map((rel) => (
            <GalleryImage key={rel} path={rel} isMain={false} onMain={() => makeMain(rel)} onRemove={() => removeImage(rel)} />
          ))}
        </div>
        <button onClick={() => void addImage(false)}>+ Add image</button>
      </section>

      <Field label="Notes" {...text("notes")} multiline />
      <Appearances character={character} />

      <div className="danger-zone">
        <button className="danger" onClick={() => void remove(character.id)}>
          Delete character
        </button>
      </div>
    </div>
  );
}
