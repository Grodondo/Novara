// Lists every text the app shows through t()/plural(), so translations can be checked for gaps.
// Usage: node scripts/i18n-keys.mjs            -> prints the keys as JSON
//        node scripts/i18n-keys.mjs --missing  -> prints, per language, the keys that are not translated yet
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src", import.meta.url));

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "i18n" ? [] : files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const STRING = String.raw`"((?:[^"\\]|\\.)*)"`;
const patterns = [new RegExp(String.raw`\bt\(\s*` + STRING, "g"), new RegExp(String.raw`\bplural\([^,]+,\s*` + STRING + String.raw`,\s*` + STRING, "g")];

export function collectKeys() {
  const keys = new Set();
  for (const file of [...files(src), join(src, "i18n", "index.ts")]) {
    const text = readFileSync(file, "utf8");
    for (const re of patterns) for (const m of text.matchAll(re)) for (const s of m.slice(1)) if (s !== undefined) keys.add(JSON.parse(`"${s}"`));
  }
  // Font group names are translated where they are shown (t(group)).
  const fonts = readFileSync(join(src, "lib", "fonts.ts"), "utf8").match(/FontGroup = ([^;]+);/);
  for (const m of fonts?.[1].matchAll(/"([^"]+)"/g) ?? []) keys.add(m[1]);
  return [...keys].sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const keys = collectKeys();
  if (process.argv.includes("--missing")) {
    for (const lang of ["es", "fr", "de", "pt", "it", "zh", "ja"]) {
      const text = readFileSync(join(src, "i18n", `${lang}.ts`), "utf8");
      const missing = keys.filter((k) => !text.includes(JSON.stringify(k)));
      console.log(`${lang}: ${missing.length} missing`);
      if (process.argv.includes("--list")) for (const k of missing) console.log("  " + JSON.stringify(k));
    }
  } else console.log(JSON.stringify(keys, null, 1));
}
