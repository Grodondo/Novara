/**
 * The world's calendar and its history: one list of events, shown by month on the calendar and across the
 * ages on the timeline. Kept in the book folder (a hidden `.world.json` next to book.json).
 *
 * A date can be as vague as the writer knows it: just a year, a month of a year, or a full day.
 * The calendar is either Earth's (real months, leap years and weekdays) or one the writer invents.
 */

export const WORLD_FILE = ".world.json";

export interface WorldDate {
  year: number;
  /** 0-based month, when known. */
  month?: number;
  /** 1-based day of the month, when known (only with a month). */
  day?: number;
}

export interface WorldEvent {
  id: string;
  title: string;
  text: string;
  start: WorldDate;
  /** Last day (or month, or year) of an event that lasts a while. */
  end?: WorldDate;
  color: string;
  /** Characters, places and pages this event involves, by name (resolved like a [[link]]). */
  links: string[];
}

export interface Era {
  id: string;
  name: string;
  start: number;
  /** Last year of the era; open-ended when missing. */
  end?: number;
  color: string;
}

export interface CustomMonth {
  name: string;
  days: number;
}

export interface WorldCalendar {
  kind: "earth" | "custom";
  /** Only for "custom". */
  months: CustomMonth[];
  /** Only for "custom". */
  weekdays: string[];
  /** Written after years from 0 on, e.g. "AG" for "after the Guild". */
  era: string;
  /** Written after years before 0 (shown without the minus), e.g. "BG". */
  beforeEra: string;
}

export interface WorldData {
  version: 1;
  calendar: WorldCalendar;
  /** "Today" in the story: where the calendar opens and the line drawn on the timeline. */
  today?: WorldDate;
  events: WorldEvent[];
  eras: Era[];
}

export const EVENT_COLORS = ["#3b82c4", "#c0392b", "#2f9e6b", "#d68b1f", "#8e5cc7", "#117a86", "#6b6f76"];

export const DEFAULT_CUSTOM_MONTHS: CustomMonth[] = Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, days: 30 }));
export const DEFAULT_WEEKDAYS = ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"];

export const emptyWorld = (): WorldData => ({
  version: 1,
  calendar: { kind: "earth", months: DEFAULT_CUSTOM_MONTHS, weekdays: DEFAULT_WEEKDAYS, era: "", beforeEra: "" },
  events: [],
  eras: [],
});

// ---------------------------------------------------------------- reading a file safely

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : undefined);
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const color = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v) ? v : EVENT_COLORS[0]);

function parseDate(raw: unknown): WorldDate | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const year = num(r.year);
  if (year === undefined) return undefined;
  const month = num(r.month);
  if (month === undefined || month < 0) return { year };
  const day = num(r.day);
  return day === undefined || day < 1 ? { year, month } : { year, month, day };
}

export function parseWorld(text: string | null | undefined): WorldData {
  const base = emptyWorld();
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text || "{}") as Record<string, unknown>;
    if (!raw || typeof raw !== "object") return base;
  } catch {
    return base;
  }
  const c = (raw.calendar ?? {}) as Record<string, unknown>;
  const months = (Array.isArray(c.months) ? c.months : []).flatMap((m): CustomMonth[] => {
    const days = num((m as CustomMonth)?.days);
    return m && typeof m === "object" && days !== undefined && days > 0 ? [{ name: str((m as CustomMonth).name, "?"), days: Math.min(days, 400) }] : [];
  });
  const weekdays = (Array.isArray(c.weekdays) ? c.weekdays : []).filter((w): w is string => typeof w === "string" && w.trim() !== "");
  const calendar: WorldCalendar = {
    kind: c.kind === "custom" ? "custom" : "earth",
    months: months.length ? months : base.calendar.months,
    weekdays: weekdays.length ? weekdays : base.calendar.weekdays,
    era: str(c.era),
    beforeEra: str(c.beforeEra),
  };
  const events = (Array.isArray(raw.events) ? raw.events : []).flatMap((e): WorldEvent[] => {
    const r = e as Record<string, unknown>;
    const start = parseDate(r?.start);
    if (!r || typeof r.id !== "string" || !start) return [];
    const end = parseDate(r.end);
    return [
      {
        id: r.id,
        title: str(r.title),
        text: str(r.text),
        start,
        ...(end ? { end } : {}),
        color: color(r.color),
        links: (Array.isArray(r.links) ? r.links : []).filter((l): l is string => typeof l === "string" && l.trim() !== ""),
      },
    ];
  });
  const eras = (Array.isArray(raw.eras) ? raw.eras : []).flatMap((e): Era[] => {
    const r = e as Record<string, unknown>;
    const start = num(r?.start);
    if (!r || typeof r.id !== "string" || start === undefined) return [];
    const end = num(r.end);
    return [{ id: r.id, name: str(r.name), start, ...(end !== undefined && end >= start ? { end } : {}), color: color(r.color) }];
  });
  const today = parseDate(raw.today);
  return { version: 1, calendar, ...(today ? { today } : {}), events, eras };
}

export const serializeWorld = (world: WorldData) => JSON.stringify(world, null, 2);

// ---------------------------------------------------------------- calendar arithmetic

/** Days since an arbitrary fixed point, for Earth dates (works for any year, including before year 1). */
function earthDay(year: number, month: number, day: number): number {
  const d = new Date(0);
  d.setUTCFullYear(year, month, day);
  d.setUTCHours(0, 0, 0, 0);
  return Math.round(d.getTime() / 86_400_000);
}

export const monthCount = (cal: WorldCalendar) => (cal.kind === "earth" ? 12 : cal.months.length);

export function daysInMonth(cal: WorldCalendar, year: number, month: number): number {
  if (cal.kind === "earth") return earthDay(year, month + 1, 1) - earthDay(year, month, 1);
  return cal.months[month]?.days ?? 30;
}

export function daysInYear(cal: WorldCalendar, year: number): number {
  if (cal.kind === "earth") return earthDay(year + 1, 0, 1) - earthDay(year, 0, 1);
  return cal.months.reduce((n, m) => n + m.days, 0) || 1;
}

/** Days from the start of the year to the start of this month. */
function daysBefore(cal: WorldCalendar, year: number, month: number): number {
  if (cal.kind === "earth") return earthDay(year, month, 1) - earthDay(year, 0, 1);
  return cal.months.slice(0, month).reduce((n, m) => n + m.days, 0);
}

/** A day as a single number, so days can be compared and weekdays worked out. */
export function dayNumber(cal: WorldCalendar, year: number, month: number, day: number): number {
  if (cal.kind === "earth") return earthDay(year, month, day);
  return year * daysInYear(cal, year) + daysBefore(cal, year, month) + day - 1;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Column of a day in a week that starts on the first weekday (Monday on Earth). */
export function weekdayOf(cal: WorldCalendar, year: number, month: number, day: number): number {
  const n = dayNumber(cal, year, month, day);
  // 1 January 1970 (day 0) was a Thursday, column 3 when weeks start on Monday.
  return cal.kind === "earth" ? mod(n + 3, 7) : mod(n, cal.weekdays.length || 7);
}

export function monthNames(cal: WorldCalendar, locale: string, style: "long" | "short" = "long"): string[] {
  if (cal.kind === "custom") return cal.months.map((m) => (style === "short" && m.name.length > 4 ? m.name.slice(0, 3) : m.name));
  const f = new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, i) => f.format(Date.UTC(2001, i, 1)));
}

export function weekdayNames(cal: WorldCalendar, locale: string): string[] {
  if (cal.kind === "custom") return cal.weekdays;
  const f = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  // 1 January 2001 was a Monday.
  return Array.from({ length: 7 }, (_, i) => f.format(Date.UTC(2001, 0, 1 + i)));
}

export function formatYear(cal: WorldCalendar, year: number): string {
  if (year < 0) return cal.beforeEra.trim() ? `${-year} ${cal.beforeEra.trim()}` : `−${-year}`;
  return cal.era.trim() ? `${year} ${cal.era.trim()}` : String(year);
}

/** "14 Harvest 29 AG", "March 1820", "Year 0"… as precise as the date is. */
export function formatDate(cal: WorldCalendar, date: WorldDate, locale: string): string {
  const year = formatYear(cal, date.year);
  if (date.month === undefined || date.month >= monthCount(cal)) return year;
  const month = monthNames(cal, locale)[date.month];
  if (date.day === undefined) return `${month} ${year}`;
  if (cal.kind === "earth" && date.year > 0 && !cal.era.trim()) {
    const d = new Date(0);
    d.setUTCFullYear(date.year, date.month, date.day);
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  }
  return `${date.day} ${month} ${year}`;
}

export function formatRange(cal: WorldCalendar, event: Pick<WorldEvent, "start" | "end">, locale: string): string {
  const from = formatDate(cal, event.start, locale);
  if (!event.end || sameDate(event.start, event.end)) return from;
  return `${from} – ${formatDate(cal, event.end, locale)}`;
}

/** A date clamped to what the calendar has (after months were removed or shortened). */
export function clampDate(cal: WorldCalendar, date: WorldDate): WorldDate {
  if (date.month === undefined) return { year: date.year };
  const month = Math.min(Math.max(0, date.month), monthCount(cal) - 1);
  if (date.day === undefined) return { year: date.year, month };
  return { year: date.year, month, day: Math.min(Math.max(1, date.day), daysInMonth(cal, date.year, month)) };
}

export const sameDate = (a: WorldDate, b: WorldDate) => a.year === b.year && a.month === b.month && a.day === b.day;

/** Where a date starts, in years (fractional), for placing it on the timeline. */
export function startPosition(cal: WorldCalendar, date: WorldDate): number {
  const d = clampDate(cal, date);
  if (d.month === undefined) return d.year;
  return d.year + (daysBefore(cal, d.year, d.month) + (d.day ?? 1) - 1) / daysInYear(cal, d.year);
}

/** Where a date ends: the end of its day, month or year. */
export function endPosition(cal: WorldCalendar, date: WorldDate): number {
  const d = clampDate(cal, date);
  if (d.month === undefined) return d.year + 1;
  const total = daysInYear(cal, d.year);
  const upTo = d.day === undefined ? daysBefore(cal, d.year, d.month) + daysInMonth(cal, d.year, d.month) : daysBefore(cal, d.year, d.month) + d.day;
  return d.year + upTo / total;
}

/** Sort order: earlier first; a whole year comes before its months, a month before its days. */
export function compareDates(cal: WorldCalendar, a: WorldDate, b: WorldDate): number {
  return startPosition(cal, a) - startPosition(cal, b) || (a.month ?? -1) - (b.month ?? -1) || (a.day ?? 0) - (b.day ?? 0);
}

export const sortEvents = (cal: WorldCalendar, events: WorldEvent[]) => [...events].sort((a, b) => compareDates(cal, a.start, b.start) || a.title.localeCompare(b.title));

/** Events that take place on this exact day (including events that run across it). */
export function eventsOnDay(cal: WorldCalendar, events: WorldEvent[], year: number, month: number, day: number): WorldEvent[] {
  const at = dayNumber(cal, year, month, day);
  return events.filter((e) => {
    if (e.start.month === undefined || e.start.day === undefined) return false;
    const s = clampDate(cal, e.start);
    const from = dayNumber(cal, s.year, s.month!, s.day!);
    let to = from;
    if (e.end && e.end.month !== undefined) {
      const en = clampDate(cal, e.end);
      to = dayNumber(cal, en.year, en.month!, en.day ?? daysInMonth(cal, en.year, en.month!));
    }
    return at >= from && at <= Math.max(from, to);
  });
}

/** Events known only to the month (no day), in this month. */
export const eventsInMonth = (events: WorldEvent[], year: number, month: number) =>
  events.filter((e) => e.start.year === year && e.start.month === month && e.start.day === undefined);

/** Events known only to the year, in this year. */
export const eventsInYear = (events: WorldEvent[], year: number) => events.filter((e) => e.start.year === year && e.start.month === undefined);

export function eraOf(eras: Era[], year: number): Era | undefined {
  return eras.find((e) => year >= e.start && (e.end === undefined || year <= e.end));
}

// ---------------------------------------------------------------- timeline layout

export interface Placed {
  event: WorldEvent;
  /** Start and end, in years. */
  from: number;
  to: number;
  lane: number;
}

/**
 * Spreads events over as few rows as possible without overlaps. `labelYears` is how much room a
 * title needs, in years at the current zoom, so labels never run into the next event either.
 */
export function layoutLanes(cal: WorldCalendar, events: WorldEvent[], labelYears: (e: WorldEvent) => number): Placed[] {
  const lanes: number[] = [];
  return sortEvents(cal, events).map((event) => {
    const from = startPosition(cal, event.start);
    const to = Math.max(from, event.end ? endPosition(cal, event.end) : from);
    const right = Math.max(to, from + labelYears(event));
    let lane = lanes.findIndex((edge) => edge <= from);
    if (lane < 0) lane = lanes.push(right) - 1;
    else lanes[lane] = right;
    return { event, from, to, lane };
  });
}

/** A round step between timeline ticks that leaves at least `minPx` between them. */
export function tickStep(pxPerYear: number, minPx = 80): number {
  for (let step = 1; ; step *= 10) {
    for (const k of [1, 2, 5]) if (step * k * pxPerYear >= minPx) return step * k;
    if (step > 1e9) return step;
  }
}
