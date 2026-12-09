import { InputRule, Mark, mergeAttributes, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Suggestion } from "@tiptap/suggestion";

export interface LinkSuggestion {
  label: string;
  /** What kind of thing it is, shown beside the name ("Note", "Character"…). */
  hint: string;
  target: string;
}

export interface WikiLinkStorage {
  resolve: ((target: string) => string | null) | null;
  suggest: ((query: string) => LinkSuggestion[]) | null;
  /** Bumped whenever `resolve` changes, so unresolved links are re-coloured. */
  version: number;
}

export const wikiKey = new PluginKey("wikilink-refresh");

/** The small list that appears under `[[`. Plain DOM, so it works anywhere in the editor. */
function renderSuggestions() {
  let box: HTMLDivElement | null = null;
  let items: LinkSuggestion[] = [];
  let index = 0;
  let choose: (item: LinkSuggestion) => void = () => undefined;

  const draw = () => {
    if (!box) return;
    box.replaceChildren(
      ...items.map((item, i) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = `link-suggest-row${i === index ? " on" : ""}`;
        const label = document.createElement("span");
        label.textContent = item.label;
        const hint = document.createElement("small");
        hint.textContent = item.hint;
        row.append(label, hint);
        row.addEventListener("mousedown", (e) => {
          e.preventDefault();
          choose(item);
        });
        return row;
      }),
    );
  };
  const place = (rect: DOMRect | null | undefined) => {
    if (!box || !rect) return;
    box.style.left = `${Math.min(rect.left, window.innerWidth - 300)}px`;
    box.style.top = `${rect.bottom + 6}px`;
  };

  return {
    onStart(props: { items: LinkSuggestion[]; command: (item: LinkSuggestion) => void; clientRect?: (() => DOMRect | null) | null }) {
      box = document.createElement("div");
      box.className = "link-suggest";
      document.body.append(box);
      items = props.items;
      index = 0;
      choose = props.command;
      draw();
      place(props.clientRect?.());
    },
    onUpdate(props: { items: LinkSuggestion[]; command: (item: LinkSuggestion) => void; clientRect?: (() => DOMRect | null) | null }) {
      items = props.items;
      index = Math.min(index, Math.max(0, items.length - 1));
      choose = props.command;
      draw();
      place(props.clientRect?.());
    },
    onKeyDown({ event }: { event: KeyboardEvent }) {
      if (!items.length) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        index = (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
        draw();
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        choose(items[index]);
        return true;
      }
      return false;
    },
    onExit() {
      box?.remove();
      box = null;
    },
  };
}

/**
 * Obsidian-style `[[links]]`: type `[[` to pick a note, character or place, or type `[[Name]]` (or
 * `[[Name|shown text]]`) in full. Links to things that don't exist yet are drawn dashed.
 */
export const WikiLink = Mark.create<unknown, WikiLinkStorage>({
  name: "wikiLink",
  inclusive: false,
  excludes: "wikiLink",

  addStorage() {
    return { resolve: null, suggest: null, version: 0 };
  },

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-wikilink") ?? "",
        renderHTML: (attrs) => ({ "data-wikilink": attrs.target as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-wikilink]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes({ class: "wikilink" }, HTMLAttributes), 0];
  },

  addInputRules() {
    const type = this.type;
    return [
      new InputRule({
        find: /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]$/,
        handler: ({ state, range, match }) => {
          const target = match[1].trim();
          const label = (match[2] ?? match[1]).trim();
          state.tr.replaceWith(range.from, range.to, state.schema.text(label, [type.create({ target })])).removeStoredMark(type);
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    const editor: Editor = this.editor;
    let cached: { doc: unknown; version: number; set: DecorationSet } | null = null;

    return [
      Suggestion<LinkSuggestion, LinkSuggestion>({
        editor,
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        pluginKey: new PluginKey("wikilink-suggestion"),
        items: ({ query }) => storage.suggest?.(query) ?? [],
        command: ({ editor: ed, range, props }) => {
          ed.chain()
            .focus()
            .insertContentAt(range, [
              { type: "text", text: props.label, marks: [{ type: "wikiLink", attrs: { target: props.target } }] },
              { type: "text", text: " " },
            ])
            .run();
        },
        render: renderSuggestions,
      }),
      new Plugin({
        key: wikiKey,
        props: {
          decorations(state) {
            if (cached && cached.doc === state.doc && cached.version === storage.version) return cached.set;
            const decorations: Decoration[] = [];
            const resolve = storage.resolve;
            if (resolve) {
              state.doc.descendants((node, pos) => {
                const mark = node.isText ? node.marks.find((m) => m.type.name === "wikiLink") : undefined;
                if (mark && !resolve(mark.attrs.target as string)) {
                  decorations.push(Decoration.inline(pos, pos + node.nodeSize, { class: "unresolved" }));
                }
              });
            }
            const set = DecorationSet.create(state.doc, decorations);
            cached = { doc: state.doc, version: storage.version, set };
            return set;
          },
        },
      }),
    ];
  },
});
