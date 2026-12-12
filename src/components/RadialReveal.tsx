import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { layoutRadial, type Size } from "../lib/radial";
import { buildMatcher, countMentions } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { collect, joinPath, parentOf } from "../lib/tree";
import type { Character } from "../lib/types";
import { Avatar } from "./Avatar";
import { ImageLightbox } from "./ImageLightbox";
import { useImageUrl } from "./useImageUrl";
import { t, nScenes, nMentions } from "../i18n";

interface CardSpec {
  key: string;
  size: Size;
  tone?: "primary" | "action" | "image";
  onClick?: () => void;
  body: ReactNode;
}

const CHARS_PER_LINE = 30;

/** Estimated height of a text card, so the fan can be laid out before anything is measured. */
const textHeight = (text: string, lines = 4) => 40 + Math.min(lines, Math.ceil(text.length / CHARS_PER_LINE)) * 19;

function Portrait({ character }: { character: Character }) {
  const path = character.image ? joinPath(parentOf(character.id), character.image) : undefined;
  const url = useImageUrl(path);
  return url ? <img className="radial-portrait" src={url} alt={character.name} /> : <Avatar character={character} size={96} />;
}

/** The character's name, editable right here: Enter or clicking away saves, Escape undoes. */
function NameField({ character }: { character: Character }) {
  const rename = useStore((s) => s.renameCharacter);
  const [draft, setDraft] = useState(character.name);
  const editing = useRef(false);

  useEffect(() => {
    if (!editing.current) setDraft(character.name);
  }, [character.name]);

  const commit = () => {
    editing.current = false;
    const clean = draft.trim();
    if (clean && clean !== character.name) void rename(character.id, clean);
    else setDraft(character.name);
  };

  return (
    <input
      className="radial-name"
      value={draft}
      spellCheck={false}
      aria-label={t("Character name")}
      title={t("Click to rename")}
      size={Math.max(8, draft.length + 1)}
      onFocus={(e) => {
        editing.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(character.name);
          editing.current = false;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

/** One of the character's other pictures. */
function GalleryPicture({ character, name }: { character: Character; name: string }) {
  const url = useImageUrl(joinPath(parentOf(character.id), name));
  return url ? <img className="radial-gallery-image" src={url} alt="" /> : <span className="radial-gallery-image empty" />;
}

export function RadialReveal() {
  const radial = useStore((s) => s.radial);
  const character = useStore((s) => s.characters.find((c) => c.id === s.radial?.characterId));
  const tree = useStore((s) => s.tree);
  const docs = useStore((s) => s.docs);
  const { showRadial, open } = useStore.getState();
  const [lightbox, setLightbox] = useState<number | null>(null);

  useEffect(() => setLightbox(null), [radial?.characterId]);

  useEffect(() => {
    if (!radial) return;
    const close = () => showRadial(null);
    // While a picture is enlarged (or the name is being edited) Escape belongs to that, not to the fan.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [radial, showRadial]);

  // Every picture of this character, portrait first, as project paths.
  const pictures = useMemo(() => {
    if (!character) return [];
    const folder = parentOf(character.id);
    return [character.image, ...character.gallery].filter((n): n is string => Boolean(n)).map((n) => joinPath(folder, n));
  }, [character]);

  const appearances = useMemo(() => {
    if (!character) return { scenes: 0, mentions: 0 };
    const matcher = buildMatcher([{ ...character, highlight: true }]);
    let scenes = 0;
    let mentions = 0;
    for (const node of collect(tree, "document")) {
      const count = countMentions(htmlToText(docs[node.path] ?? ""), matcher).get(character.id) ?? 0;
      if (count) {
        scenes += 1;
        mentions += count;
      }
    }
    return { scenes, mentions };
  }, [character, tree, docs]);

  const cards = useMemo<CardSpec[]>(() => {
    if (!character) return [];
    const openCard = () => {
      showRadial(null);
      open(character.id);
    };
    const list: CardSpec[] = [
      {
        key: "portrait",
        size: { w: 156, h: 176 },
        tone: "primary",
        body: (
          <>
            {character.image ? (
              <button className="radial-zoom" onClick={() => setLightbox(0)} title={t("Enlarge picture")} aria-label={t("Enlarge portrait")}>
                <Portrait character={character} />
              </button>
            ) : (
              <Portrait character={character} />
            )}
            <NameField character={character} />
          </>
        ),
      },
    ];
    const galleryOffset = character.image ? 1 : 0;
    character.gallery.slice(0, 4).forEach((name, i) =>
      list.push({
        key: `image-${name}`,
        size: { w: 118, h: 118 },
        tone: "image",
        body: (
          <button className="radial-zoom" onClick={() => setLightbox(galleryOffset + i)} title={t("Enlarge picture")} aria-label={t("Enlarge picture")}>
            <GalleryPicture character={character} name={name} />
          </button>
        ),
      }),
    );
    const facts = [character.role, character.age && t("Age {age}", { age: character.age })].filter(Boolean).join(" · ");
    if (facts) list.push({ key: "facts", size: { w: 190, h: 58 }, body: <><small>{t("Role")}</small>{facts}</> });
    if (character.aliases.length) {
      list.push({
        key: "aliases",
        size: { w: 200, h: 56 + Math.ceil(character.aliases.join(", ").length / 26) * 19 },
        body: (
          <>
            <small>{t("Also goes by")}</small>
            <span className="radial-chips">
              {character.aliases.map((a) => (
                <em key={a}>{a}</em>
              ))}
            </span>
          </>
        ),
      });
    }
    const texts: [string, string, string][] = [
      ["summary", t("Summary"), character.summary],
      ["appearance", t("Appearance"), character.appearance],
      ["personality", t("Personality"), character.personality],
      ["backstory", t("Backstory"), character.backstory],
    ];
    for (const [key, label, text] of texts) {
      if (text.trim()) list.push({ key, size: { w: 232, h: textHeight(text) }, body: <><small>{label}</small><p>{text}</p></> });
    }
    for (const field of character.fields.filter((f) => f.key.trim() && f.value.trim()).slice(0, 3)) {
      list.push({ key: `field-${field.key}`, size: { w: 190, h: 58 }, body: <><small>{field.key}</small>{field.value}</> });
    }
    list.push({
      key: "appears",
      size: { w: 190, h: 58 },
      body: appearances.scenes ? (
        <>
          <small>{t("In the book")}</small>
          {nScenes(appearances.scenes)} · {nMentions(appearances.mentions)}
        </>
      ) : (
        <>
          <small>{t("In the book")}</small>{t("Not mentioned yet")}</>
      ),
    });
    list.push({ key: "open", size: { w: 168, h: 44 }, tone: "action", onClick: openCard, body: <>{t("Open character card →")}</> });
    return list.slice(0, 13);
  }, [character, appearances, open, showRadial]);

  const layout = useMemo(
    () => (radial ? layoutRadial({ x: radial.x, y: radial.y }, cards.map((c) => c.size), { w: window.innerWidth, h: window.innerHeight }) : []),
    [radial, cards],
  );

  if (!radial || !character) return null;

  return createPortal(
    <>
    <div className="radial" style={{ "--radial-color": character.color } as CSSProperties} onMouseDown={(e) => e.target === e.currentTarget && showRadial(null)} role="dialog" aria-label={t("{name}, details", { name: character.name })}>
      <svg className="radial-lines" width="100%" height="100%">
        {layout.map((p, i) => {
          const length = Math.hypot(p.x - radial.x, p.y - radial.y);
          return (
            <line
              key={cards[i].key}
              x1={radial.x}
              y1={radial.y}
              x2={p.x}
              y2={p.y}
              style={{ "--len": length, animationDelay: `${i * 45}ms` } as CSSProperties}
            />
          );
        })}
      </svg>
      <div className="radial-center" style={{ left: radial.x, top: radial.y }}>
        {character.name}
      </div>
      {cards.map((card, i) => {
        const p = layout[i];
        const style = {
          left: p.x,
          top: p.y,
          width: card.size.w,
          minHeight: card.size.h,
          "--dx": `${radial.x - p.x}px`,
          "--dy": `${radial.y - p.y}px`,
          animationDelay: `${i * 45}ms`,
        } as CSSProperties;
        const className = `radial-card${card.tone ? ` tone-${card.tone}` : ""}${card.onClick ? " clickable" : ""}`;
        return card.onClick ? (
          <button key={card.key} className={className} style={style} onClick={card.onClick}>
            {card.body}
          </button>
        ) : (
          <div key={card.key} className={className} style={style}>
            {card.body}
          </div>
        );
      })}
    </div>
    {lightbox !== null && pictures.length > 0 && (
      <ImageLightbox paths={pictures} index={Math.min(lightbox, pictures.length - 1)} title={character.name} onIndex={setLightbox} onClose={() => setLightbox(null)} />
    )}
    </>,
    document.body,
  );
}
