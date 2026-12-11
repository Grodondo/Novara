// Writes the sample book to samples/ so it can be browsed and opened in Novara straight from the repository.
// Run with: npm run sample   (Node 22.6+ runs the TypeScript source directly.)
// Portrait pictures you drop into a character's folder (a file called Portrait.png, .jpg, …) are kept.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SAMPLE_FOLDER, SAMPLE_ROOT_FOLDERS, sampleFiles } from "../src/lib/sample.ts";

const out = join(import.meta.dirname, "..", "samples", SAMPLE_FOLDER);

const portraits = [];
try {
  for (const name of await readdir(join(out, "Characters"))) {
    for (const file of await readdir(join(out, "Characters", name)).catch(() => [])) {
      if (/^portrait\./i.test(file)) portraits.push({ path: join(out, "Characters", name, file), data: await readFile(join(out, "Characters", name, file)) });
    }
  }
} catch {
  /* first run: nothing to keep */
}

await rm(out, { recursive: true, force: true });
for (const name of SAMPLE_ROOT_FOLDERS) await mkdir(join(out, name), { recursive: true });
for (const file of sampleFiles()) {
  const target = join(out, ...file.path.split("/"));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, file.text, "utf8");
}
for (const p of portraits) {
  await mkdir(dirname(p.path), { recursive: true });
  await writeFile(p.path, p.data);
}
console.log(`Wrote ${out}${portraits.length ? ` (kept ${portraits.length} portrait${portraits.length === 1 ? "" : "s"})` : ""}`);
