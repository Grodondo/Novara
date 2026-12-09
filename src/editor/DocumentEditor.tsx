import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "tiptap-markdown";
import { useStore } from "../lib/store";
import { findNode } from "../lib/tree";
import { loadSpeller, type Speller } from "../lib/spell";
import { autocorrectOptions, protectedWords, writingSettings } from "../lib/writing";
import { Autocorrect, type AutocorrectStorage } from "./Autocorrect";
import { CharacterMentions, mentionKey, type MentionStorage } from "./CharacterMentions";
import { SpellCheck, spellKey, type MisspelledWord, type SpellStorage } from "./SpellCheck";
import { CharacterHoverCard } from "../components/CharacterHoverCard";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";

interface Hover {
  characterId: string;
  rect: DOMRect;
}

const HOVER_SHOW_MS = 250;
const HOVER_HIDE_MS = 200;

function mentionTarget(event: MouseEvent): HTMLElement | null {
  return (event.target as HTMLElement).closest<HTMLElement>(".mention");
}

function DocumentTitle({ path }: { path: string }) {
  const title = useStore((s) => findNode(s.tree, path)?.title ?? "");
  const rename = useStore((s) => s.rename);
  const [draft, setDraft] = useState(title);

  useEffect(() => setDraft(title), [title]);

  const commit = () => {
    if (draft.trim() && draft.trim() !== title) void rename(path, draft);
    else setDraft(title);
  };

  return (
    <input
      className="doc-title"
      value={draft}
      spellCheck={false}
      aria-label="Document title"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(title);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export function DocumentEditor({ path }: { path: string }) {
  const matcher = useStore((s) => s.matcher);
  const characters = useStore((s) => s.characters);
  const meta = useStore((s) => s.meta);
  const dictionary = useStore((s) => s.dictionary);
  const clickOpens = useStore((s) => s.clickOpensCharacter);
  const setDocText = useStore((s) => s.setDocText);
  const open = useStore((s) => s.open);
  const addToDictionary = useStore((s) => s.addToDictionary);

  const [hover, setHover] = useState<Hover | null>(null);
  const [speller, setSpeller] = useState<Speller | null>(null);
  const [spellMenu, setSpellMenu] = useState<MisspelledWord | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const writing = writingSettings(meta);
  const protectedSet = useMemo(() => protectedWords(characters, dictionary), [characters, dictionary]);
  const correction = useMemo(() => autocorrectOptions(meta, protectedSet), [meta, protectedSet]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ underline: false, link: false }),
        Placeholder.configure({ placeholder: "Start writing…" }),
        Markdown.configure({ html: false, tightLists: true, transformPastedText: true }),
        CharacterMentions,
        SpellCheck,
        Autocorrect,
      ],
      content: useStore.getState().docs[path] ?? "",
      // Our own checker replaces the browser's, so names and the book dictionary are respected.
      editorProps: { attributes: { spellcheck: "false", class: "prose" } },
      onUpdate: ({ editor }) => {
        const storage = editor.storage as unknown as { markdown: { getMarkdown(): string } };
        setDocText(path, storage.markdown.getMarkdown());
      },
    },
    [path],
  );

  // The dictionary loads on demand; the editor is usable while it does.
  useEffect(() => {
    if (!writing.spellcheck) {
      setSpeller(null);
      return;
    }
    let cancelled = false;
    loadSpeller(meta?.language ?? "en", protectedSet)
      .then((s) => !cancelled && setSpeller(s))
      .catch((e) => console.error("Could not load the dictionary", e));
    return () => {
      cancelled = true;
    };
  }, [meta?.language, writing.spellcheck, protectedSet]);

  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as unknown as { characterMentions: MentionStorage }).characterMentions;
    storage.matcher = matcher;
    storage.colors = new Map(characters.map((c) => [c.id, c.color]));
    editor.view.dispatch(editor.state.tr.setMeta(mentionKey, "rebuild"));
  }, [editor, matcher, characters]);

  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as unknown as { spellCheck: SpellStorage }).spellCheck;
    storage.speller = speller;
    storage.onContextMenu = setSpellMenu;
    editor.view.dispatch(editor.state.tr.setMeta(spellKey, "rebuild"));
  }, [editor, speller]);

  useEffect(() => {
    if (!editor) return;
    (editor.storage as unknown as { autocorrect: AutocorrectStorage }).autocorrect.options = correction;
  }, [editor, correction]);

  const spellItems = (info: MisspelledWord): MenuItem[] => {
    const suggestions = speller?.suggest(info.word) ?? [];
    return [
      ...(suggestions.length
        ? suggestions.map((s) => ({
            label: s,
            onSelect: () => editor?.chain().focus().insertContentAt({ from: info.from, to: info.to }, s).run(),
          }))
        : [{ label: "No suggestions", onSelect: () => undefined }]),
      { label: `Add “${info.word}” to the dictionary`, separatorBefore: true, onSelect: () => addToDictionary(info.word.replace(/’/g, "'")) },
    ];
  };

  useEffect(
    () => () => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
    },
    [],
  );

  const scheduleHide = () => {
    clearTimeout(showTimer.current);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHover(null), HOVER_HIDE_MS);
  };

  const onMouseOver = (event: MouseEvent) => {
    const target = mentionTarget(event);
    if (!target) return;
    clearTimeout(hideTimer.current);
    clearTimeout(showTimer.current);
    const characterId = target.dataset.characterId;
    if (!characterId) return;
    showTimer.current = setTimeout(
      () => setHover({ characterId, rect: target.getBoundingClientRect() }),
      HOVER_SHOW_MS,
    );
  };

  const onClick = (event: MouseEvent) => {
    const characterId = mentionTarget(event)?.dataset.characterId;
    if (characterId && (clickOpens || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      setHover(null);
      open(characterId);
    }
  };

  return (
    <div className="editor-scroll" onMouseOver={onMouseOver} onMouseOut={scheduleHide} onClick={onClick}>
      <div className="editor-column">
        <DocumentTitle path={path} />
        <EditorContent editor={editor} />
      </div>
      {spellMenu && <ContextMenu x={spellMenu.x} y={spellMenu.y} items={spellItems(spellMenu)} onClose={() => setSpellMenu(null)} />}
      {hover && (
        <CharacterHoverCard
          characterId={hover.characterId}
          anchor={hover.rect}
          onEnter={() => clearTimeout(hideTimer.current)}
          onLeave={scheduleHide}
          onOpen={() => {
            setHover(null);
            open(hover.characterId);
          }}
        />
      )}
    </div>
  );
}
