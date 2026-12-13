// Assembles the website (website/) with the screenshots, logo and fonts it shares with the app into site-dist/,
// which the Pages workflow publishes. Preview locally with: npm run site && npm run site:preview
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildMatcher, countMentions } from "../src/lib/mentions.ts";
import { htmlToText } from "../src/lib/text.ts";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "site-dist");
const from = (...p) => path.join(root, ...p);

rmSync(out, { recursive: true, force: true });
cpSync(from("website"), out, { recursive: true });

mkdirSync(path.join(out, "images"), { recursive: true });
cpSync(from("docs", "images"), path.join(out, "images"), { recursive: true });
cpSync(from("branding", "logo.png"), path.join(out, "logo.png"));

// The app's own typefaces, so the site looks like Novara and loads nothing from third parties.
mkdirSync(path.join(out, "fonts"), { recursive: true });
const fonts = {
  "literata.woff2": ["@fontsource-variable", "literata", "files", "literata-latin-opsz-normal.woff2"],
  "literata-italic.woff2": ["@fontsource-variable", "literata", "files", "literata-latin-opsz-italic.woff2"],
  "source-sans-3.woff2": ["@fontsource-variable", "source-sans-3", "files", "source-sans-3-latin-wght-normal.woff2"],
};
for (const [name, source] of Object.entries(fonts)) cpSync(from("node_modules", ...source), path.join(out, "fonts", name));

// The cast of the sample book, for the character cards that fan out on the home page. Read from the sample's
// own card files and counted with the app's own name matching, so the site shows exactly what Novara would.
const book = from("samples", "The Salt Road (sample).book");
const htmlFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? htmlFiles(path.join(dir, e.name)) : e.name.endsWith(".html") ? [path.join(dir, e.name)] : [],
  );
const texts = htmlFiles(book).map((f) => htmlToText(readFileSync(f, "utf8")));
const cast = {};
mkdirSync(path.join(out, "cast"), { recursive: true });
for (const folder of readdirSync(path.join(book, "Characters"))) {
  const dir = path.join(book, "Characters", folder);
  const card = JSON.parse(readFileSync(path.join(dir, "Character card.character.json"), "utf8"));
  const matcher = buildMatcher([{ ...card, id: folder, highlight: true }]);
  let scenes = 0;
  let mentions = 0;
  for (const text of texts) {
    const n = countMentions(text, matcher).get(folder) ?? 0;
    if (n) (scenes += 1), (mentions += n);
  }
  const slug = folder.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const gallery = (card.gallery ?? []).map((name, i) => {
    const file = `${slug}-${i + 1}${path.extname(name)}`;
    cpSync(path.join(dir, name), path.join(out, "cast", file));
    return `cast/${file}`;
  });
  const { notes, highlight, ...shown } = card;
  cast[folder] = { ...shown, gallery, scenes, mentions };
}
writeFileSync(path.join(out, "cast.json"), JSON.stringify(cast));

console.log(`Website assembled in ${path.relative(root, out)}/`);
