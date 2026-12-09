import { useEffect, useMemo, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { layoutRadial, type Size } from "../lib/radial";
import { buildMatcher, countMentions } from "../lib/mentions";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { collect, joinPath, parentOf } from "../lib/tree";
import type { Character } from "../lib/types";
import { Avatar } from "./Avatar";
import { useImageUrl } from "./useImageUrl";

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

  useEffect(() => {
    if (!radial) return;
    const close = () => showRadial(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [radial, showRadial]);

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
            <Portrait character={character} />
            <strong>{character.name}</strong>
          </>
        ),
      },
    ];
    character.gallery.slice(0, 4).forEach((name) => list.push({ key: `image-${name}`, size: { w: 118, h: 118 }, tone: "image", body: <GalleryPicture character={character} name={name} /> }));
    const facts = [character.role, character.age && `Age ${character.age}`].filter(Boolean).join(" · ");
    if (facts) list.push({ key: "facts", size: { w: 190, h: 58 }, body: <><small>Role</small>{facts}</> });
    if (character.aliases.length) {
      list.push({
        key: "aliases",
        size: { w: 200, h: 56 + Math.ceil(character.aliases.join(", ").length / 26) * 19 },
        body: (
          <>
            <small>Also goes by</small>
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
      ["summary", "Summary", character.summary],
      ["appearance", "Appearance", character.appearance],
      ["personality", "Personality", character.personality],
      ["backstory", "Backstory", character.backstory],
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
          <small>In the book</small>
          {appearances.scenes} scene{appearances.scenes === 1 ? "" : "s"} · {appearances.mentions} mentions
        </>
      ) : (
        <>
          <small>In the book</small>Not mentioned yet
        </>
      ),
    });
    list.push({ key: "open", size: { w: 168, h: 44 }, tone: "action", onClick: openCard, body: <>Open character card →</> });
    return list.slice(0, 13);
  }, [character, appearances, open, showRadial]);

  const layout = useMemo(
    () => (radial ? layoutRadial({ x: radial.x, y: radial.y }, cards.map((c) => c.size), { w: window.innerWidth, h: window.innerHeight }) : []),
    [radial, cards],
  );

  if (!radial || !character) return null;

  return createPortal(
    <div className="radial" style={{ "--radial-color": character.color } as CSSProperties} onMouseDown={(e) => e.target === e.currentTarget && showRadial(null)} role="dialog" aria-label={`${character.name}, details`}>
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
    </div>,
    document.body,
  );
}
