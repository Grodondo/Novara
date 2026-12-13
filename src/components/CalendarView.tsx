import { CalendarDays, ChartGantt, ChevronLeft, ChevronRight, LocateFixed, Plus, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import {
  daysInMonth,
  EVENT_COLORS,
  eraOf,
  eventsInMonth,
  eventsInYear,
  eventsOnDay,
  formatDate,
  formatRange,
  formatYear,
  monthCount,
  monthNames,
  sortEvents,
  weekdayNames,
  weekdayOf,
  type WorldDate,
  type WorldEvent,
} from "../lib/world";
import { Crumbs } from "./Crumbs";
import { EventChip, EventDialog, newEventId } from "./WorldEvent";
import { WorldSettings } from "./WorldSettings";
import { currentLanguage, t } from "../i18n";

const MAX_IN_CELL = 3;

/** Where the calendar opens: the story's "today", else the first dated event, else year 1. */
function startingMonth(today: WorldDate | undefined, events: WorldEvent[]): { year: number; month: number } {
  if (today) return { year: today.year, month: today.month ?? 0 };
  const dated = events.find((e) => e.start.month !== undefined);
  return dated ? { year: dated.start.year, month: dated.start.month! } : { year: 1, month: 0 };
}

/** The world's calendar, a month at a time: what happens on each day, with the month's other events beside it. */
export function CalendarView() {
  const world = useStore((s) => s.world);
  const openTimeline = useStore((s) => s.openTimeline);
  const { calendar, events, today } = world;
  const locale = currentLanguage();
  const sorted = useMemo(() => sortEvents(calendar, events), [calendar, events]);

  const [at, setAt] = useState(() => startingMonth(today, sorted));
  const [editing, setEditing] = useState<{ event: WorldEvent; isNew: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [yearText, setYearText] = useState<string | null>(null);

  const months = monthNames(calendar, locale);
  const count = monthCount(calendar);
  const month = Math.min(at.month, count - 1);
  const { year } = at;
  const days = daysInMonth(calendar, year, month);
  const weekdays = weekdayNames(calendar, locale);
  const first = weekdayOf(calendar, year, month, 1);
  const cells = Math.ceil((first + days) / weekdays.length) * weekdays.length;
  const era = eraOf(world.eras, year);

  const step = (delta: number) => {
    let m = month + delta;
    let y = year;
    while (m < 0) (m += count), (y -= 1);
    while (m >= count) (m -= count), (y += 1);
    setAt({ year: y, month: m });
  };

  const create = (start: WorldDate) => setEditing({ event: { id: newEventId(), title: "", text: "", start, color: EVENT_COLORS[0], links: [] }, isNew: true });
  const edit = (event: WorldEvent) => setEditing({ event, isNew: false });

  const monthOnly = eventsInMonth(sorted, year, month);
  const yearOnly = eventsInYear(sorted, year);
  const thisMonth = sorted.filter((e) => e.start.month !== undefined && eventsOnDayInMonth(e));
  function eventsOnDayInMonth(e: WorldEvent) {
    for (let d = 1; d <= days; d++) if (eventsOnDay(calendar, [e], year, month, d).length) return true;
    return false;
  }

  return (
    <div className="page-scroll">
      <div className="folder-page wide world-page">
        <Crumbs />
        <div className="world-head">
          <div>
            <h1 className="folder-title">{t("Calendar")}</h1>
            <p className="muted">{t("What happens when in your world. Click a day to add an event.")}</p>
          </div>
          <div className="world-head-tools">
            <button onClick={openTimeline}>
              <ChartGantt size={15} /> {t("Timeline")}
            </button>
            <button onClick={() => setSettings(true)}>
              <Settings2 size={15} /> {t("Calendar settings")}
            </button>
            <button className="primary" onClick={() => create({ year, month, day: today && today.year === year && today.month === month ? today.day : 1 })}>
              <Plus size={15} /> {t("New event")}
            </button>
          </div>
        </div>

        <div className="cal-bar">
          <button className="icon-btn" onClick={() => step(-1)} aria-label={t("Previous month")}>
            <ChevronLeft size={18} />
          </button>
          <h2 className="cal-title">
            {months[month]}{" "}
            {yearText === null ? (
              <button className="cal-year" onClick={() => setYearText(String(year))} title={t("Go to a year")}>
                {formatYear(calendar, year)}
              </button>
            ) : (
              <input
                autoFocus
                type="number"
                className="cal-year-input"
                value={yearText}
                onChange={(e) => setYearText(e.target.value)}
                onBlur={() => {
                  const y = Number.parseInt(yearText, 10);
                  if (Number.isFinite(y)) setAt({ year: y, month });
                  setYearText(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setYearText(null);
                }}
              />
            )}
          </h2>
          <button className="icon-btn" onClick={() => step(1)} aria-label={t("Next month")}>
            <ChevronRight size={18} />
          </button>
          {era && (
            <span className="cal-era" style={{ ["--era" as string]: era.color }}>
              {era.name}
            </span>
          )}
          <span className="cal-spacer" />
          {today && (
            <button className="plain cal-today" onClick={() => setAt({ year: today.year, month: today.month ?? 0 })} title={formatDate(calendar, today, locale)}>
              <LocateFixed size={14} /> {t("Story’s today")}
            </button>
          )}
          <select className="cal-month-select" value={month} onChange={(e) => setAt({ year, month: Number(e.target.value) })} aria-label={t("Month")}>
            {months.slice(0, count).map((m, i) => (
              <option key={i} value={i}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {(yearOnly.length > 0 || monthOnly.length > 0) && (
          <div className="cal-loose">
            {yearOnly.map((e) => (
              <EventChip key={e.id} event={e} onOpen={() => edit(e)} showDate={formatYear(calendar, year)} />
            ))}
            {monthOnly.map((e) => (
              <EventChip key={e.id} event={e} onOpen={() => edit(e)} showDate={months[month]} />
            ))}
          </div>
        )}

        <div className="cal-grid" style={{ gridTemplateColumns: `repeat(${weekdays.length}, minmax(0, 1fr))` }}>
          {weekdays.map((w, i) => (
            <div key={i} className="cal-weekday">
              {w}
            </div>
          ))}
          {Array.from({ length: cells }, (_, i) => {
            const day = i - first + 1;
            if (day < 1 || day > days) return <div key={i} className="cal-cell out" />;
            const here = eventsOnDay(calendar, sorted, year, month, day);
            const isToday = today?.year === year && today.month === month && today.day === day;
            return (
              <div
                key={i}
                className={`cal-cell${isToday ? " today" : ""}`}
                onClick={(e) => e.target === e.currentTarget && create({ year, month, day })}
                onDoubleClick={(e) => e.preventDefault()}
              >
                <button className="cal-day" onClick={() => create({ year, month, day })} title={t("Add an event on this day")}>
                  {day}
                </button>
                {here.slice(0, MAX_IN_CELL).map((e) => (
                  <EventChip key={e.id} event={e} onOpen={() => edit(e)} />
                ))}
                {here.length > MAX_IN_CELL && <span className="cal-more">{t("+{n} more", { n: here.length - MAX_IN_CELL })}</span>}
              </div>
            );
          })}
        </div>

        <section className="cal-agenda">
          <h3>{t("This month")}</h3>
          {thisMonth.length === 0 && monthOnly.length === 0 ? (
            <p className="empty-hint">{events.length ? t("Nothing happens this month.") : t("No events yet. Click a day on the calendar to add the first one.")}</p>
          ) : (
            <ul>
              {[...monthOnly, ...thisMonth].map((e) => (
                <li key={e.id}>
                  <button className="cal-agenda-item" onClick={() => edit(e)} style={{ ["--event" as string]: e.color }}>
                    <i />
                    <span className="cal-agenda-date">{formatRange(calendar, e, locale)}</span>
                    <strong>{e.title || t("Untitled event")}</strong>
                    {e.links.length > 0 && <small>{e.links.join(", ")}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {sorted.length > 0 && (
            <p className="muted small cal-count">
              <CalendarDays size={13} /> {t("{n} events in the world.", { n: sorted.length })}{" "}
              <button className="link-button" onClick={openTimeline}>
                {t("See them all on the timeline")}
              </button>
            </p>
          )}
        </section>
      </div>
      {editing && <EventDialog event={editing.event} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {settings && <WorldSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
