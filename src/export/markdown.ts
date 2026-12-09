import { marked, type Token, type Tokens } from "marked";
import type { Block, Inline } from "./ir";

function inlines(tokens: Token[] | undefined): Inline[] {
  const out: Inline[] = [];
  for (const token of tokens ?? []) {
    switch (token.type) {
      case "text":
      case "escape": {
        const t = token as Tokens.Text;
        if (t.tokens?.length) out.push(...inlines(t.tokens));
        else out.push({ t: "text", text: t.text });
        break;
      }
      case "strong":
      case "em":
      case "del":
        out.push({ t: token.type, c: inlines((token as Tokens.Strong).tokens) });
        break;
      case "codespan":
        out.push({ t: "code", text: (token as Tokens.Codespan).text });
        break;
      case "br":
        out.push({ t: "br" });
        break;
      case "link":
        out.push(...inlines((token as Tokens.Link).tokens));
        break;
      default:
        // Raw HTML and images are not part of a manuscript.
        break;
    }
  }
  return out;
}

function blocks(tokens: Token[]): Block[] {
  const out: Block[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "paragraph": {
        const c = inlines((token as Tokens.Paragraph).tokens);
        if (c.length) out.push({ t: "p", c });
        break;
      }
      case "text": {
        const c = inlines((token as Tokens.Text).tokens ?? [token]);
        if (c.length) out.push({ t: "p", c });
        break;
      }
      case "heading":
        out.push({ t: "h", level: Math.min(3, (token as Tokens.Heading).depth), c: inlines((token as Tokens.Heading).tokens) });
        break;
      case "blockquote":
        out.push({ t: "quote", c: blocks((token as Tokens.Blockquote).tokens) });
        break;
      case "list": {
        const list = token as Tokens.List;
        out.push({ t: "list", ordered: list.ordered, items: list.items.map((item) => blocks(item.tokens)) });
        break;
      }
      case "hr":
        out.push({ t: "hr" });
        break;
      case "code":
        out.push({ t: "code", text: (token as Tokens.Code).text });
        break;
      default:
        break;
    }
  }
  return out;
}

export function parseMarkdown(markdown: string): Block[] {
  return blocks(marked.lexer(markdown));
}
