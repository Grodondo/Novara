import { marked } from "marked";
import { fsApi, type ScanEntry } from "./api";
import { countWords } from "./mentions";
import { systemLanguageCode } from "./languages";
import { htmlToText } from "./text";
import { structureOf, type NewBookOptions } from "./newBook";
import { childrenOf, collect, fileNameFor, findNode, joinPath, kindOf, parentOf, sanitizeName, titleOf, uniqueFileName, ROOT_FOLDERS } from "./tree";
import type { Character, ProjectMeta, TreeNode } from "./types";
import { t } from "../i18n";

export const newId = () => crypto.randomUUID();

const META_FILE = "book.json";
const ORDER_FILE = ".order.json";
const DICTIONARY_FILE = ".dictionary.json";

/** File name of the card created inside every new character folder. */
/** File name of a character's card. Kept in English on disk so books open the same in any language; shown translated. */
export const CARD_NAME = "Character card";

export interface LoadedProject {
  meta: ProjectMeta;
  tree: TreeNode[];
  characters: Character[];
  docs: Record<string, string>;
  words: Record<string, number>;
  /** Canvas and map files as raw JSON, by path. */
  boards: Record<string, string>;
  dictionary: string[];
}

export function emptyCharacter(id: string, name: string): Character {
  const palette = ["#9b3d2e", "#2f5d8a", "#587a45", "#7d4f7d", "#a8801f", "#2c7a72"];
  return {
    id,
    name,
    aliases: [],
    role: "",
    age: "",
    summary: "",
    appearance: "",
    personality: "",
    backstory: "",
    notes: "",
    color: palette[Math.floor(Math.random() * palette.length)],
    highlight: true,
    gallery: [],
    fields: [],
  };
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

export function buildTree(entries: ScanEntry[], parent = ""): TreeNode[] {
  const nodes = entries.flatMap((entry) => {
    const kind = kindOf(entry.name, entry.is_dir);
    if (!kind) return [];
    const path = joinPath(parent, entry.name);
    const node: TreeNode = { path, name: entry.name, title: titleOf(entry.name, kind), kind };
    if (kind === "folder") node.children = buildTree(entry.children, path);
    return [node];
  });
  if (parent !== "") return nodes;
  // The default sections always lead, in a fixed order; anything else follows.
  const rank = (n: TreeNode) => {
    const i = (ROOT_FOLDERS as readonly string[]).indexOf(n.name);
    return i < 0 ? ROOT_FOLDERS.length : i;
  };
  return nodes.sort((a, b) => rank(a) - rank(b));
}

export async function createProject(parent: string, title: string, author: string, language?: string, options: NewBookOptions = {}): Promise<string> {
  const folder = `${sanitizeName(title) || t("Untitled Book")}.book`;
  const root = `${parent.replace(/[\\/]+$/, "")}/${folder}`;
  if (await fsApi.exists(root, META_FILE)) throw new Error(t("A book already exists in that folder."));

  const meta: ProjectMeta = { version: 1, title, author, createdAt: new Date().toISOString(), language: language ?? systemLanguageCode() };
  if (options.subtitle) meta.subtitle = options.subtitle;
  if (options.coverColor) meta.coverColor = options.coverColor;
  if (options.goals?.daily || options.goals?.total) meta.goals = { daily: options.goals.daily, total: options.goals.total };
  if (options.spellcheck === false || options.autocorrect === false) {
    meta.writing = { ...(options.spellcheck === false ? { spellcheck: false } : {}), ...(options.autocorrect === false ? { autocorrect: false } : {}) };
  }
  await fsApi.writeText(root, META_FILE, json(meta));
  await Promise.all(ROOT_FOLDERS.map((name) => fsApi.makeDir(root, name)));
  for (const page of structureOf(options.structure).pages) await fsApi.writeText(root, page, "");
  // Keep the starting pages in the order of the chosen structure (folders would otherwise sort before pages).
  const top = [...new Set(structureOf(options.structure).pages.map((p) => p.split("/")[1]))];
  await writeOrder(root, "Manuscript", top);
  return root;
}

/** Books from the first versions stored documents as Markdown; convert them to HTML once. */
async function migrateMarkdownDocuments(root: string, entries: ScanEntry[], parent = ""): Promise<boolean> {
  let changed = false;
  for (const entry of entries) {
    const path = joinPath(parent, entry.name);
    if (entry.is_dir) {
      changed = (await migrateMarkdownDocuments(root, entry.children, path)) || changed;
    } else if (entry.name.endsWith(".md")) {
      const html = marked.parse((await fsApi.readText(root, path)) ?? "", { async: false });
      const target = path.slice(0, -3) + ".html";
      if (!(await fsApi.exists(root, target))) {
        await fsApi.writeText(root, target, html);
        await fsApi.remove(root, path);
        changed = true;
      }
    }
  }
  return changed;
}

/** A picture called "portrait" in a character's folder is their portrait, even if the card does not name it. */
function withFolderPortrait(tree: TreeNode[], character: Character): Character {
  if (character.image) return character;
  const found = findNode(tree, parentOf(character.id))?.children?.find((n) => n.kind === "image" && /^portrait\./i.test(n.name));
  return found ? { ...character, image: found.name } : character;
}

function parseCharacter(path: string, text: string | null): Character | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<Character>;
    const fallbackName = titleOf(path.split("/").pop() ?? "", "character");
    return { ...emptyCharacter(path, raw.name ?? fallbackName), ...raw, id: path };
  } catch {
    return null;
  }
}

export async function loadProject(root: string): Promise<LoadedProject> {
  const metaText = await fsApi.readText(root, META_FILE);
  if (!metaText) throw new Error(t("This folder is not a book (book.json is missing)."));
  const meta = JSON.parse(metaText) as ProjectMeta;

  let entries = await fsApi.scanTree(root);
  if (await migrateMarkdownDocuments(root, entries)) entries = await fsApi.scanTree(root);
  const tree = buildTree(entries);
  const docNodes = collect(tree, "document");
  const characterNodes = collect(tree, "character");
  const boardNodes = [...collect(tree, "canvas"), ...collect(tree, "map")];
  const texts = await fsApi.readMany(
    root,
    [...docNodes, ...characterNodes, ...boardNodes].map((n) => n.path),
  );

  const docs: Record<string, string> = {};
  const words: Record<string, number> = {};
  docNodes.forEach((node, i) => {
    docs[node.path] = texts[i] ?? "";
    words[node.path] = countWords(htmlToText(docs[node.path]));
  });

  const characters = characterNodes
    .map((node, i) => parseCharacter(node.path, texts[docNodes.length + i]))
    .filter((c): c is Character => c !== null)
    .map((c) => withFolderPortrait(tree, c))
    .sort((a, b) => a.name.localeCompare(b.name));

  const boards: Record<string, string> = {};
  boardNodes.forEach((node, i) => (boards[node.path] = texts[docNodes.length + characterNodes.length + i] ?? ""));

  return { meta, tree, characters, docs, words, boards, dictionary: await loadDictionary(root) };
}

async function loadDictionary(root: string): Promise<string[]> {
  try {
    const parsed = JSON.parse((await fsApi.readText(root, DICTIONARY_FILE)) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((w): w is string => typeof w === "string") : [];
  } catch {
    return [];
  }
}

export const saveDictionary = (root: string, words: string[]) => fsApi.writeText(root, DICTIONARY_FILE, json(words));
export const saveMeta = (root: string, meta: ProjectMeta) => fsApi.writeText(root, META_FILE, json(meta));

export const scanTree = async (root: string) => buildTree(await fsApi.scanTree(root));

export const saveDocument = (root: string, path: string, text: string) => fsApi.writeText(root, path, text);

export const saveCharacter = (root: string, character: Character) => {
  const { id, ...data } = character;
  void id;
  return fsApi.writeText(root, character.id, json(data));
};

export const writeOrder = (root: string, folderPath: string, names: string[]) =>
  fsApi.writeText(root, joinPath(folderPath, ORDER_FILE), json(names));

/** Names of a folder's children in display order. */
export const orderOf = (tree: TreeNode[], folderPath: string) => childrenOf(tree, folderPath).map((n) => n.name);

/**
 * Copies a picked image into a folder of the book, next to the documents it belongs to.
 * Returns the file name it was saved under.
 */
export async function importImage(root: string, folder: TreeNode, source: string): Promise<string> {
  const original = source.split(/[\\/]/).pop() ?? "image.png";
  const dot = original.lastIndexOf(".");
  const base = sanitizeName(dot > 0 ? original.slice(0, dot) : original) || "image";
  const ext = dot > 0 ? original.slice(dot).toLowerCase() : ".png";
  const name = uniqueFileName(folder.children ?? [], base + ext);
  await fsApi.importFile(root, joinPath(folder.path, name), source);
  return name;
}

/** Creates a character: a folder named after them holding their character card. Returns the card's path. */
export async function createCharacterFiles(root: string, folderPath: string, name: string): Promise<{ card: Character }> {
  const cardPath = joinPath(folderPath, fileNameFor(CARD_NAME, "character"));
  await fsApi.makeDir(root, folderPath);
  const card = emptyCharacter(cardPath, name);
  await saveCharacter(root, card);
  return { card };
}

export { fileNameFor };
