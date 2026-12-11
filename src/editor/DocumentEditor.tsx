import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { PanelRight, Type } from "lucide-react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { useStore } from "../lib/store";
import { editorFont } from "../lib/fonts";
import { htmlLang, languageOf } from "../lib/languages";
import { findNode } from "../lib/tree";
import { loadSpeller, type Speller } from "../lib/spell";
import { DEFAULT_TEXT_STYLE } from "../lib/types";
import { autocorrectOptions, protectedWords, writingSettings } from "../lib/writing";
import { Autocorrect, type AutocorrectStorage } from "./Autocorrect";
import { CharacterMentions, mentionKey, type MentionStorage } from "./CharacterMentions";
import { ParagraphFormat } from "./commands";
import { WikiLink, wikiKey, type WikiLinkStorage } from "./WikiLink";
import { BookImage } from "./BookImage";
import { savePastedPicture } from "./pictures";
import { buildResolver, excerptAround } from "../lib/links";
import { searchEntries } from "../lib/search";
import { htmlToText } from "../lib/text";
import { setActiveEditor } from "./editorRef";
import { PageLayoutExtension, type PageStorage } from "./PageLayout";
import { DEFAULT_VIEW, PAGE_GAP, PAGE_MARGIN, PAPERS } from "../lib/paper";
import { SpellCheck, spellKey, type MisspelledWord, type SpellStorage } from "./SpellCheck";
import { Toolbar } from "./Toolbar";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import { Crumbs } from "../components/Crumbs";

const NOTE_SECTIONS = ["Notes", "Places", "Research"];

function mentionTarget(event: MouseEvent): HTMLElement | null {
  return (event.target as HTMLElement).closest<HTMLElement>(".mention");
}

function linkTarget(event: MouseEvent): HTMLElement | null {
  return (event.target as HTMLElement).closest<HTMLElement>(".wikilink");
}

interface Preview {
  x: number;
  y: number;
  title: string;
  hint: string;
  excerpt: string;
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
  const zoom = useStore((s) => s.zoom);
  const clickOpens = useStore((s) => s.clickOpensCharacter);
  const setDocText = useStore((s) => s.setDocText);
  const open = useStore((s) => s.open);
  const showRadial = useStore((s) => s.showRadial);
  const addToDictionary = useStore((s) => s.addToDictionary);
  const followLink = useStore((s) => s.followLink);
  const linksPanel = useStore((s) => s.linksPanel);
  const toggleLinksPanel = useStore((s) => s.toggleLinksPanel);
  const tree = useStore((s) => s.tree);

  const [speller, setSpeller] = useState<Speller | null>(null);
  const [spellMenu, setSpellMenu] = useState<MisspelledWord | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Notes, places and research read like Obsidian pages: no paper sheet, no page breaks, no toolbar unless asked for.
  const isNote = NOTE_SECTIONS.includes(path.split("/")[0]);
  const [formatting, setFormatting] = useState(() => localStorage.getItem("note-formatting-bar") === "true");
  const toggleFormatting = () => {
    localStorage.setItem("note-formatting-bar", String(!formatting));
    setFormatting(!formatting);
  };
  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);

  const writing = writingSettings(meta);
  const protectedSet = useMemo(() => protectedWords(characters, dictionary), [characters, dictionary]);
  const correction = useMemo(() => autocorrectOptions(meta, protectedSet), [meta, protectedSet]);
  const textStyle = { ...DEFAULT_TEXT_STYLE, ...meta?.textStyle };
  const view = { ...DEFAULT_VIEW, ...meta?.view };

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ link: false }),
        TextStyleKit.configure({ lineHeight: false }),
        TextAlign.configure({ types: ["heading", "paragraph"] }),
        ParagraphFormat,
        Placeholder.configure({ placeholder: "Start writing…" }),
        CharacterMentions,
        WikiLink,
        BookImage,
        SpellCheck,
        Autocorrect,
        PageLayoutExtension,
      ],
      content: useStore.getState().docs[path] ?? "",
      // Our own checker replaces the browser's, so names and the book dictionary are respected.
      editorProps: {
        attributes: { spellcheck: "false", class: "prose", lang: htmlLang(languageOf(meta?.language)) },
        // A picture on the clipboard (a screenshot, "Copy image") goes into the book and into the text.
        handlePaste: (view, event) => {
          const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
          if (!file) return false;
          void file.arrayBuffer().then(async (buffer) => {
            const asset = await savePastedPicture(new Uint8Array(buffer), file.type);
            const node = asset && view.state.schema.nodes.bookImage?.create({ asset });
            if (node) view.dispatch(view.state.tr.replaceSelectionWith(node));
          });
          return true;
        },
      },
      onUpdate: ({ editor }) => setDocText(path, editor.getHTML()),
    },
    [path],
  );

  // The language can change in Book settings; the editor element outlives that.
  useEffect(() => {
    editor?.view.dom.setAttribute("lang", htmlLang(languageOf(meta?.language)));
  }, [editor, meta?.language]);

  useEffect(() => {
    setActiveEditor(editor);
    return () => setActiveEditor(null);
  }, [editor]);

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
    const storage = (editor.storage as unknown as { wikiLink: WikiLinkStorage }).wikiLink;
    storage.resolve = resolver.resolve;
    storage.suggest = (query) => {
      const found = searchEntries(resolver.entries.values(), query, 7).map(({ label, hint, target }) => ({ label, hint, target }));
      const typed = query.trim();
      if (typed && !resolver.resolve(typed)) found.push({ label: typed, hint: "Create new note", target: typed });
      return found;
    };
    storage.version += 1;
    editor.view.dispatch(editor.state.tr.setMeta(wikiKey, "rebuild").setMeta("addToHistory", false));
  }, [editor, resolver]);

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

  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as unknown as { pageLayout: PageStorage }).pageLayout;
    storage.enabled = view.pages && !isNote;
    storage.geometry = { sheet: PAPERS[view.paper].height, gap: PAGE_GAP, margin: PAGE_MARGIN };
    editor.view.dispatch(editor.state.tr.setMeta("relayout", true).setMeta("addToHistory", false));
  }, [editor, view.pages, view.paper, isNote]);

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

  /** Clicking a character's name fans out their details; Ctrl/Cmd+click goes straight to their card. */
  const onClick = (event: MouseEvent) => {
    const link = linkTarget(event);
    if (link?.dataset.wikilink) {
      event.preventDefault();
      setPreview(null);
      const rect = link.getBoundingClientRect();
      void followLink(link.dataset.wikilink, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, event.ctrlKey || event.metaKey);
      return;
    }
    const target = mentionTarget(event);
    const characterId = target?.dataset.characterId;
    if (!target || !characterId) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      open(characterId);
    } else if (clickOpens) {
      const rect = target.getBoundingClientRect();
      showRadial({ characterId, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  };

  /** Hovering a link shows the start of what it points at, like Obsidian's page preview. */
  const onHover = (event: MouseEvent) => {
    const link = linkTarget(event);
    const target = link?.dataset.wikilink;
    if (!link || !target) {
      if (preview) setPreview(null);
      return;
    }
    const path = resolver.resolve(target);
    const entry = path ? resolver.entries.get(path) : undefined;
    const rect = link.getBoundingClientRect();
    const next: Preview = { x: rect.left, y: rect.bottom + 6, title: entry?.title ?? target, hint: "", excerpt: "" };
    if (!path || !entry) next.hint = "Doesn't exist yet. Click to create it.";
    else if (entry.kind === "character") {
      const c = useStore.getState().characters.find((x) => x.id === path);
      next.hint = "Character";
      next.excerpt = c?.summary || c?.appearance || "";
    } else if (entry.kind === "document") {
      next.hint = "Note";
      next.excerpt = excerptAround(htmlToText(useStore.getState().docs[path] ?? ""), "", 110);
    } else next.hint = "Image";
    if (preview?.title !== next.title || preview.x !== next.x) setPreview(next);
  };

  const pageVars: Record<string, string | number> = isNote
      ? {
          "--doc-font": "var(--ui)",
          "--doc-size": "16px",
          "--doc-leading": 1.65,
          "--doc-space": "0.7em",
          "--doc-indent": "0",
          zoom: zoom / 100,
        }
      : {
          "--doc-font": editorFont(textStyle.font).css,
          "--doc-size": `${textStyle.size}pt`,
          "--doc-leading": textStyle.lineHeight,
          "--doc-space": `${textStyle.paragraphSpacing}pt`,
          "--doc-indent": textStyle.firstLineIndent ? "1.5em" : "0",
          "--sheet-w": `${PAPERS[view.paper].width}px`,
          "--sheet-h": `${PAPERS[view.paper].height}px`,
          "--gap": `${PAGE_GAP}px`,
          "--margin": `${PAGE_MARGIN}px`,
          zoom: zoom / 100,
        };
  const pageStyle = pageVars as CSSProperties;
  const showToolbar = !isNote || formatting;

  return (
    <div className={`doc-view${isNote ? " note-view" : ""}`} data-names={writing.names}>
      {editor && showToolbar && <Toolbar editor={editor} />}
      <div className="canvas" onClick={onClick} onMouseOver={onHover} onMouseLeave={() => setPreview(null)}>
        <article className={isNote ? "page note" : `page${view.pages ? " paged" : ""}`} style={pageStyle}>
          {isNote ? (
            <div className="note-bar">
              <Crumbs reopen={!showToolbar} />
              <span className="note-actions">
                <button className={`icon-btn small${linksPanel ? " on" : ""}`} onClick={toggleLinksPanel} title="Backlinks, tags and outline" aria-label="Toggle connections panel" aria-pressed={linksPanel}>
                  <PanelRight size={15} />
                </button>
                <button className={`icon-btn small${formatting ? " on" : ""}`} onClick={toggleFormatting} title="Show or hide the formatting bar" aria-label="Formatting bar" aria-pressed={formatting}>
                  <Type size={15} />
                </button>
              </span>
            </div>
          ) : (
            <Crumbs reopen={false} />
          )}
          <DocumentTitle path={path} />
          <EditorContent editor={editor} />
        </article>
      </div>
      {preview && (
        <div className="link-preview" style={{ left: Math.min(preview.x, window.innerWidth - 300), top: preview.y }}>
          <strong>{preview.title}</strong>
          {preview.hint && <small>{preview.hint}</small>}
          {preview.excerpt && <p>{preview.excerpt}</p>}
        </div>
      )}
      {spellMenu && <ContextMenu x={spellMenu.x} y={spellMenu.y} items={spellItems(spellMenu)} onClose={() => setSpellMenu(null)} />}
    </div>
  );
}
