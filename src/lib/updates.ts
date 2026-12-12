import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { t } from "../i18n";
import { useStore } from "./store";

const AUTO_KEY = "check-updates";

/** Whether Novara looks for a new version when it starts (on unless the writer turned it off). */
export function autoCheckOn(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setAutoCheck(on: boolean) {
  try {
    localStorage.setItem(AUTO_KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
  useUpdates.setState({ auto: on });
}

interface UpdatesState {
  auto: boolean;
  /** A newer version waiting to be installed, once found. */
  available: Update | null;
  installing: boolean;
  /** 0 to 1 while downloading, when the size is known. */
  progress: number | null;
  dismiss: () => void;
}

export const useUpdates = create<UpdatesState>((set) => ({
  auto: autoCheckOn(),
  available: null,
  installing: false,
  progress: null,
  dismiss: () => set({ available: null }),
}));

/**
 * Asks the GitHub release whether there is a newer version. Quietly does nothing outside the desktop app or when offline,
 * unless `manual` (Help → Check for updates), which reports the outcome either way.
 */
export async function checkForUpdates(manual = false): Promise<void> {
  const { notify } = useStore.getState();
  try {
    const update = await check();
    if (update) useUpdates.setState({ available: update });
    else if (manual) notify(t("You have the latest version of Novara ({version}).", { version: APP_VERSION }));
  } catch (e) {
    if (manual) notify(t("Could not check for updates: {error}", { error: e instanceof Error ? e.message : String(e) }));
  }
}

/** Saves the book, downloads and installs the new version, then restarts into it. */
export async function installUpdate(): Promise<void> {
  const { available } = useUpdates.getState();
  if (!available || useUpdates.getState().installing) return;
  const { flush, notify } = useStore.getState();
  useUpdates.setState({ installing: true, progress: null });
  try {
    await flush();
    let total = 0;
    let done = 0;
    await available.downloadAndInstall((event) => {
      if (event.event === "Started") total = event.data.contentLength ?? 0;
      else if (event.event === "Progress") {
        done += event.data.chunkLength;
        if (total) useUpdates.setState({ progress: Math.min(1, done / total) });
      }
    });
    await relaunch();
  } catch (e) {
    useUpdates.setState({ installing: false, progress: null });
    notify(t("The update could not be installed: {error}", { error: e instanceof Error ? e.message : String(e) }));
  }
}

/** The app's version, from package.json (the single source for the version number). */
export const APP_VERSION: string = __APP_VERSION__;
