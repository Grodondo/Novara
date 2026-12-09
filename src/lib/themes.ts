export type ThemeId = "light" | "sepia" | "sage" | "dark" | "midnight";
export type ThemeMode = "auto" | ThemeId;

export interface ThemeDef {
  id: ThemeId;
  label: string;
  dark: boolean;
  /** Page, frame and ink colours, for the picker preview. */
  swatch: [page: string, frame: string, ink: string];
}

export const THEMES: ThemeDef[] = [
  { id: "light", label: "White", dark: false, swatch: ["#ffffff", "#f3f5f8", "#202124"] },
  { id: "sepia", label: "Warm yellow", dark: false, swatch: ["#f8f1e0", "#e7dfcd", "#2b2620"] },
  { id: "sage", label: "Sage", dark: false, swatch: ["#f6f8f3", "#e6ebe4", "#1f2a22"] },
  { id: "dark", label: "Dark", dark: true, swatch: ["#26272b", "#1b1c20", "#e3e3e3"] },
  { id: "midnight", label: "Midnight", dark: true, swatch: ["#171d2c", "#0e121b", "#e4ddcb"] },
];

/** Accent colours offered in View → Theme. `null` keeps each theme's own accent. */
export const ACCENTS: { id: string; label: string; color: string | null }[] = [
  { id: "default", label: "Theme default", color: null },
  { id: "brick", label: "Brick", color: "#9b3d2e" },
  { id: "blue", label: "Blue", color: "#2563b8" },
  { id: "green", label: "Green", color: "#2f7d4f" },
  { id: "plum", label: "Plum", color: "#8a4a86" },
  { id: "amber", label: "Amber", color: "#b06a00" },
  { id: "teal", label: "Teal", color: "#117a86" },
];

export const themeOf = (id: ThemeId): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[0];
