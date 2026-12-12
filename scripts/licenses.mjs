// Gathers the license texts of everything Novara ships (npm packages bundled into the app, Rust crates compiled
// into it) into public/third-party-licenses.txt, which the app shows under Help → About → Third-party licenses.
// Run after adding or updating dependencies: npm run licenses
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const LICENSE_FILE = /^(licen[cs]e|copying|notice|ofl|unlicense)([-._].*)?$/i;

/** The license and notice files at the top of a package folder. */
function licenseTexts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENSE_FILE.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => readFileSync(path.join(dir, e.name), "utf8").replace(/\r\n/g, "\n").trim())
    .filter(Boolean);
}

/** npm packages that end up in the app: everything in the lockfile that is not a development tool. */
function npmPackages() {
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  return Object.entries(lock.packages)
    .filter(([where, p]) => where && !p.dev && !p.devOptional)
    .map(([where, p]) => ({ name: where.split("node_modules/").pop(), version: p.version, license: p.license ?? "", dir: path.join(root, where) }));
}

/** Rust crates compiled into the app: the normal (not build or test) dependencies of the novara crate, on every platform. */
function rustPackages() {
  const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--manifest-path", path.join(root, "src-tauri", "Cargo.toml")], { encoding: "utf8", maxBuffer: 1 << 28 }));
  const byId = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const seen = new Set();
  const queue = [meta.resolve.root];
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const dep of nodes.get(id)?.deps ?? []) if (dep.dep_kinds.some((k) => k.kind === null)) queue.push(dep.pkg);
  }
  seen.delete(meta.resolve.root);
  return [...seen].map((id) => byId.get(id)).map((p) => ({ name: p.name, version: p.version, license: p.license ?? "", dir: path.dirname(p.manifest_path) }));
}

const packages = [...npmPackages(), ...rustPackages()];
const groups = new Map(); // license text -> package names
const noText = [];
for (const p of packages) {
  const texts = licenseTexts(p.dir);
  const label = `${p.name} ${p.version}${p.license ? ` (${p.license})` : ""}`;
  if (!texts.length) {
    noText.push(label);
    continue;
  }
  const key = texts.join("\n\n-----\n\n");
  groups.set(key, [...(groups.get(key) ?? []), label]);
}

const rule = "=".repeat(78);
const notice = readFileSync(path.join(root, "NOTICE.md"), "utf8").replace(/\r\n/g, "\n").trim();
const sections = [...groups.entries()]
  .map(([text, names]) => ({ text, names: [...new Set(names)].sort() }))
  .sort((a, b) => a.names[0].localeCompare(b.names[0]))
  .map(({ text, names }) => `${rule}\n${names.join("\n")}\n${rule}\n\n${text}`);

const out = [
  "Novara third-party licenses",
  "",
  notice,
  "",
  `The full license texts of the ${packages.length} packages Novara includes follow. Packages with the same license text are listed together.`,
  "",
  ...sections,
  ...(noText.length ? [`${rule}\nPackages that ship no separate license file (license as declared by the package)\n${rule}\n\n${[...new Set(noText)].sort().join("\n")}`] : []),
  "",
].join("\n");

writeFileSync(path.join(root, "public", "third-party-licenses.txt"), out);
console.log(`Wrote public/third-party-licenses.txt: ${packages.length} packages, ${sections.length} distinct license texts, ${(out.length / 1024).toFixed(0)} KB.`);
