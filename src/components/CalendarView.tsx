import { ChevronLeft, ChevronRight, LocateFixed, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../lib/store";
import {
  daysInMonth,
  EVENT_COLORS,
  eraOf,
  eventsInMonth,
  eventsInYear,
  eventsOnDay,
  formatDate,
  formatYear,
  monthCount,
  monthNames,
  sortEvents,
  weekdayNames,
  weekdayOf,
  type WorldDate,
  type WorldEvent,
} from "../lib/world";
import { EventDialog, newEventId } from "./WorldEvent";
import { WorldSettings } from "./WorldSettings";
import { clearWorldFocus, EventCard, peekWorldFocus, showOnTimeline, WorldHeader } from "./WorldShell";
import { currentLanguage, t } from "../i18n";

/** At most this many lines of events in a day before "+3 more". */
const PER_DAY = 3;
const MAX_LANES = 2;

/** Where the calendar opens: a day another view asked for, the story's "today", the first dated event, or year 1. */
function startingPoint(today: WorldDate | undefined, events: WorldEvent[]): { year: number; month: number; day: number | null } {
  const asked = peekWorldFocus()?.date;
  if (asked) return { year: asked.year, month: asked.month ?? 0, day: asked.day ?? null };
  if (today) return { year: today.year, month: today.month ?? 0, day: today.day ?? null };
  const dated = events.find((e) => e.start.month !== undefined);
  return dated ? { year: dated.start.year, month: dated.start.month!, day: dated.start.day ?? null } : { year: 1, month: 0, day: null };
}

interface Span {
  event: WorldEvent;
  /** First and last column in the week. */
  from: number;
  to: number;
  lane: number;
  /** Whether the event really starts / ends here, or carries on from or into another week. */
  head: boolean;
  tail: boolean;
}

/** The world's calendar, a month at a time. Pick a day to see and add what happens on it. */
export function CalendarView() {
  const world = useStore((s) => s.world);
  const { calendar, events, today } = world;
  const locale = currentLanguage();
  const sorted = useMemo(() => sortEvents(calendar, events), [calendar, events]);

  const [at, setAt] = useState(() => startingPoint(today, sorted));
  const [editing, setEditing] = useState<{ event: WorldEvent; isNew: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [yearText, setYearText] = useState<string | null>(null);
  useEffect(clearWorldFocus, []);

  const months = monthNames(calendar, locale);
  const count = monthCount(calendar);
  const month = Math.min(at.month, count - 1);
  const { year } = at;
  const days = daysInMonth(calendar, year, month);
  const selected = at.day !== null && at.day <= days ? at.day : null;
  const weekdays = weekdayNames(calendar, locale);
  const width = weekdays.length;
  const first = weekdayOf(calendar, year, month, 1);
  const weeks = Math.ceil((first + days) / width);
  const era = eraOf(world.eras, year);
  const isToday = (day: number) => today?.year === year && today.month === month && today.day === day;

  const go = (y: number, m: number, day: number | null = null) => setAt({ year: y, month: m, day });
  const step = (delta: number) => {
    let m = month + delta;
    let y = year;
    while (m < 0) (m += count), (y -= 1);
    while (m >= count) (m -= count), (y += 1);
    go(y, m, today?.year === y && today.month === m ? (today.day ?? null) : null);
  };
  const select = (day: number) => setAt({ year, month, day });

  const create = (start: WorldDate) => setEditing({ event: { id: newEventId(), title: "", text: "", start, color: EVENT_COLORS[0], links: [] }, isNew: true });
  const edit = (event: WorldEvent) => setEditing({ event, isNew: false });

  // Who is on which day, and which events run across several days (drawn as one bar per week).
  const byDay = useMemo(() => {
    const map: WorldEvent[][] = [[]];
    for (let d = 1; d <= days; d++) map[d] = eventsOnDay(calendar, sorted, year, month, d);
    return map;
  }, [calendar, sorted, year, month, days]);
  const multiDay = useMemo(() => {
    const seen = new Map<string, number>();
    for (let d = 1; d <= days; d++) for (const e of byDay[d]) seen.set(e.id, (seen.get(e.id) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id));
  }, [byDay, days]);

  const dayAt = (week: number, col: number) => week * width + col - first + 1;
  const weekSpans = (week: number): Span[] => {
    const found = new Map<string, Span>();
    for (let col = 0; col < width; col++) {
      const day = dayAt(week, col);
      if (day < 1 || day > days) continue;
      for (const e of byDay[day]) {
        if (!multiDay.has(e.id)) continue;
        const span = found.get(e.id);
        if (span) span.to = col;
        else found.set(e.id, { event: e, from: col, to: col, lane: 0, head: day === 1 ? !startsBefore(e) :!byDay[day - 1].includes(e), tail: true });
      }
    }
    const spans = [...found.values()].sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from));
    const ends: number[] = [];
    for (const s of spans) {
      const lastDay = dayAt(week, s.to);
      s.tail = lastDay < days ? !byDay[lastDay + 1].includes(s.event) : !endsAfter(s.event);
      let lane = ends.findIndex((end) => end < s.from);
      if (lane < 0) lane = ends.push(s.to) - 1;
      else ends[lane] = s.to;
      s.lane = lane;
    }
    return spans;
  };
  // An event that began in an earlier month (so its bar has no rounded start on day 1).
  function startsBefore(e: WorldEvent) {
    return e.start.year < year || (e.start.year === year && (e.start.month ?? 0) < month);
  }
  function endsAfter(e: WorldEvent) {
    if (!e.end) return false;
    return e.end.year > year || (e.end.year === year && (e.end.month ?? count) > month);
  }

  const monthOnly = eventsInMonth(sorted, year, month);
  const yearOnly = eventsInYear(sorted, year);
  const thisMonth = useMemo(() => {
    const out: { event: WorldEvent; day: number }[] = [];
    const seen = new Set<string>();
    for (let d = 1; d <= days; d++)
      for (const e of byDay[d])
        if (!seen.has(e.id)) {
          seen.add(e.id);
          out.push({ event: e, day: d });
        }
    return out;
  }, [byDay, days]);
  const onSelected = selected ? byDay[selected] : [];
  const toTimeline = (e: WorldEvent) => ({ label: t("On the timeline"), onClick: () => showOnTimeline(e.id) });

  return (
    <div className="page-scroll">
      <div className="folder-page wide world-page">
        <WorldHeader tab="calendar" onSettings={() => setSettings(true)} onNew={() => create({ year, month, day: selected ?? 1 })} />

        <div className="cal-layout">
          <div className="cal-main">
            <div className="cal-bar">
              <button className="icon-btn" onClick={() => step(-1)} aria-label={t("Previous month")} title={t("Previous month")}>
                <ChevronLeft size={18} />
              </button>
              <button className="icon-btn" onClick={() => step(1)} aria-label={t("Next month")} title={t("Next month")}>
                <ChevronRight size={18} />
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
                    aria-label={t("Go to a year")}
                    onChange={(e) => setYearText(e.target.value)}
                    onBlur={() => {
                      const y = Number.parseInt(yearText, 10);
                      if (Number.isFinite(y)) go(y, month);
                      setYearText(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setYearText(null);
                    }}
                  />
                )}
              </h2>
              {era && <span className="cal-era">{era.name}</span>}
              <span className="cal-spacer" />
              {today && (
                <button className="plain cal-today" onClick={() => go(today.year, today.month ?? 0, today.day ?? null)} title={formatDate(calendar, today, locale)}>
                  <LocateFixed size={14} /> {t("Story’s today")}
                </button>
              )}
              <select className="cal-month-select" value={month} onChange={(e) => go(year, Number(e.target.value))} aria-label={t("Month")}>
                {months.slice(0, count).map((m, i) => (
                  <option key={i} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="cal-grid">
              <div className="cal-weekdays" style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}>
                {weekdays.map((w, i) => (
                  <span key={i}>{w}</span>
                ))}
              </div>
              {Array.from({ length: weeks }, (_, week) => {
                const spans = weekSpans(week);
                const lanes = Math.min(MAX_LANES, spans.reduce((n, s) => Math.max(n, s.lane + 1), 0));
                return (
                  <div key={week} className="cal-week" style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`, gridTemplateRows: `30px ${"24px ".repeat(lanes)}1fr` }}>
                    {Array.from({ length: width }, (_, col) => {
                      const day = dayAt(week, col);
                      const inMonth = day >= 1 && day <= days;
                      return (
                        <div
                          key={`c${col}`}
                          className={`cal-cell${col === width - 1 ? " last" : ""}${inMonth ? "" : " out"}${inMonth && day === selected ? " selected" : ""}`}
                          style={{ gridColumn: col + 1, gridRow: "1 / -1" }}
                          onClick={() => inMonth && select(day)}
                          onDoubleClick={() => inMonth && create({ year, month, day })}
                        />
                      );
                    })}
                    {Array.from({ length: width }, (_, col) => {
                      const day = dayAt(week, col);
                      if (day < 1 || day > days) return null;
                      return (
                        <button
                          key={`d${col}`}
                          className={`cal-day${isToday(day) ? " today" : ""}`}
                          style={{ gridColumn: col + 1, gridRow: 1 }}
                          onClick={() => select(day)}
                          onDoubleClick={() => create({ year, month, day })}
                          title={isToday(day) ? t("The story’s present") : undefined}
                          aria-pressed={day === selected}
                        >
                          {day}
                        </button>
                      );
                    })}
                    {spans
                      .filter((s) => s.lane < MAX_LANES)
                      .map((s) => (
                        <button
                          key={s.event.id}
                          className={`cal-span${s.head ? " head" : ""}${s.tail ? " tail" : ""}`}
                          style={{ gridColumn: `${s.from + 1} / ${s.to + 2}`, gridRow: s.lane + 2, ["--event" as string]: s.event.color }}
                          onClick={() => edit(s.event)}
                          title={s.event.text || s.event.title}
                        >
                          {s.event.title || t("Untitled event")}
                        </button>
                      ))}
                    {Array.from({ length: width }, (_, col) => {
                      const day = dayAt(week, col);
                      if (day < 1 || day > days) return null;
                      const singles = byDay[day].filter((e) => !multiDay.has(e.id));
                      const hiddenSpans = spans.filter((s) => s.lane >= MAX_LANES && s.from <= col && s.to >= col).length;
                      const room = Math.max(1, PER_DAY - lanes);
                      const shown = singles.length > room ? singles.slice(0, room - 1) : singles;
                      const more = singles.length - shown.length + hiddenSpans;
                      if (!shown.length && !more) return null;
                      return (
                        <div key={`s${col}`} className="cal-singles" style={{ gridColumn: col + 1, gridRow: lanes + 2 }}>
                          {shown.map((e) => (
                            <button key={e.id} className="cal-event" style={{ ["--event" as string]: e.color }} onClick={() => edit(e)} title={e.text || e.title}>
                              <i className="event-dot" />
                              <span>{e.title || t("Untitled event")}</span>
                            </button>
                          ))}
                          {more > 0 && (
                            <button className="cal-more" onClick={() => select(day)}>
                              {t("+{n} more", { n: more })}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <aside className="cal-side">
            {selected ? (
              <section className="cal-side-day">
                <div className="cal-side-date">
                  <span className="cal-side-num">{selected}</span>
                  <span>
                    <strong>{months[month]}</strong>
                    <small>
                      {weekdays[(first + selected - 1) % width]}, {formatYear(calendar, year)}
                    </small>
                  </span>
                </div>
                {isToday(selected) && (
                  <p className="cal-side-present">
                    <LocateFixed size={13} /> {t("The story’s present")}
                  </p>
                )}
                {onSelected.length === 0 ? (
                  <p className="cal-side-empty">{t("Nothing happens on this day yet.")}</p>
                ) : (
                  <div className="cal-side-list">
                    {onSelected.map((e) => (
                      <EventCard key={e.id} event={e} showDate={multiDay.has(e.id)} onEdit={() => edit(e)} action={toTimeline(e)} />
                    ))}
                  </div>
                )}
                <button className="cal-add" onClick={() => create({ year, month, day: selected })}>
                  <Plus size={15} /> {t("Add an event on this day")}
                </button>
              </section>
            ) : (
              <p className="cal-side-hint">{t("Pick a day to see what happens on it.")}</p>
            )}

            {monthOnly.length > 0 && (
              <section className="cal-side-group">
                <h3>{t("Sometime in {when}", { when: months[month] })}</h3>
                {monthOnly.map((e) => (
                  <EventCard key={e.id} event={e} showDate={false} onEdit={() => edit(e)} action={toTimeline(e)} />
                ))}
              </section>
            )}
            {yearOnly.length > 0 && (
              <section className="cal-side-group">
                <h3>{t("Sometime in {when}", { when: formatYear(calendar, year) })}</h3>
                {yearOnly.map((e) => (
                  <EventCard key={e.id} event={e} showDate={false} onEdit={() => edit(e)} action={toTimeline(e)} />
                ))}
              </section>
            )}

            <section className="cal-side-group">
              <h3>{t("This month")}</h3>
              {thisMonth.length === 0 ? (
                <p className="cal-side-empty">{t("Nothing happens this month.")}</p>
              ) : (
                <ul className="cal-month-list">
                  {thisMonth.map(({ event, day }) => (
                    <li key={event.id}>
                      <button className={day === selected ? "on" : ""} onClick={() => select(day)} style={{ ["--event" as string]: event.color }}>
                        <span className="cal-month-day">{day}</span>
                        <i className="event-dot" />
                        <span className="cal-month-title">{event.title || t("Untitled event")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </div>
      {editing && <EventDialog event={editing.event} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {settings && <WorldSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
