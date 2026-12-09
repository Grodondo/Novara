import type { Align, Block, Inline } from "./ir";

const ALIGNS: Align[] = ["center", "right", "justify"];

function alignOf(el: Element): Align | undefined {
  const style = el.getAttribute("style") ?? "";
  const value = (/text-align:\s*(\w+)/i.exec(style)?.[1] ?? el.getAttribute("align") ?? "").toLowerCase();
  return ALIGNS.find((a) => a === value);
}

function inlines(nodes: ArrayLike<Node>): Inline[] {
  const out: Inline[] = [];
  for (const node of Array.from(nodes)) {
    if (node.nodeType === 3) {
      const text = node.textContent ?? "";
      if (text) out.push({ t: "text", text });
      continue;
    }
    if (node.nodeType !== 1) continue;
    const el = node as Element;
    const children = () => inlines(el.childNodes);
    switch (el.tagName.toLowerCase()) {
      case "strong":
      case "b":
        out.push({ t: "strong", c: children() });
        break;
      case "em":
      case "i":
        out.push({ t: "em", c: children() });
        break;
      case "u":
        out.push({ t: "u", c: children() });
        break;
      case "s":
      case "del":
      case "strike":
        out.push({ t: "del", c: children() });
        break;
      case "code":
        out.push({ t: "code", text: el.textContent ?? "" });
        break;
      case "br":
        out.push({ t: "br" });
        break;
      default:
        // Spans (font, colour, highlight), links and the like: keep the text, drop the styling.
        out.push(...children());
    }
  }
  return out;
}

const hasText = (list: Inline[]): boolean =>
  list.some((i) => (i.t === "text" || i.t === "code" ? i.text.trim() !== "" : i.t === "br" ? false : hasText(i.c)));

function blocks(nodes: ArrayLike<Node>): Block[] {
  const out: Block[] = [];
  let loose: Node[] = [];
  const flushLoose = () => {
    const c = inlines(loose);
    if (hasText(c)) out.push({ t: "p", c });
    loose = [];
  };

  for (const node of Array.from(nodes)) {
    const el = node.nodeType === 1 ? (node as Element) : null;
    const tag = el?.tagName.toLowerCase();
    if (!el || !tag || !["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "ul", "ol", "hr", "pre", "div", "img"].includes(tag)) {
      loose.push(node);
      continue;
    }
    flushLoose();
    if (tag === "p") {
      const c = inlines(el.childNodes);
      // Empty paragraphs are spacing, which the book's typography replaces.
      if (hasText(c)) out.push({ t: "p", c, align: alignOf(el) });
    } else if (/^h[1-6]$/.test(tag)) {
      const c = inlines(el.childNodes);
      if (hasText(c)) out.push({ t: "h", level: Math.min(3, Number(tag[1])), c, align: alignOf(el) });
    } else if (tag === "blockquote") {
      const inner = blocks(el.childNodes);
      if (inner.length) out.push({ t: "quote", c: inner });
    } else if (tag === "ul" || tag === "ol") {
      const items = Array.from(el.children)
        .filter((li) => li.tagName.toLowerCase() === "li")
        .map((li) => blocks(li.childNodes))
        .filter((item) => item.length);
      if (items.length) out.push({ t: "list", ordered: tag === "ol", items });
    } else if (tag === "hr") {
      out.push({ t: "hr" });
    } else if (tag === "img") {
      const asset = el.getAttribute("data-asset");
      if (asset) {
        const width = Number(el.getAttribute("data-width"));
        const align = el.getAttribute("data-align");
        out.push({ t: "img", asset, alt: el.getAttribute("alt") ?? "", width: width >= 5 && width <= 100 ? width : 60, align: align === "left" || align === "right" ? align : "center" });
      }
    } else if (tag === "pre") {
      out.push({ t: "code", text: el.textContent ?? "" });
    } else {
      out.push(...blocks(el.childNodes));
    }
  }
  flushLoose();
  return out;
}

/** Reads a document's HTML into the book model used by every exporter. */
export function parseHtml(html: string): Block[] {
  if (!html.trim()) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  return blocks(doc.body.childNodes);
}
