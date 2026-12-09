import { fsApi, type ScanEntry } from "./api";
import { countWords } from "./mentions";
import { systemLanguageCode } from "./languages";
import { childrenOf, collect, fileNameFor, joinPath, kindOf, sanitizeName, titleOf, ROOT_FOLDERS } from "./tree";
import type { Character, ProjectMeta, TreeNode } from "./types";

export const newId = () => crypto.randomUUID();

const META_FILE = "book.json";
const ORDER_FILE = ".order.json";
const DICTIONARY_FILE = ".dictionary.json";

export interface LoadedProject {
  meta: ProjectMeta;
  tree: TreeNode[];
  characters: Character[];
  docs: Record<string, string>;
  words: Record<string, number>;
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

export async function createProject(parent: string, title: string, author: string): Promise<string> {
  const folder = `${sanitizeName(title) || "Untitled Book"}.book`;
  const root = `${parent.replace(/[\\/]+$/, "")}/${folder}`;
  if (await fsApi.exists(root, META_FILE)) throw new Error("A book already exists in that folder.");

  const meta: ProjectMeta = { version: 1, title, author, createdAt: new Date().toISOString(), language: systemLanguageCode() };
  await fsApi.writeText(root, META_FILE, json(meta));
  await Promise.all(ROOT_FOLDERS.map((name) => fsApi.makeDir(root, name)));
  await fsApi.makeDir(root, "Manuscript/Chapter 1");
  await fsApi.writeText(root, "Manuscript/Chapter 1/Scene 1.md", "");
  return root;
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
  if (!metaText) throw new Error("This folder is not a book (book.json is missing).");
  const meta = JSON.parse(metaText) as ProjectMeta;

  const tree = buildTree(await fsApi.scanTree(root));
  const docNodes = collect(tree, "document");
  const characterNodes = collect(tree, "character");
  const texts = await fsApi.readMany(
    root,
    [...docNodes, ...characterNodes].map((n) => n.path),
  );

  const docs: Record<string, string> = {};
  const words: Record<string, number> = {};
  docNodes.forEach((node, i) => {
    docs[node.path] = texts[i] ?? "";
    words[node.path] = countWords(docs[node.path]);
  });

  const characters = characterNodes
    .map((node, i) => parseCharacter(node.path, texts[docNodes.length + i]))
    .filter((c): c is Character => c !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  return { meta, tree, characters, docs, words, dictionary: await loadDictionary(root) };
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

/** Copies a picked image into the book's hidden assets folder and returns its book-relative path. */
export async function importImage(root: string, source: string): Promise<string> {
  const ext = source.split(".").pop()?.toLowerCase() ?? "png";
  const rel = `.assets/${newId()}.${ext}`;
  await fsApi.importFile(root, rel, source);
  return rel;
}

export { fileNameFor };
