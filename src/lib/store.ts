import { create } from "zustand";
import { confirmAction } from "./api";
import { buildMatcher, countWords, type MentionMatcher } from "./mentions";
import * as project from "./project";
import { applyTheme, getStoredAccent, getStoredTheme } from "./theme";
import { buildResolver } from "./links";
import type { NewBookOptions } from "./newBook";
import { htmlToText } from "./text";
import {
  cardOf,
  childrenOf,
  collect,
  extensionOf,
  fileNameFor,
  findNode,
  isImageName,
  inManuscript,
  isRootFolder,
  joinPath,
  MANUSCRIPT_RULE,
  mapOf,
  parentOf,
  planMove,
  rebase,
  rebaseKeys,
  sanitizeName,
  uniqueFileName,
  uniqueTitle,
  type DropPosition,
} from "./tree";
import { fsApi } from "./api";
import { emptyCanvas, type MapData } from "./boards";
import { rememberBook, updateBook } from "./library";
import { emptyDrawing, type MapSizeId, type MapThemeId } from "./mapDraw";
import { generateLand, type LandPreset } from "./mapGenerate";
import { drawingToImage } from "./mapRender";
import { AUTO_EVERY_MS, listSnapshots, takeSnapshot } from "./history";
import { fileToHtml, splitByHeading } from "./importBook";
import { emptyWorld, parseWorld, serializeWorld, WORLD_FILE, type WorldData } from "./world";
import { CALENDAR_PATH, OVERVIEW_PATH, TIMELINE_PATH, type Character, type NodeKind, type ProjectMeta, type ThemeMode, type TitleStyle, type TreeNode, type View } from "./types";
import { t } from "../i18n";

const CLICK_KEY = "click-names-opens-character";
const SIDEBAR_KEY = "sidebar-width";
const SIDEBAR_OPEN_KEY = "sidebar-open";
const LINKS_PANEL_KEY = "links-panel";
const DOC_BAR_KEY = "doc-formatting-bar";
const NOTE_BAR_KEY = "note-formatting-bar";
const ZOOM_KEY = "editor-zoom";
const SAVE_DELAY_MS = 800;

const totalWords = (words: Record<string, number>) => Object.values(words).reduce((sum, n) => sum + n, 0);

const expandedKey = (root: string) => `expanded:${root}`;

function loadExpanded(root: string, tree: TreeNode[]): Record<string, boolean> {
  try {
    const stored = localStorage.getItem(expandedKey(root));
    if (stored) return JSON.parse(stored) as Record<string, boolean>;
  } catch {
    /* fall through to defaults */
  }
  const expanded: Record<string, boolean> = {};
  tree.forEach((n) => (expanded[n.path] = true));
  return expanded;
}

const ancestorsOf = (path: string): string[] => {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export type SaveState = "saved" | "saving" | "error";

export type Dialog =
  | { kind: "settings"; tab: "details" | "writing" | "style" }
  | { kind: "export" }
  | { kind: "wordcount" }
  | { kind: "shortcuts" }
  | { kind: "about" }
  | { kind: "licenses" }
  | { kind: "switcher" }
  | { kind: "newmap"; folder: string }
  | { kind: "find" }
  | { kind: "rename"; path: string }
  | { kind: "history" }
  | { kind: "import" }
  | { kind: "extensions" }
  | { kind: "goals" }
  | { kind: "comment" }
  | null;

/** The open radial reveal: which character, and where on screen the clicked name is. */
export interface Radial {
  characterId: string;
  x: number;
  y: number;
}

/** What the Notes/Research hub should show when it opens (set by tag clicks in the connections panel). */
export interface HubFilter {
  tag?: string;
  everything?: boolean;
}

interface State {
  root: string | null;
  meta: ProjectMeta | null;
  tree: TreeNode[];
  docs: Record<string, string>;
  /** Goes up when pages are changed from outside the editor (replace, restore), so open pages reload. */
  revision: number;
  words: Record<string, number>;
  /** Canvas and map files as raw JSON, by path. */
  boards: Record<string, string>;
  /** The world's calendar, events and eras. */
  world: WorldData;
  characters: Character[];
  matcher: MentionMatcher | null;
  dictionary: string[];
  dialog: Dialog;
  radial: Radial | null;
  hubFilter: HubFilter | null;
  linksPanel: boolean;
  view: View;
  history: View[];
  expanded: Record<string, boolean>;
  renaming: string | null;
  notice: string | null;
  saveState: SaveState;
  clickOpensCharacter: boolean;
  theme: ThemeMode;
  accent: string;
  zoom: number;
  sidebarOpen: boolean;
  sidebarWidth: number;

  createBook: (parent: string, title: string, author: string, language?: string, options?: NewBookOptions) => Promise<void>;
  openBook: (root: string) => Promise<void>;
  closeBook: () => Promise<void>;
  updateMeta: (patch: Partial<ProjectMeta>) => void;
  setDictionary: (words: string[]) => void;
  addToDictionary: (word: string) => void;
  openDialog: (dialog: Dialog) => void;
  showRadial: (radial: Radial | null) => void;
  notify: (message: string) => void;
  open: (path: string) => void;
  openOverview: () => void;
  openCalendar: () => void;
  openTimeline: () => void;
  /** Changes the world's calendar, events or eras and saves them (debounced). */
  setWorld: (fn: (world: WorldData) => WorldData) => void;
  /** The top of the book: its sections as tiles. */
  openRoot: () => void;
  goBack: () => void;
  toggle: (path: string) => void;
  setRenaming: (path: string | null) => void;
  createItem: (parentPath: string, kind: NodeKind) => Promise<void>;
  createCharacter: (parentPath: string) => Promise<void>;
  addImage: (folderPath: string, source: string) => Promise<string | null>;
  /** Creates a note (or any document) with this title in a folder and returns its path. */
  createNote: (title: string, folderPath?: string) => Promise<string | null>;
  openDailyNote: () => Promise<void>;
  /** Follows a [[link]]: opens the target, shows a character's details, or creates the missing note. */
  followLink: (target: string, anchor?: { x: number; y: number }, openCard?: boolean) => Promise<void>;
  setHubFilter: (filter: HubFilter | null) => void;
  toggleLinksPanel: () => void;
  /** The formatting toolbar can be hidden, separately for manuscript pages and for notes. */
  formattingBar: { doc: boolean; note: boolean };
  toggleFormattingBar: (kind: "doc" | "note") => void;
  showComments: boolean;
  /** Focus mode hides everything but the page. */
  focus: boolean;
  setFocus: (on: boolean) => void;
  toggleComments: () => void;
  /** The page whose title is being edited: the toolbar then styles that title instead of the text. */
  titleEdit: string | null;
  setTitleEdit: (path: string | null) => void;
  setTitleStyle: (path: string, patch: Partial<TitleStyle> | null) => void;
  setSynopsis: (path: string, text: string) => void;
  discardFile: (path: string) => Promise<void>;
  setPortrait: (cardId: string, fileName: string, keepPrevious: boolean) => Promise<void>;
  setBoard: (path: string, json: string) => void;
  /** Creates an empty canvas in a folder and opens it. */
  createCanvas: (folderPath: string) => Promise<void>;
  /** Makes a map from a picked image: a folder holding the image and its pins. Opens it. */
  createMap: (folderPath: string, source: string) => Promise<void>;
  /** A map drawn in the app (rather than imported as an image). */
  createDrawnMap: (folderPath: string, options: { title: string; size: MapSizeId; theme: MapThemeId; land?: LandPreset }) => Promise<void>;
  renameCharacter: (cardId: string, name: string) => Promise<void>;
  rename: (path: string, title: string) => Promise<void>;
  move: (path: string, targetPath: string, position: DropPosition) => Promise<void>;
  remove: (path: string) => Promise<void>;
  setDocText: (path: string, html: string) => void;
  /** Replaces the text of several pages at once (find and replace). */
  replaceTexts: (changes: Record<string, string>) => void;
  /** Writes pages back from a snapshot, recreating any that were deleted. */
  restorePages: (pages: Record<string, string>) => Promise<void>;
  /** Imports a Word, Markdown, text or HTML file into the Manuscript. Returns how many pages it made. */
  importFile: (source: string, split: boolean) => Promise<number>;
  updateCharacter: (character: Character) => void;
  setClickOpens: (value: boolean) => void;
  setTheme: (mode: ThemeMode) => void;
  setAccent: (accent: string) => void;
  setZoom: (zoom: number) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  dismissNotice: () => void;
  flush: () => Promise<void>;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let pendingSaves = 0;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => {
  const notify = (message: string) => {
    clearTimeout(noticeTimer);
    set({ notice: message });
    noticeTimer = setTimeout(() => set({ notice: null }), 5000);
  };

  /** Runs a save, reflecting progress and failures in the status bar. */
  const track = async (task: () => Promise<unknown>) => {
    pendingSaves++;
    set({ saveState: "saving" });
    try {
      await task();
      pendingSaves--;
      if (pendingSaves === 0) set({ saveState: "saved" });
    } catch (error) {
      pendingSaves--;
      console.error(error);
      set({ saveState: "error" });
    }
  };

  const schedule = (key: string, save: () => Promise<unknown> | undefined) => {
    clearTimeout(timers.get(key));
    set({ saveState: "saving" });
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        void track(async () => save());
      }, SAVE_DELAY_MS),
    );
  };

  const persistExpanded = () => {
    const { root, expanded } = get();
    if (root) localStorage.setItem(expandedKey(root), JSON.stringify(expanded));
  };

  const firstDocument = (tree: TreeNode[]): View => {
    const manuscript = collect(childrenOf(tree, "Manuscript"), "document")[0] ?? collect(tree, "document")[0];
    return manuscript ? { kind: "document", path: manuscript.path } : { kind: "none" };
  };

  const load = async (root: string) => {
    const loaded = await project.loadProject(root);
    const world = parseWorld(await fsApi.readText(root, WORLD_FILE).catch(() => null));
    rememberBook({ path: root, title: loaded.meta.title, author: loaded.meta.author, words: totalWords(loaded.words) });
    const view = firstDocument(loaded.tree);
    const expanded = loadExpanded(root, loaded.tree);
    if (view.kind !== "none") ancestorsOf(view.path).forEach((p) => (expanded[p] = true));
    set({
      root,
      meta: loaded.meta,
      tree: loaded.tree,
      docs: loaded.docs,
      words: loaded.words,
      boards: loaded.boards,
      world,
      characters: loaded.characters,
      matcher: buildMatcher(loaded.characters),
      dictionary: loaded.dictionary,
      dialog: null,
      view,
      history: [],
      expanded,
      renaming: null,
      saveState: "saved",
    });
    // A safety copy of the writing, at most twice a day, so there is always something to go back to.
    void (async () => {
      const snapshots = await listSnapshots(root);
      if (loaded.meta.history?.auto && Object.keys(loaded.docs).length && (!snapshots.length || Date.now() - snapshots[0].createdAt > AUTO_EVERY_MS)) await takeSnapshot(root, loaded.docs, t("Automatic copy"), true);
    })().catch(() => undefined);
  };

  /** Re-reads the folder structure from disk (cheap: names only). */
  const refreshTree = async () => {
    const { root } = get();
    if (root) set({ tree: await project.scanTree(root) });
  };

  const setCharacters = (characters: Character[]) => {
    const sorted = [...characters].sort((a, b) => a.name.localeCompare(b.name));
    set({ characters: sorted, matcher: buildMatcher(sorted) });
  };

  /** Updates every cached reference after `from` was renamed/moved to `to`. */
  const remap = (from: string, to: string) => {
    // Per-page notes kept in the book's settings follow the page to its new path.
    const meta = get().meta;
    const patch: Partial<ProjectMeta> = {};
    for (const key of ["titleStyles", "synopses"] as const) {
      const record = meta?.[key] as Record<string, unknown> | undefined;
      if (record && Object.keys(rebaseKeys(record, from, to)).some((k) => !(k in record))) (patch as Record<string, unknown>)[key] = rebaseKeys(record, from, to);
    }
    if (Object.keys(patch).length) get().updateMeta(patch);
    set((s) => ({
      docs: rebaseKeys(s.docs, from, to),
      words: rebaseKeys(s.words, from, to),
      boards: rebaseKeys(s.boards, from, to),
      expanded: rebaseKeys(s.expanded, from, to),
      view: s.view.kind === "none" ? s.view : { ...s.view, path: rebase(s.view.path, from, to) },
      history: s.history.map((v) => (v.kind === "none" ? v : { ...v, path: rebase(v.path, from, to) })),
      radial: s.radial ? { ...s.radial, characterId: rebase(s.radial.characterId, from, to) } : s.radial,
    }));
  };

  const remapCharacters = (from: string, to: string) => {
    const characters = get().characters.map((c) => ({ ...c, id: rebase(c.id, from, to) }));
    setCharacters(characters);
  };

  return {
    root: null,
    meta: null,
    tree: [],
    docs: {},
    revision: 0,
    words: {},
    boards: {},
    world: emptyWorld(),
    characters: [],
    matcher: null,
    dictionary: [],
    dialog: null,
    radial: null,
    hubFilter: null,
    linksPanel: localStorage.getItem(LINKS_PANEL_KEY) === "true",
    formattingBar: { doc: localStorage.getItem(DOC_BAR_KEY) !== "false", note: localStorage.getItem(NOTE_BAR_KEY) === "true" },
    titleEdit: null,
    focus: false,
    showComments: localStorage.getItem("show-comments") !== "false",
    view: { kind: "none" },
    history: [],
    expanded: {},
    renaming: null,
    notice: null,
    saveState: "saved",
    clickOpensCharacter: localStorage.getItem(CLICK_KEY) !== "false",
    theme: getStoredTheme(),
    accent: getStoredAccent(),
    zoom: Number(localStorage.getItem(ZOOM_KEY)) || 100,
    sidebarOpen: localStorage.getItem(SIDEBAR_OPEN_KEY) !== "false",
    sidebarWidth: Number(localStorage.getItem(SIDEBAR_KEY)) || 280,

    notify,
    openDialog: (dialog) => set({ dialog }),
    showRadial: (radial) => set({ radial }),

    updateMeta: (patch) => {
      const { root, meta } = get();
      if (!root || !meta) return;
      const next = { ...meta, ...patch };
      set({ meta: next });
      void track(() => project.saveMeta(root, next));
    },

    setDictionary: (words) => {
      const { root } = get();
      const unique = [...new Set(words.map((w) => w.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      set({ dictionary: unique });
      if (root) void track(() => project.saveDictionary(root, unique));
    },

    addToDictionary: (word) => get().setDictionary([...get().dictionary, word]),

    createBook: async (parent, title, author, language, options) => {
      await load(await project.createProject(parent, title, author, language, options));
    },
    openBook: load,
    closeBook: async () => {
      await get().flush();
      const { root, words } = get();
      if (root) updateBook(root, { words: totalWords(words) });
      set({
        root: null,
        meta: null,
        tree: [],
        docs: {},
        words: {},
        boards: {},
        world: emptyWorld(),
        characters: [],
        matcher: null,
        dictionary: [],
        dialog: null,
        radial: null,
        view: { kind: "none" },
        history: [],
      });
    },

    open: (path) => {
      if (path === "") return get().openRoot();
      let node = findNode(get().tree, path);
      if (!node) return;
      const current = get().view;
      // A map folder opens the map, and a character folder opens that character's card.
      const inside = node.kind === "folder" ? (mapOf(node) ?? cardOf(node)) : undefined;
      if (inside) {
        if ((current.kind === "map" || current.kind === "character") && current.path === inside.path) {
          get().toggle(path);
          return;
        }
        node = inside;
      }
      path = node.path;
      if (current.kind !== "none" && current.path === path) {
        if (node.kind === "folder") get().toggle(path);
        return;
      }
      set((s) => {
        const expanded = { ...s.expanded };
        ancestorsOf(path).forEach((p) => (expanded[p] = true));
        if (node.kind === "folder") expanded[path] = true;
        return {
          view: { kind: node.kind, path },
          history: s.view.kind === "none" ? s.history : [...s.history, s.view].slice(-30),
          expanded,
        };
      });
      persistExpanded();
    },

    goBack: () => {
      const { history, tree } = get();
      const remaining = [...history];
      while (remaining.length) {
        const previous = remaining.pop()!;
        if (previous.kind === "none" || previous.kind === "overview" || previous.kind === "calendar" || previous.kind === "timeline" || previous.path === "" || findNode(tree, previous.path)) {
          set({ view: previous, history: remaining });
          return;
        }
      }
      set({ history: [] });
    },

    openRoot: () => {
      const current = get().view;
      if (current.kind === "folder" && current.path === "") return;
      set((s) => ({ view: { kind: "folder", path: "" }, history: s.view.kind === "none" ? s.history : [...s.history, s.view].slice(-30) }));
    },

    openOverview: () => {
      if (get().view.kind === "overview") return;
      set((s) => ({ view: { kind: "overview", path: OVERVIEW_PATH }, history: s.view.kind === "none" ? s.history : [...s.history, s.view].slice(-30) }));
    },

    openCalendar: () => {
      if (get().view.kind === "calendar") return;
      set((s) => ({ view: { kind: "calendar", path: CALENDAR_PATH }, history: s.view.kind === "none" ? s.history : [...s.history, s.view].slice(-30) }));
    },

    openTimeline: () => {
      if (get().view.kind === "timeline") return;
      set((s) => ({ view: { kind: "timeline", path: TIMELINE_PATH }, history: s.view.kind === "none" ? s.history : [...s.history, s.view].slice(-30) }));
    },

    setWorld: (fn) => {
      const { root } = get();
      if (!root) return;
      set((s) => ({ world: fn(s.world) }));
      schedule("world", () => fsApi.writeText(root, WORLD_FILE, serializeWorld(get().world)));
    },

    toggle: (path) => {
      set((s) => ({ expanded: { ...s.expanded, [path]: !s.expanded[path] } }));
      persistExpanded();
    },

    setRenaming: (path) => set({ renaming: path }),

    createItem: async (parentPath, kind) => {
      if (inManuscript(parentPath) && kind !== "folder" && kind !== "document") return notify(MANUSCRIPT_RULE);
      const { root, tree } = get();
      const parent = findNode(tree, parentPath);
      if (!root || !parent || parent.kind !== "folder") return;
      const siblings = parent.children ?? [];
      const base = kind === "folder" ? t("New folder") : kind === "character" ? project.CARD_NAME : t("New document");
      const title = uniqueTitle(siblings, base, kind);
      const name = fileNameFor(title, kind);
      const path = joinPath(parentPath, name);
      // A card inside a character's folder is that character's card.
      const characterName = isRootFolder(parentPath) ? t("New character") : parent.title;
      let createdCharacter: Character | undefined;
      try {
        await get().flush();
        if (kind === "folder") await fsApi.makeDir(root, path);
        else if (kind === "document") await fsApi.writeText(root, path, "");
        else {
          createdCharacter = project.emptyCharacter(path, characterName);
          await project.saveCharacter(root, createdCharacter);
        }
        await project.writeOrder(root, parentPath, [...siblings.map((n) => n.name), name]);
        await refreshTree();
      } catch (e) {
        notify(errorMessage(e));
        return;
      }
      if (kind === "document") set((s) => ({ docs: { ...s.docs, [path]: "" }, words: { ...s.words, [path]: 0 } }));
      if (createdCharacter) setCharacters([...get().characters, createdCharacter]);
      set((s) => ({ expanded: { ...s.expanded, [parentPath]: true }, renaming: kind === "character" ? null : path }));
      get().open(path);
    },

    /** A character is a folder named after them, with a character card inside. */
    createCharacter: async (parentPath) => {
      if (inManuscript(parentPath)) return notify(MANUSCRIPT_RULE);
      const { root, tree } = get();
      let parent = findNode(tree, parentPath);
      // A new character goes beside the character you're looking at, never inside their folder.
      while (parent && !isRootFolder(parent.path) && cardOf(parent)) parent = findNode(tree, parentOf(parent.path));
      if (!root || !parent || parent.kind !== "folder") return;
      parentPath = parent.path;
      const siblings = parent.children ?? [];
      const title = uniqueTitle(siblings, t("New character"), "folder");
      const folderPath = joinPath(parentPath, title);
      let card: Character;
      try {
        await get().flush();
        ({ card } = await project.createCharacterFiles(root, folderPath, title));
        await project.writeOrder(root, parentPath, [...siblings.map((n) => n.name), title]);
        await refreshTree();
      } catch (e) {
        notify(errorMessage(e));
        return;
      }
      setCharacters([...get().characters, card]);
      set((s) => ({ expanded: { ...s.expanded, [parentPath]: true, [folderPath]: true }, renaming: folderPath }));
      get().open(card.id);
    },

    /** Copies a picked image into a folder of the book and returns the file name it got. */
    addImage: async (folderPath, source) => {
      if (inManuscript(folderPath)) {
        notify(MANUSCRIPT_RULE);
        return null;
      }
      const { root, tree } = get();
      const folder = findNode(tree, folderPath);
      if (!root || !folder || folder.kind !== "folder") return null;
      try {
        const name = await project.importImage(root, folder, source);
        await refreshTree();
        set((s) => ({ expanded: { ...s.expanded, [folderPath]: true } }));
        return name;
      } catch (e) {
        notify(errorMessage(e));
        return null;
      }
    },

    /** Creates a document with this title in a folder (made if needed) and returns its path. */
    createNote: async (title, folderPath = "Notes") => {
      const { root } = get();
      if (!root) return null;
      try {
        if (!findNode(get().tree, folderPath)) {
          await fsApi.makeDir(root, folderPath);
          await refreshTree();
        }
        const folder = findNode(get().tree, folderPath);
        if (!folder || folder.kind !== "folder") return null;
        const siblings = folder.children ?? [];
        const clean = uniqueTitle(siblings, sanitizeName(title) || "Untitled", "document");
        const name = fileNameFor(clean, "document");
        const path = joinPath(folderPath, name);
        await get().flush();
        await fsApi.writeText(root, path, "");
        await project.writeOrder(root, folderPath, [...siblings.map((n) => n.name), name]);
        await refreshTree();
        set((s) => ({ docs: { ...s.docs, [path]: "" }, words: { ...s.words, [path]: 0 }, expanded: { ...s.expanded, [folderPath]: true } }));
        return path;
      } catch (e) {
        notify(errorMessage(e));
        return null;
      }
    },

    openDailyNote: async () => {
      const now = new Date();
      const title = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const existing = findNode(get().tree, `Notes/Daily/${title}.html`);
      const path = existing?.path ?? (await get().createNote(title, "Notes/Daily"));
      if (path) get().open(path);
    },

    followLink: async (target, anchor, openCard) => {
      const { tree, characters } = get();
      const path = buildResolver(tree, characters).resolve(target);
      if (!path) {
        const created = await get().createNote(target);
        if (created) get().open(created);
        return;
      }
      const isCard = findNode(tree, path)?.kind === "character";
      if (isCard && anchor && !openCard) get().showRadial({ characterId: path, x: anchor.x, y: anchor.y });
      else get().open(path);
    },

    setHubFilter: (hubFilter) => set({ hubFilter }),

    toggleFormattingBar: (kind) => {
      const formattingBar = { ...get().formattingBar, [kind]: !get().formattingBar[kind] };
      localStorage.setItem(kind === "doc" ? DOC_BAR_KEY : NOTE_BAR_KEY, String(formattingBar[kind]));
      set({ formattingBar });
    },

    toggleComments: () => {
      const showComments = !get().showComments;
      localStorage.setItem("show-comments", String(showComments));
      set({ showComments });
    },

    setFocus: (focus) => set({ focus }),

    setTitleEdit: (titleEdit) => set({ titleEdit }),

    setSynopsis: (path, text) => {
      const synopses = { ...get().meta?.synopses };
      if (text.trim()) synopses[path] = text.trim();
      else delete synopses[path];
      get().updateMeta({ synopses });
    },

    setTitleStyle: (path, patch) => {
      const meta = get().meta;
      if (!meta) return;
      const styles = { ...meta.titleStyles };
      const next: Record<string, unknown> = { ...styles[path], ...patch };
      for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
      if (!patch || Object.keys(next).length === 0) delete styles[path];
      else styles[path] = next as TitleStyle;
      get().updateMeta({ titleStyles: styles });
    },

    toggleLinksPanel: () => {
      const linksPanel = !get().linksPanel;
      localStorage.setItem(LINKS_PANEL_KEY, String(linksPanel));
      set({ linksPanel });
    },

    /**
     * Makes a picture in a character's folder their portrait and names the file "Portrait".
     * The old portrait is deleted unless `keepPrevious` (it moves to the other images instead).
     */
    setPortrait: async (cardId, fileName, keepPrevious) => {
      const folder = parentOf(cardId);
      let card = get().characters.find((c) => c.id === cardId);
      if (!card) return;
      const previous = card.image;
      const demoted = previous && previous !== fileName && (keepPrevious || card.gallery.includes(previous)) ? [previous] : [];
      if (previous && previous !== fileName && !demoted.length) await get().discardFile(joinPath(folder, previous));
      card = get().characters.find((c) => c.id === cardId)!;
      get().updateCharacter({ ...card, image: fileName, gallery: [...card.gallery.filter((g) => g !== fileName && g !== previous), ...demoted] });

      const wanted = `Portrait.${extensionOf(fileName)}`;
      if (fileName.toLowerCase() === wanted.toLowerCase()) return;
      // Something else already called Portrait.* (e.g. the old portrait, kept) steps aside first.
      const clash = childrenOf(get().tree, folder).find((n) => n.name.toLowerCase() === wanted.toLowerCase() && n.name !== fileName);
      if (clash) await get().rename(clash.path, uniqueFileName(childrenOf(get().tree, folder), `Previous portrait.${extensionOf(clash.name)}`));
      await get().rename(joinPath(folder, fileName), "Portrait");
    },

    /** Deletes a file without asking: used when the writer has just replaced it (e.g. an old portrait). */
    discardFile: async (path) => {
      const { root, tree } = get();
      if (!root || !findNode(tree, path)) return;
      try {
        await fsApi.remove(root, path);
        await refreshTree();
      } catch (e) {
        notify(errorMessage(e));
      }
    },

    setBoard: (path, json) => {
      const { root } = get();
      if (!root) return;
      set((s) => ({ boards: { ...s.boards, [path]: json } }));
      schedule(`board:${path}`, () => fsApi.writeText(root, path, get().boards[path] ?? json));
    },

    createCanvas: async (folderPath) => {
      if (inManuscript(folderPath)) return notify(MANUSCRIPT_RULE);
      const { root, tree } = get();
      const folder = findNode(tree, folderPath);
      if (!root || !folder || folder.kind !== "folder") return;
      const siblings = folder.children ?? [];
      const title = uniqueTitle(siblings, "Canvas", "canvas");
      const name = fileNameFor(title, "canvas");
      const path = joinPath(folderPath, name);
      const json = JSON.stringify(emptyCanvas(), null, 2);
      try {
        await get().flush();
        await fsApi.writeText(root, path, json);
        await project.writeOrder(root, folderPath, [...siblings.map((n) => n.name), name]);
        await refreshTree();
      } catch (e) {
        notify(errorMessage(e));
        return;
      }
      set((s) => ({ boards: { ...s.boards, [path]: json }, expanded: { ...s.expanded, [folderPath]: true } }));
      get().open(path);
    },

    createMap: async (folderPath, source) => {
      if (inManuscript(folderPath)) return notify(MANUSCRIPT_RULE);
      const { root, tree } = get();
      const parent = findNode(tree, folderPath);
      if (!root || !parent || parent.kind !== "folder") return;
      const siblings = parent.children ?? [];
      const original = source.split(/[\\/]/).pop() ?? "Map";
      const title = uniqueTitle(siblings, sanitizeName(original.replace(/\.[^.]+$/, "")) || "Map", "folder");
      const mapFolder = joinPath(folderPath, title);
      try {
        await get().flush();
        await fsApi.makeDir(root, mapFolder);
        const image = await project.importImage(root, { path: mapFolder, name: title, title, kind: "folder", children: [] }, source);
        const file = joinPath(mapFolder, fileNameFor("Map", "map"));
        const json = JSON.stringify({ version: 1, image, pins: [] } satisfies MapData, null, 2);
        await fsApi.writeText(root, file, json);
        await project.writeOrder(root, folderPath, [...siblings.map((n) => n.name), title]);
        await refreshTree();
        set((s) => ({ boards: { ...s.boards, [file]: json }, expanded: { ...s.expanded, [folderPath]: true, [mapFolder]: true } }));
        get().open(file);
      } catch (e) {
        notify(errorMessage(e));
      }
    },

    createDrawnMap: async (folderPath, options) => {
      if (inManuscript(folderPath)) return notify(MANUSCRIPT_RULE);
      const { root, tree } = get();
      const parent = findNode(tree, folderPath);
      if (!root || !parent || parent.kind !== "folder") return;
      const siblings = parent.children ?? [];
      const title = uniqueTitle(siblings, sanitizeName(options.title) || "Map", "folder");
      const mapFolder = joinPath(folderPath, title);
      try {
        await get().flush();
        await fsApi.makeDir(root, mapFolder);
        const drawing = emptyDrawing(options.size, options.theme);
        if (options.land) drawing.land = generateLand(drawing.width, drawing.height, options.land, drawing.seed);
        await fsApi.writeBinary(root, joinPath(mapFolder, "Map.jpg"), await drawingToImage(drawing));
        const file = joinPath(mapFolder, fileNameFor("Map", "map"));
        const json = JSON.stringify({ version: 1, image: "Map.jpg", pins: [], drawing } satisfies MapData);
        await fsApi.writeText(root, file, json);
        await project.writeOrder(root, folderPath, [...siblings.map((n) => n.name), title]);
        await refreshTree();
        set((s) => ({ boards: { ...s.boards, [file]: json }, expanded: { ...s.expanded, [folderPath]: true, [mapFolder]: true } }));
        get().open(file);
      } catch (e) {
        notify(errorMessage(e));
      }
    },

    /** Changes a character's name; their folder is renamed along with it when it carried the old name. */
    renameCharacter: async (cardId, name) => {
      const { characters, tree } = get();
      const character = characters.find((c) => c.id === cardId);
      const clean = name.trim();
      if (!character || !clean || clean === character.name) return;
      const folderPath = parentOf(cardId);
      const folder = findNode(tree, folderPath);
      if (folder && !isRootFolder(folderPath) && folder.title === character.name) await get().rename(folderPath, clean);
      else get().updateCharacter({ ...character, name: clean });
    },

    rename: async (path, title) => {
      const { root, tree } = get();
      const node = findNode(tree, path);
      const clean = sanitizeName(title);
      set({ renaming: null });
      if (!root || !node || isRootFolder(path) || !clean) return;

      const parent = parentOf(path);
      // Images keep their extension even when the writer doesn't type it.
      const newName =
        node.kind === "image" ? (isImageName(clean) ? clean : `${clean}.${extensionOf(node.name)}`) : fileNameFor(clean, node.kind);
      const newPath = joinPath(parent, newName);

      if (newName !== node.name) {
        const siblings = childrenOf(tree, parent);
        if (siblings.some((n) => n.path !== path && n.name.toLowerCase() === newName.toLowerCase())) {
          notify(t("“{name}” already exists in this folder.", { name: clean }));
          return;
        }
        try {
          await get().flush();
          await fsApi.move(root, path, newPath);
          await project.writeOrder(
            root,
            parent,
            siblings.map((n) => (n.path === path ? newName : n.name)),
          );
        } catch (e) {
          notify(errorMessage(e));
          return;
        }
        remap(path, newPath);
        remapCharacters(path, newPath);
        await refreshTree();
        // A character card refers to its pictures by file name, so follow the rename.
        if (node.kind === "image") {
          const card = get().characters.find((c) => parentOf(c.id) === parent);
          if (card && (card.image === node.name || card.gallery.includes(node.name))) {
            get().updateCharacter({ ...card, image: card.image === node.name ? newName : card.image, gallery: card.gallery.map((g) => (g === node.name ? newName : g)) });
          }
        }
      }

      // Renaming a character's folder renames the character.
      if (node.kind === "folder") {
        const card = get().characters.find((c) => parentOf(c.id) === newPath);
        if (card && card.name === node.title && card.name !== title.trim()) get().updateCharacter({ ...card, name: title.trim() });
      }
    },

    move: async (path, targetPath, position) => {
      const { root, tree } = get();
      const node = findNode(tree, path);
      const plan = planMove(tree, path, targetPath, position);
      if (!root || !node) return;
      if (!plan) {
        if (!isRootFolder(path) && !targetPath.startsWith(`${path}/`) && targetPath !== path) {
          notify(t("An item with that name already exists in the destination."));
        }
        return;
      }
      const newPath = joinPath(plan.destFolder, node.name);
      try {
        await get().flush();
        if (newPath !== path) await fsApi.move(root, path, newPath);
        await project.writeOrder(root, plan.destFolder, plan.order);
      } catch (e) {
        notify(errorMessage(e));
        return;
      }
      if (newPath !== path) {
        remap(path, newPath);
        remapCharacters(path, newPath);
      }
      set((s) => ({ expanded: { ...s.expanded, [plan.destFolder]: true } }));
      persistExpanded();
      await refreshTree();
    },

    remove: async (path) => {
      const { root, tree } = get();
      const node = findNode(tree, path);
      if (!root || !node || isRootFolder(path)) return;
      
      const inside = (p: string) => p === path || p.startsWith(`${path}/`);
      const question = node.kind === "folder" ? t("Delete “{name}” and everything inside it? This can't be undone.", { name: node.title }) : t("Delete “{name}”? This can't be undone.", { name: node.title });
      if (!(await confirmAction(question))) return;
      try {
        await get().flush();
        await fsApi.remove(root, path);
      } catch (e) {
        notify(errorMessage(e));
        return;
      }
      set((s) => {
        const keep = <T,>(record: Record<string, T>) =>
          Object.fromEntries(Object.entries(record).filter(([k]) => !inside(k)));
        return {
          docs: keep(s.docs),
          words: keep(s.words),
          boards: keep(s.boards),
          history: s.history.filter((v) => v.kind === "none" || !inside(v.path)),
          view: s.view.kind !== "none" && inside(s.view.path) ? { kind: "folder", path: parentOf(path) } : s.view,
        };
      });
      setCharacters(get().characters.filter((c) => !inside(c.id)));
      await refreshTree();
    },

    setDocText: (path, html) => {
      const { root } = get();
      if (!root) return;
      set((s) => ({ docs: { ...s.docs, [path]: html }, words: { ...s.words, [path]: countWords(htmlToText(html)) } }));
      schedule(`doc:${path}`, () => project.saveDocument(root, path, get().docs[path] ?? ""));
    },

    replaceTexts: (changes) => {
      const { root } = get();
      if (!root) return;
      set((s) => ({
        docs: { ...s.docs, ...changes },
        words: { ...s.words, ...Object.fromEntries(Object.entries(changes).map(([p, html]) => [p, countWords(htmlToText(html))])) },
        revision: s.revision + 1,
      }));
      for (const path of Object.keys(changes)) schedule(`doc:${path}`, () => project.saveDocument(root, path, get().docs[path] ?? ""));
    },

    restorePages: async (pages) => {
      const { root } = get();
      if (!root) return;
      await get().flush();
      try {
        for (const [path, html] of Object.entries(pages)) await project.saveDocument(root, path, html);
        await refreshTree();
        set((s) => ({
          docs: { ...s.docs, ...pages },
          words: { ...s.words, ...Object.fromEntries(Object.entries(pages).map(([p, html]) => [p, countWords(htmlToText(html))])) },
          revision: s.revision + 1,
        }));
      } catch (e) {
        notify(errorMessage(e));
      }
    },

    importFile: async (source, split) => {
      const { root } = get();
      if (!root) return 0;
      await get().flush();
      const fileName = source.split(/[\\/]/).pop() ?? "Imported";
      const ext = extensionOf(fileName) || "txt";
      const temp = `.import-tmp.${ext}`;
      let bytes: ArrayBuffer;
      await fsApi.importFile(root, temp, source);
      try {
        bytes = await fsApi.readBinary(root, temp);
      } finally {
        await fsApi.remove(root, temp).catch(() => undefined);
      }
      const base = sanitizeName(fileName.replace(/\.[^.]+$/, "")) || "Imported";
      const html = await fileToHtml(fileName, bytes);
      const parts = split ? splitByHeading(html, base) : html.trim() ? [{ title: base, html }] : [];
      if (!parts.length) throw new Error(t("There was no text to import in that file."));

      const manuscript = childrenOf(get().tree, "Manuscript");
      let folderPath = "Manuscript";
      let siblings = manuscript.map((n) => n.name);
      if (parts.length > 1) {
        const folderTitle = uniqueTitle(manuscript, base, "folder");
        folderPath = joinPath("Manuscript", folderTitle);
        await fsApi.makeDir(root, folderPath);
        await project.writeOrder(root, "Manuscript", [...siblings, folderTitle]);
        siblings = [];
      }
      const used = new Set(siblings.map((n) => n.toLowerCase()));
      const names: string[] = [];
      const created: Record<string, string> = {};
      for (const part of parts) {
        let title = sanitizeName(part.title) || "Untitled";
        const stem = title;
        for (let n = 2; used.has(fileNameFor(title, "document").toLowerCase()); n++) title = `${stem} ${n}`;
        const name = fileNameFor(title, "document");
        used.add(name.toLowerCase());
        names.push(name);
        created[joinPath(folderPath, name)] = part.html;
        await fsApi.writeText(root, joinPath(folderPath, name), part.html);
      }
      await project.writeOrder(root, folderPath, [...siblings, ...names]);
      await refreshTree();
      set((s) => ({
        docs: { ...s.docs, ...created },
        words: { ...s.words, ...Object.fromEntries(Object.entries(created).map(([p, h]) => [p, countWords(htmlToText(h))])) },
        expanded: { ...s.expanded, Manuscript: true, [folderPath]: true },
      }));
      get().open(Object.keys(created)[0]);
      return parts.length;
    },

    updateCharacter: (character) => {
      setCharacters(get().characters.map((c) => (c.id === character.id ? character : c)));
      const { root } = get();
      if (!root) return;
      schedule(`char:${character.id}`, () => {
        const latest = get().characters.find((c) => c.id === character.id);
        return latest ? project.saveCharacter(root, latest) : undefined;
      });
    },

    setClickOpens: (value) => {
      localStorage.setItem(CLICK_KEY, String(value));
      set({ clickOpensCharacter: value });
    },

    setTheme: (mode) => {
      applyTheme(mode, get().accent);
      set({ theme: mode });
    },

    setAccent: (accent) => {
      applyTheme(get().theme, accent);
      set({ accent });
    },

    setZoom: (zoom) => {
      const clamped = Math.min(200, Math.max(50, Math.round(zoom)));
      localStorage.setItem(ZOOM_KEY, String(clamped));
      set({ zoom: clamped });
    },

    toggleSidebar: () => {
      const sidebarOpen = !get().sidebarOpen;
      localStorage.setItem(SIDEBAR_OPEN_KEY, String(sidebarOpen));
      set({ sidebarOpen });
    },

    setSidebarWidth: (width) => {
      const clamped = Math.min(520, Math.max(200, Math.round(width)));
      localStorage.setItem(SIDEBAR_KEY, String(clamped));
      set({ sidebarWidth: clamped });
    },

    dismissNotice: () => set({ notice: null }),

    flush: async () => {
      const { root, docs, characters } = get();
      if (!root) return;
      const writes: Promise<unknown>[] = [];
      for (const [key, timer] of timers) {
        clearTimeout(timer);
        if (key.startsWith("doc:")) {
          const path = key.slice(4);
          writes.push(project.saveDocument(root, path, docs[path] ?? ""));
        } else if (key === "world") {
          writes.push(fsApi.writeText(root, WORLD_FILE, serializeWorld(get().world)));
        } else if (key.startsWith("board:")) {
          const path = key.slice(6);
          writes.push(fsApi.writeText(root, path, get().boards[path] ?? ""));
        } else {
          const character = characters.find((c) => c.id === key.slice(5));
          if (character) writes.push(project.saveCharacter(root, character));
        }
      }
      timers.clear();
      await Promise.all(writes);
      if (pendingSaves === 0) set({ saveState: "saved" });
    },
  };
});

applyTheme(getStoredTheme(), getStoredAccent());
window.addEventListener("blur", () => void useStore.getState().flush());
