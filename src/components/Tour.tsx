import { useEffect, useLayoutEffect, useState } from "react";
import { create } from "zustand";
import { t } from "../i18n";

const DONE_KEY = "novara.tour-done";

interface TourState {
  open: boolean;
  start: () => void;
  finish: () => void;
}

export const useTour = create<TourState>((set) => ({
  open: false,
  start: () => set({ open: true }),
  finish: () => {
    localStorage.setItem(DONE_KEY, "true");
    set({ open: false });
  },
}));

/** The tour starts by itself the first time a book is opened. */
export const tourPending = () => localStorage.getItem(DONE_KEY) !== "true";

interface Step {
  /** Element to point at; without one (or when it is not on screen) the card sits in the middle. */
  target?: string;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  { title: t("Welcome to Novara"), text: t("A one-minute look around. Everything you write stays in a folder on this computer: no account, no cloud.") },
  { target: ".sidebar", title: t("Your book, as folders"), text: t("Manuscript holds your chapters and scenes. Characters, Places, Notes and Research hold everything else. Click once to open, right-click for rename and delete, drag to reorder.") },
  { target: ".main", title: t("Write like in a word processor"), text: t("The toolbar styles your text, and the page title too: click it and the same buttons style the title. Only reading? View → Formatting toolbar hides it.") },
  { target: '.sidebar [data-path="Characters"]', title: t("Characters that know their names"), text: t("Each character has a card with a portrait, aliases and details. Wherever a name or alias appears in your text it is highlighted: hover for a peek, click to see their card.") },
  { target: '.sidebar [data-path="Places"]', title: t("Places and maps"), text: t("Describe places, draw a map in Novara or upload one, and pin places onto it. Notes and Research work like linked notes: type [[ to link to anything.") },
  { target: '.sidebar [data-path^="Places/"][data-path$="Coast"], .sidebar [data-path="Places"]', title: t("Draw your own maps"), text: t("Paint land and sea, raise mountains, set climates, and place cities, forts and labels, right inside Novara. Or upload a picture of a map instead. Places → New map… starts one.") },
  { target: '.sidebar [data-path$=".canvas.json"], .sidebar [data-path="Notes"]', title: t("Canvases for planning"), text: t("A canvas is a free board of cards and arrows: plot the story, map who knows whom, or sketch a timeline. Notes → New canvas starts one, and cards can point at any page or character.") },  { target: ".menubar", title: t("The tools are in the menus"), text: t("Find and replace across the whole book, version history snapshots, import from Word or Markdown, export to PDF, Word and more, and Extensions for add-ons such as translation.") },
  { title: t("That's it"), text: t("Right-click almost anything for options, and the Novara icon at the top left takes you back to your books. Help → Take the tour shows this again.") },
];

const PAD = 6;

export function Tour() {
  const open = useTour((s) => s.open);
  const finish = useTour((s) => s.finish);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = STEPS[index];

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = step.target ? document.querySelector(step.target) : null;
      const r = el?.getBoundingClientRect();
      setRect(r && r.width > 0 && r.height > 0 ? r : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight" || e.key === "Enter") setIndex((i) => Math.min(i + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish]);

  if (!open) return null;
  const last = index === STEPS.length - 1;

  // The card goes beside the highlighted area, or in the middle when nothing is highlighted.
  let card: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (rect) {
    const width = 340;
    const roomRight = window.innerWidth - rect.right;
    const left = roomRight > width + 24 ? rect.right + 16 : Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + 16));
    const top = rect.height > window.innerHeight * 0.6 || roomRight > width + 24 ? Math.max(70, Math.min(window.innerHeight - 260, rect.top + 40)) : Math.min(window.innerHeight - 250, rect.bottom + 14);
    card = { left, top };
  }

  return (
    <div className="tour" role="dialog" aria-label={t("Tour")}>
      {rect ? <div className="tour-spot" style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }} /> : <div className="tour-dim" />}
      <div className="tour-card" style={card}>
        <small>
          {t("{n} of {total}", { n: index + 1, total: STEPS.length })}
        </small>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        <div className="tour-actions">
          <button className="plain" onClick={finish}>
            {last ? t("Close") : t("Skip tour")}
          </button>
          <span>
            {index > 0 && <button onClick={() => setIndex(index - 1)}>{t("Back")}</button>}
            <button className="primary" onClick={() => (last ? finish() : setIndex(index + 1))}>
              {last ? t("Start writing") : t("Next")}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
