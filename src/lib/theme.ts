import { ACCENTS, themeOf, type ThemeId, type ThemeMode } from "./themes";

const THEME_KEY = "theme-mode";
const ACCENT_KEY = "theme-accent";

const isThemeId = (v: string | null): v is ThemeId => v === "light" || v === "sepia" || v === "sage" || v === "dark" || v === "midnight";

export function getStoredTheme(): ThemeMode {
  const value = localStorage.getItem(THEME_KEY);
  return isThemeId(value) || value === "auto" ? value : "dark";
}

export function getStoredAccent(): string {
  const value = localStorage.getItem(ACCENT_KEY);
  return ACCENTS.some((a) => a.id === value) ? (value as string) : "default";
}

const media = window.matchMedia("(prefers-color-scheme: dark)");
let mode: ThemeMode = "auto";
let accent = "default";

function paint() {
  const id: ThemeId = mode === "auto" ? (media.matches ? "dark" : "light") : mode;
  const root = document.documentElement;
  root.dataset.theme = id;

  const color = ACCENTS.find((a) => a.id === accent)?.color;
  if (color) {
    // Lighten the accent on dark themes so it stays readable.
    const value = themeOf(id).dark ? `color-mix(in srgb, ${color} 62%, white)` : color;
    root.style.setProperty("--accent", value);
    root.style.setProperty("--accent-ink", themeOf(id).dark ? "#14110f" : "#ffffff");
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-ink");
  }
}

media.addEventListener("change", paint);

export function applyTheme(nextMode: ThemeMode, nextAccent = accent) {
  mode = nextMode;
  accent = nextAccent;
  localStorage.setItem(THEME_KEY, nextMode);
  localStorage.setItem(ACCENT_KEY, nextAccent);
  paint();
}
