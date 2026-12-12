/** Version history: snapshots of every page of the book, kept in a hidden `.history` folder inside the book. */
import { fsApi } from "./api";
import { countWords } from "./mentions";
import { htmlToText } from "./text";
import { t } from "../i18n";

const DIR = ".history";
const INDEX = `${DIR}/index.json`;
/** Automatic snapshots are thinned to this many; ones you named or took yourself are never removed. */
const KEEP_AUTO = 20;
/** A new automatic snapshot is taken when opening a book if the last one is older than this. */
export const AUTO_EVERY_MS = 12 * 60 * 60 * 1000;

export interface SnapshotInfo {
  id: string;
  name: string;
  createdAt: number;
  auto: boolean;
  pages: number;
  words: number;
}

const wordsOf = (docs: Record<string, string>) => Object.values(docs).reduce((sum, html) => sum + countWords(htmlToText(html)), 0);

export async function listSnapshots(root: string): Promise<SnapshotInfo[]> {
  try {
    const parsed = JSON.parse((await fsApi.readText(root, INDEX)) ?? "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as SnapshotInfo[]).filter((s) => s && typeof s.id === "string").sort((a, b) => b.createdAt - a.createdAt) : [];
  } catch {
    return [];
  }
}

const saveIndex = (root: string, list: SnapshotInfo[]) => fsApi.writeText(root, INDEX, JSON.stringify(list, null, 2));

/** Keeps a copy of every page as it is now. */
export async function takeSnapshot(root: string, docs: Record<string, string>, name: string, auto = false): Promise<SnapshotInfo> {
  const info: SnapshotInfo = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name, createdAt: Date.now(), auto, pages: Object.keys(docs).length, words: wordsOf(docs) };
  await fsApi.writeText(root, `${DIR}/${info.id}.json`, JSON.stringify({ docs }));
  let list = [info, ...(await listSnapshots(root))];
  const autos = list.filter((s) => s.auto);
  if (autos.length > KEEP_AUTO) {
    const drop = new Set(autos.slice(KEEP_AUTO).map((s) => s.id));
    await Promise.all([...drop].map((id) => fsApi.remove(root, `${DIR}/${id}.json`).catch(() => undefined)));
    list = list.filter((s) => !drop.has(s.id));
  }
  await saveIndex(root, list);
  return info;
}

export async function loadSnapshot(root: string, id: string): Promise<Record<string, string>> {
  const text = await fsApi.readText(root, `${DIR}/${id}.json`);
  if (!text) throw new Error(t("This snapshot's file is missing."));
  const parsed = JSON.parse(text) as { docs?: Record<string, string> };
  return parsed.docs ?? {};
}

export async function deleteSnapshot(root: string, id: string): Promise<void> {
  await fsApi.remove(root, `${DIR}/${id}.json`).catch(() => undefined);
  await saveIndex(root, (await listSnapshots(root)).filter((s) => s.id !== id));
}

export async function renameSnapshot(root: string, id: string, name: string): Promise<void> {
  await saveIndex(root, (await listSnapshots(root)).map((s) => (s.id === id ? { ...s, name, auto: false } : s)));
}

export interface PageChange {
  path: string;
  kind: "changed" | "missing" | "added";
  /** Words in the snapshot's version and in the current one. */
  before: number;
  now: number;
}

/** How the book now differs from a snapshot: pages edited, deleted since, or created since. */
export function compareWithSnapshot(snapshot: Record<string, string>, current: Record<string, string>): PageChange[] {
  const words = (html: string | undefined) => (html === undefined ? 0 : countWords(htmlToText(html)));
  const out: PageChange[] = [];
  for (const [path, html] of Object.entries(snapshot)) {
    if (!(path in current)) out.push({ path, kind: "missing", before: words(html), now: 0 });
    else if (current[path] !== html) out.push({ path, kind: "changed", before: words(html), now: words(current[path]) });
  }
  for (const path of Object.keys(current)) if (!(path in snapshot) && (current[path] ?? "").trim()) out.push({ path, kind: "added", before: 0, now: words(current[path]) });
  return out.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}
