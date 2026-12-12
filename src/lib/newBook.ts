import { t } from "../i18n";
/** The shape a new book starts with. Everything lives in the Manuscript, as folders and pages the writer can rearrange freely. */
export type Structure = "blank" | "novel" | "stories" | "nonfiction";

export interface StructureInfo {
  id: Structure;
  label: string;
  hint: string;
  /** Pages to create, as paths inside the book. */
  pages: string[];
}

export const STRUCTURES: StructureInfo[] = [
  { id: "blank", label: t("Blank"), hint: t("One chapter with one scene"), pages: ["Manuscript/Chapter 1/Scene 1.html"] },
  {
    id: "novel",
    label: t("Novel"),
    hint: t("Three chapters, each with a first scene"),
    pages: ["Manuscript/Chapter 1/Scene 1.html", "Manuscript/Chapter 2/Scene 1.html", "Manuscript/Chapter 3/Scene 1.html"],
  },
  { id: "stories", label: t("Short stories"), hint: t("A page for each story"), pages: ["Manuscript/Story 1.html", "Manuscript/Story 2.html", "Manuscript/Story 3.html"] },
  {
    id: "nonfiction",
    label: t("Non-fiction"),
    hint: t("Introduction, two chapters, conclusion"),
    pages: ["Manuscript/Introduction.html", "Manuscript/Chapter 1/Section 1.html", "Manuscript/Chapter 2/Section 1.html", "Manuscript/Conclusion.html"],
  },
];

export const structureOf = (id: Structure | undefined) => STRUCTURES.find((s) => s.id === id) ?? STRUCTURES[0];

/** Everything the "New book" window can set up. */
export interface NewBookOptions {
  subtitle?: string;
  structure?: Structure;
  coverColor?: string;
  goals?: { daily?: number; total?: number };
  spellcheck?: boolean;
  autocorrect?: boolean;
}
