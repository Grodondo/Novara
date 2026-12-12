/** Turns a Word, EPUB, Markdown, text or HTML file into pages for the book. */
import { marked } from "marked";
import { t } from "../i18n";

export const IMPORT_EXTENSIONS = ["docx", "epub", "md", "markdown", "txt", "html", "htm"];

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Drops what the editor has no use for (pictures that came inside a Word file, scripts, styles). */
export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll("img, script, style, iframe, object").forEach((n) => n.remove());
  doc.body.querySelectorAll("[style], [class], [id]").forEach((n) => {
    n.removeAttribute("style");
    n.removeAttribute("class");
    n.removeAttribute("id");
  });
  doc.body.querySelectorAll("p").forEach((p) => {
    if (!p.textContent?.trim() && !p.querySelector("br")) p.remove();
  });
  return doc.body.innerHTML.trim();
}

/** The reading text of an EPUB: its chapters in reading order (the contents page and pictures are left out). */
export async function epubToHtml(bytes: ArrayBuffer): Promise<string> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes);
  const parse = (text: string, type: DOMParserSupportedType) => new DOMParser().parseFromString(text, type);
  const read = async (path: string) => (await zip.file(path)?.async("string")) ?? null;

  const container = await read("META-INF/container.xml");
  const opfPath = container ? parse(container, "application/xml").querySelector("rootfile")?.getAttribute("full-path") : null;
  const opfText = opfPath ? await read(opfPath) : null;
  if (!opfPath || !opfText) throw new Error(t("This EPUB has no readable contents."));
  const opf = parse(opfText, "application/xml");
  const base = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";

  const items = new Map<string, { href: string; props: string }>();
  opf.querySelectorAll("manifest > item").forEach((item) => {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (id && href) items.set(id, { href, props: item.getAttribute("properties") ?? "" });
  });

  const chapters: string[] = [];
  for (const ref of Array.from(opf.querySelectorAll("spine > itemref"))) {
    const item = items.get(ref.getAttribute("idref") ?? "");
    if (!item || item.props.includes("nav") || ref.getAttribute("linear") === "no") continue;
    const path = new URL(item.href, `http://epub/${base}`).pathname.slice(1);
    const text = await read(decodeURIComponent(path));
    if (!text) continue;
    const body = parse(text, "text/html").body;
    // The cover, title page, copyright and dedication that Novara itself writes are not part of the story.
    body?.querySelectorAll("section.cover, section.title-page, section.copyright, section.dedication, nav").forEach((n) => n.remove());
    if (body?.textContent?.trim()) chapters.push(body.innerHTML);
  }
  if (!chapters.length) throw new Error(t("This EPUB has no text to import."));
  return cleanHtml(chapters.join("\n"));
}

/** The text of a file as HTML. */
export async function fileToHtml(name: string, bytes: ArrayBuffer): Promise<string> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const text = () => new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  if (ext === "docx") {
    const mammoth = (await import("mammoth")).default;
    const result = await mammoth.convertToHtml({ arrayBuffer: bytes });
    return cleanHtml(result.value);
  }
  if (ext === "epub") return epubToHtml(bytes);
  if (ext === "md" || ext === "markdown") return cleanHtml(marked.parse(text(), { async: false }));
  if (ext === "html" || ext === "htm") {
    const doc = new DOMParser().parseFromString(text(), "text/html");
    return cleanHtml(doc.body.innerHTML);
  }
  return cleanHtml(
    text()
      .split(/\r?\n\s*\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${escapeHtml(p).replace(/\r?\n/g, "<br>")}</p>`)
      .join(""),
  );
}

export interface ImportPart {
  title: string;
  html: string;
}

/**
 * Cuts a file into one page per chapter: at its top-level headings (Heading 1, or Heading 2 when there are no Heading 1s).
 * The heading becomes the page's title. A file with no headings stays whole, titled `fallback`.
 */
export function splitByHeading(html: string, fallback: string): ImportPart[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const level = doc.body.querySelector("h1") ? "H1" : doc.body.querySelector("h2") ? "H2" : null;
  if (!level) return html.trim() ? [{ title: fallback, html }] : [];
  const parts: { title: string; nodes: string[] }[] = [];
  let current: { title: string; nodes: string[] } | null = null;
  for (const node of Array.from(doc.body.children)) {
    if (node.tagName === level) {
      current = { title: node.textContent?.trim() || fallback, nodes: [] };
      parts.push(current);
    } else {
      if (!current) {
        current = { title: fallback, nodes: [] };
        parts.push(current);
      }
      current.nodes.push(node.outerHTML);
    }
  }
  return parts.map((p) => ({ title: p.title, html: p.nodes.join("") })).filter((p) => p.html.trim());
}
