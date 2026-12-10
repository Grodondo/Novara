/** Search and replace across every page of the book. Only the words in the text are touched, never the formatting around them. */

export interface FindOptions {
  query: string;
  matchCase: boolean;
  wholeWord: boolean;
}

export interface PageHits {
  path: string;
  count: number;
  /** A few lines of context around the first matches. */
  excerpts: { before: string; match: string; after: string }[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The pattern for a search, or null when there is nothing to look for. */
export function patternFor(o: FindOptions): RegExp | null {
  if (!o.query) return null;
  const body = escape(o.query);
  const source = o.wholeWord ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body;
  return new RegExp(source, `gu${o.matchCase ? "" : "i"}`);
}

function textNodes(html: string): { doc: Document; nodes: Text[] } {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const nodes: Text[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  return { doc, nodes };
}

/** How many times the search matches in one page, with a few excerpts. */
export function findInHtml(html: string, o: FindOptions, maxExcerpts = 3): Omit<PageHits, "path"> {
  const pattern = patternFor(o);
  if (!pattern) return { count: 0, excerpts: [] };
  const { nodes } = textNodes(html);
  let count = 0;
  const excerpts: PageHits["excerpts"] = [];
  for (const node of nodes) {
    const text = node.nodeValue ?? "";
    for (const m of text.matchAll(pattern)) {
      count++;
      if (excerpts.length < maxExcerpts) {
        const at = m.index ?? 0;
        excerpts.push({ before: text.slice(Math.max(0, at - 36), at), match: m[0], after: text.slice(at + m[0].length, at + m[0].length + 48) });
      }
    }
  }
  return { count, excerpts };
}

/** The page's HTML with every match replaced, and how many there were. */
export function replaceInHtml(html: string, o: FindOptions, replacement: string): { html: string; count: number } {
  const pattern = patternFor(o);
  if (!pattern) return { html, count: 0 };
  const { doc, nodes } = textNodes(html);
  let count = 0;
  for (const node of nodes) {
    const text = node.nodeValue ?? "";
    const next = text.replace(pattern, () => {
      count++;
      return replacement;
    });
    if (next !== text) node.nodeValue = next;
  }
  return count ? { html: doc.body.innerHTML, count } : { html, count: 0 };
}

/** Every page with a match. */
export function findInDocs(docs: Record<string, string>, o: FindOptions, include: (path: string) => boolean = () => true): PageHits[] {
  if (!o.query) return [];
  const hits: PageHits[] = [];
  for (const [path, html] of Object.entries(docs)) {
    if (!include(path)) continue;
    const found = findInHtml(html, o);
    if (found.count) hits.push({ path, ...found });
  }
  return hits;
}
