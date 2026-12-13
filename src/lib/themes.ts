import { t } from "../i18n";
export type ThemeId = "light" | "sepia" | "sage" | "slate" | "rose" | "dark" | "midnight" | "espresso" | "forest";
export type ThemeMode = "auto" | ThemeId;

export interface ThemeDef {
  id: ThemeId;
  label: string;
  dark: boolean;
  /** Page, frame and ink colours, for the picker preview. */
  swatch: [page: string, frame: string, ink: string];
}

export const THEMES: ThemeDef[] = [
  { id: "light", label: t("White"), dark: false, swatch: ["#ffffff", "#f3f5f8", "#202124"] },
  { id: "sepia", label: t("Warm yellow"), dark: false, swatch: ["#f8f1e0", "#e7dfcd", "#2b2620"] },
  { id: "sage", label: t("Sage"), dark: false, swatch: ["#f6f8f3", "#e6ebe4", "#1f2a22"] },
  { id: "slate", label: t("Slate"), dark: false, swatch: ["#f8fafc", "#e8ecf1", "#1c2430"] },
  { id: "rose", label: t("Rose"), dark: false, swatch: ["#fdf8f8", "#f3e9ea", "#2d2226"] },
  { id: "dark", label: t("Dark"), dark: true, swatch: ["#26272b", "#1b1c20", "#e3e3e3"] },
  { id: "midnight", label: t("Midnight"), dark: true, swatch: ["#171d2c", "#0e121b", "#e4ddcb"] },
  { id: "espresso", label: t("Espresso"), dark: true, swatch: ["#241d18", "#1c1714", "#ece2d0"] },
  { id: "forest", label: t("Forest"), dark: true, swatch: ["#1b231e", "#141b17", "#dfe6dc"] },
];

/** Accent colours offered in View → Theme. `null` keeps each theme's own accent. */
export const ACCENTS: { id: string; label: string; color: string | null }[] = [
  { id: "default", label: t("Theme default"), color: null },
  { id: "brick", label: t("Brick"), color: "#9b3d2e" },
  { id: "blue", label: t("Blue"), color: "#2563b8" },
  { id: "green", label: t("Green"), color: "#2f7d4f" },
  { id: "plum", label: t("Plum"), color: "#8a4a86" },
  { id: "amber", label: t("Amber"), color: "#b06a00" },
  { id: "teal", label: t("Teal"), color: "#117a86" },
];

export const themeOf = (id: ThemeId): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[0];
