// Assembles the website (website/) with the screenshots, logo and fonts it shares with the app into site-dist/,
// which the Pages workflow publishes. Preview locally with: npm run site && npm run site:preview
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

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

console.log(`Website assembled in ${path.relative(root, out)}/`);
