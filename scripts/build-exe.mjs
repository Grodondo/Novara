// Rebuilds the standalone Windows exe from the current code, so it always shows the latest changes.
// Usage: npm run exe [-- --no-launch]
import { spawnSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const exe = path.join(root, "src-tauri", "target", "release", "novara.exe");
const launch = !process.argv.includes("--no-launch");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ps = (script) => spawnSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).stdout.trim();
const running = () => ps(`(Get-Process novara -ErrorAction SilentlyContinue | Measure-Object).Count`) !== "0";

if (process.platform !== "win32") {
  console.error("This script builds the Windows exe. On other systems use: npm run tauri build");
  process.exit(1);
}

if (running()) {
  console.log("Novara is open: closing it so the exe can be replaced (unsaved text is saved first)...");
  ps(`Get-Process novara -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }`);
  for (let i = 0; i < 16 && running(); i++) await sleep(500);
  if (running()) {
    console.error("Novara is still open. Close it and run this again.");
    process.exit(1);
  }
}

const build = spawnSync("npx", ["tauri", "build", "--no-bundle"], { cwd: root, stdio: "inherit", shell: true });
if (build.status !== 0 || !existsSync(exe)) {
  console.error("The build failed.");
  process.exit(build.status ?? 1);
}

console.log(`\nUpdated: ${exe}`);
if (launch) {
  spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
  console.log("Launched Novara.");
}
