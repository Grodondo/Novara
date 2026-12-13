import { CalendarDays, CircleHelp, Plus, ScrollText, Settings2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { buildResolver } from "../lib/links";
import { useStore } from "../lib/store";
import { formatRange, type WorldDate, type WorldEvent } from "../lib/world";
import { Avatar } from "./Avatar";
import { Crumbs } from "./Crumbs";
import { currentLanguage, t } from "../i18n";

// ---------------------------------------------------------------- moving between the two views

/** What the other view should show when it opens: a day on the calendar, or an event on the timeline. */
let focus: { date?: WorldDate; eventId?: string } | null = null;
export const peekWorldFocus = () => focus;
export const clearWorldFocus = () => {
  focus = null;
};

/** Opens the calendar on the month of this date, with the day selected. */
export function showOnCalendar(date: WorldDate) {
  focus = { date };
  useStore.getState().openCalendar();
}

/** Opens the timeline scrolled to this event. */
export function showOnTimeline(eventId: string) {
  focus = { eventId };
  useStore.getState().openTimeline();
}

// ---------------------------------------------------------------- the page header

const GUIDE_KEY = "world-guide";
const guideHidden = () => {
  try {
    return localStorage.getItem(GUIDE_KEY) === "hidden";
  } catch {
    return false;
  }
};

/** "Your world", the Calendar / Timeline switch, and the tools both views share. */
export function WorldHeader({ tab, onSettings, onNew }: { tab: "calendar" | "timeline"; onSettings: () => void; onNew: () => void }) {
  const openCalendar = useStore((s) => s.openCalendar);
  const openTimeline = useStore((s) => s.openTimeline);
  const empty = useStore((s) => s.world.events.length === 0);
  const [guide, setGuide] = useState(() => !guideHidden());
  const hideGuide = () => {
    try {
      localStorage.setItem(GUIDE_KEY, "hidden");
    } catch {
      /* the guide simply comes back next time */
    }
    setGuide(false);
  };

  return (
    <header className="world-header">
      <Crumbs />
      <div className="world-head">
        <h1 className="folder-title">{t("Your world")}</h1>
        <div className="world-head-tools">
          <button className={`icon-btn${guide ? " on" : ""}`} onClick={() => (guide ? hideGuide() : setGuide(true))} title={t("How this works")} aria-label={t("How this works")}>
            <CircleHelp size={17} />
          </button>
          <button onClick={onSettings}>
            <Settings2 size={15} /> {t("Calendar settings")}
          </button>
          <button className="primary" onClick={onNew}>
            <Plus size={15} /> {t("New event")}
          </button>
        </div>
      </div>
      <nav className="world-tabs" aria-label={t("Your world")}>
        <button className={tab === "calendar" ? "on" : ""} aria-current={tab === "calendar" ? "page" : undefined} onClick={openCalendar}>
          <CalendarDays size={15} /> {t("Calendar")}
        </button>
        <button className={tab === "timeline" ? "on" : ""} aria-current={tab === "timeline" ? "page" : undefined} onClick={openTimeline}>
          <ScrollText size={15} /> {t("Timeline")}
        </button>
      </nav>
      {(guide || empty) && <WorldGuide onClose={guide ? hideGuide : undefined} onSettings={onSettings} />}
    </header>
  );
}

/** Four short steps that explain the calendar, the timeline and how they fit together. */
function WorldGuide({ onClose, onSettings }: { onClose?: () => void; onSettings: () => void }) {
  return (
    <section className="world-guide" aria-label={t("How this works")}>
      <ol>
        <li>
          <strong>{t("Pick a day")}</strong>
          <p>{t("Click a day to see what happens on it, then add events there. Events can last several days, or belong only to a month or a year.")}</p>
        </li>
        <li>
          <strong>{t("Make the calendar yours")}</strong>
          <p>
            {t("Keep Earth’s calendar, or name your own months and weekdays.")}{" "}
            <button className="link-button" onClick={onSettings}>
              {t("Calendar settings")}
            </button>
          </p>
        </li>
        <li>
          <strong>{t("Mark the story’s present")}</strong>
          <p>{t("Choose the day your story is happening. The calendar opens there and the timeline marks it.")}</p>
        </li>
        <li>
          <strong>{t("Read the long view")}</strong>
          <p>{t("The timeline lists every event in order, grouped into the eras of your world.")}</p>
        </li>
      </ol>
      {onClose && (
        <button className="icon-btn small world-guide-close" onClick={onClose} title={t("Got it")} aria-label={t("Got it")}>
          <X size={15} />
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- one event

/** The characters, places and pages an event involves, as small links into the book. */
export function EventLinks({ links }: { links: string[] }) {
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const open = useStore((s) => s.open);
  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);
  if (!links.length) return null;
  return (
    <span className="event-links-line">
      {links.map((link) => {
        const path = resolver.resolve(link);
        const character = path ? characters.find((c) => c.id === path) : undefined;
        return path ? (
          <button
            key={link}
            className="event-link"
            onClick={(e) => {
              e.stopPropagation();
              open(path);
            }}
          >
            {character && <Avatar character={character} size={14} />}
            {character?.name ?? link}
          </button>
        ) : (
          <span key={link} className="event-link missing" title={t("Not in the book yet")}>
            {link}
          </span>
        );
      })}
    </span>
  );
}

/** An event as a small card: date, title, notes and links. Clicking it opens it for editing. */
export function EventCard({
  event,
  onEdit,
  showDate = true,
  action,
}: {
  event: WorldEvent;
  onEdit: () => void;
  showDate?: boolean;
  action?: { label: string; onClick: () => void };
}) {
  const calendar = useStore((s) => s.world.calendar);
  return (
    <article
      className="event-card"
      style={{ ["--event" as string]: event.color }}
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onEdit();
      }}
    >
      {showDate && <span className="event-card-date">{formatRange(calendar, event, currentLanguage())}</span>}
      <h4>
        <i className="event-dot" />
        {event.title || t("Untitled event")}
      </h4>
      {event.text && <p className="event-card-text">{event.text}</p>}
      {(event.links.length > 0 || action) && (
        <footer>
          <EventLinks links={event.links} />
          {action && (
            <button
              className="link-button event-card-action"
              onClick={(e) => {
                e.stopPropagation();
                action.onClick();
              }}
            >
              {action.label}
            </button>
          )}
        </footer>
      )}
    </article>
  );
}
