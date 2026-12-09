// Writes the sample book to samples/ so it can be browsed and opened in Novara straight from the repository.
// Run with: npm run sample   (Node 22.6+ runs the TypeScript source directly.)
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SAMPLE_FOLDER, SAMPLE_ROOT_FOLDERS, sampleFiles } from "../src/lib/sample.ts";

const out = join(import.meta.dirname, "..", "samples", SAMPLE_FOLDER);

await rm(out, { recursive: true, force: true });
for (const name of SAMPLE_ROOT_FOLDERS) await mkdir(join(out, name), { recursive: true });
for (const file of sampleFiles()) {
  const target = join(out, ...file.path.split("/"));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, file.text, "utf8");
}
console.log(`Wrote ${out}`);
