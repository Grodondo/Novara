import type { ThemeMode } from "./types";

const THEME_KEY = "theme-mode";

export function getStoredTheme(): ThemeMode {
  const value = localStorage.getItem(THEME_KEY);
  return value === "light" || value === "dark" ? value : "auto";
}

const media = window.matchMedia("(prefers-color-scheme: dark)");
let current: ThemeMode = "auto";

function paint() {
  const dark = current === "dark" || (current === "auto" && media.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

media.addEventListener("change", paint);

export function applyTheme(mode: ThemeMode) {
  current = mode;
  localStorage.setItem(THEME_KEY, mode);
  paint();
}
