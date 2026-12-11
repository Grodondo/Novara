import { invoke } from "@tauri-apps/api/core";
import { useStore } from "./store";

/** Opens "The Salt Road", the sample book kept inside the app (copied to Documents/Novara the first time). */
export async function openSampleBook() {
  const path = await invoke<string>("install_sample");
  await useStore.getState().openBook(path);
}
