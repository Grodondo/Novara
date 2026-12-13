import { openUrl } from "@tauri-apps/plugin-opener";

/** Where Novara's code, releases and issue tracker live. */
export const REPO_URL = "https://github.com/Grodondo/Novara";

/** Opens a web page in the system browser (or a new tab when running outside the desktop app). */
export async function openExternal(url: string): Promise<void> {
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}
