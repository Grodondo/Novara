import { t } from "../i18n";
export type PaperSize = "letter" | "a4";

/** Sheet sizes in CSS pixels at 96 dpi, as in Google Docs. */
export const PAPERS: Record<PaperSize, { label: string; width: number; height: number }> = {
  letter: { label: t("US Letter"), width: 816, height: 1056 },
  a4: { label: "A4", width: 794, height: 1123 },
};

export const PAGE_GAP = 24;
export const PAGE_MARGIN = 96;

export interface ViewSettings {
  /** Show the book as separate pages (true) or one continuous page. */
  pages: boolean;
  paper: PaperSize;
}

export const DEFAULT_VIEW: ViewSettings = { pages: true, paper: "letter" };
