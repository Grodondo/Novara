import { describe, expect, it } from "vitest";
import {
  compareDates,
  dayNumber,
  daysInMonth,
  emptyWorld,
  endPosition,
  eventsOnDay,
  formatDate,
  formatYear,
  layoutLanes,
  parseWorld,
  serializeWorld,
  startPosition,
  tickStep,
  weekdayOf,
  type WorldCalendar,
  type WorldEvent,
} from "./world";

const earth = emptyWorld().calendar;
const salt: WorldCalendar = {
  kind: "custom",
  months: [
    { name: "Thaw", days: 36 },
    { name: "Brine", days: 36 },
    { name: "Gull", days: 30 },
  ],
  weekdays: ["Rake", "Net", "Tide", "Bell", "Ledger", "Rest"],
  era: "AG",
  beforeEra: "BG",
};
const ev = (id: string, start: WorldEvent["start"], end?: WorldEvent["end"]): WorldEvent => ({ id, title: id, text: "", start, end, color: "#000000", links: [] });

describe("reading the world file", () => {
  it("starts empty with an Earth calendar", () => {
    expect(parseWorld(null)).toEqual(emptyWorld());
    expect(parseWorld("not json")).toEqual(emptyWorld());
  });

  it("keeps what is valid and drops the rest", () => {
    const world = parseWorld(
      JSON.stringify({
        calendar: { kind: "custom", months: [{ name: "A", days: 10 }, { name: "B", days: -3 }], weekdays: ["x", ""], era: "AG" },
        events: [
          { id: "1", title: "Fine", start: { year: 3, month: 1, day: 4 }, links: ["Elena", 5] },
          { id: "2", title: "No date" },
          { title: "No id", start: { year: 1 } },
          { id: "3", start: { year: 2, day: 9 } },
        ],
        eras: [{ id: "e", name: "Old", start: 0, end: -5 }],
      }),
    );
    expect(world.calendar.months).toEqual([{ name: "A", days: 10 }]);
    expect(world.calendar.weekdays).toEqual(["x"]);
    expect(world.events.map((e) => e.id)).toEqual(["1", "3"]);
    expect(world.events[0].links).toEqual(["Elena"]);
    // A day without a month means nothing: only the year is kept.
    expect(world.events[1].start).toEqual({ year: 2 });
    // An era cannot end before it starts.
    expect(world.eras[0].end).toBeUndefined();
  });

  it("survives a round trip", () => {
    const world = { ...emptyWorld(), events: [ev("a", { year: 29, month: 6, day: 14 }, { year: 29, month: 6, day: 20 })], today: { year: 29, month: 6, day: 14 } };
    expect(parseWorld(serializeWorld(world))).toEqual(world);
  });
});

describe("Earth calendar", () => {
  it("knows leap years and weekdays", () => {
    expect(daysInMonth(earth, 2024, 1)).toBe(29);
    expect(daysInMonth(earth, 1900, 1)).toBe(28);
    // 14 March 2024 was a Thursday (column 3 with Monday first).
    expect(weekdayOf(earth, 2024, 2, 14)).toBe(3);
    // 1 January 1 was a Monday.
    expect(weekdayOf(earth, 1, 0, 1)).toBe(0);
  });

  it("writes dates the way the language does", () => {
    expect(formatDate(earth, { year: 1820, month: 2, day: 14 }, "en")).toBe("March 14, 1820");
    expect(formatDate(earth, { year: 1820, month: 2 }, "en")).toBe("March 1820");
    expect(formatDate(earth, { year: -44 }, "en")).toBe("−44");
  });
});

describe("a calendar of your own", () => {
  it("runs weeks on across months and years", () => {
    const lastOfYear = dayNumber(salt, 4, 2, 30);
    expect(dayNumber(salt, 5, 0, 1)).toBe(lastOfYear + 1);
    expect(weekdayOf(salt, 5, 0, 1)).toBe((weekdayOf(salt, 4, 2, 30) + 1) % 6);
    expect(weekdayOf(salt, -1, 2, 30)).toBe(5);
    expect(weekdayOf(salt, 0, 0, 1)).toBe(0);
  });

  it("writes years with their era", () => {
    expect(formatYear(salt, 29)).toBe("29 AG");
    expect(formatYear(salt, -200)).toBe("200 BG");
    expect(formatDate(salt, { year: 29, month: 1, day: 14 }, "en")).toBe("14 Brine 29 AG");
  });
});

describe("placing events", () => {
  it("orders whole years before months, months before days", () => {
    const dates = [{ year: 3, month: 0, day: 5 }, { year: 3 }, { year: 3, month: 0 }, { year: 2, month: 2, day: 30 }];
    expect([...dates].sort((a, b) => compareDates(salt, a, b))).toEqual([{ year: 2, month: 2, day: 30 }, { year: 3 }, { year: 3, month: 0 }, { year: 3, month: 0, day: 5 }]);
  });

  it("measures dates in years", () => {
    expect(startPosition(salt, { year: 10 })).toBe(10);
    expect(endPosition(salt, { year: 10 })).toBe(11);
    expect(startPosition(salt, { year: 10, month: 1 })).toBeCloseTo(10 + 36 / 102);
    expect(endPosition(salt, { year: 10, month: 2, day: 30 })).toBe(11);
  });

  it("finds events on a day, including ones that run across it", () => {
    const events = [ev("one", { year: 1, month: 0, day: 3 }), ev("trip", { year: 1, month: 0, day: 30 }, { year: 1, month: 1, day: 2 }), ev("year", { year: 1 })];
    expect(eventsOnDay(salt, events, 1, 0, 3).map((e) => e.id)).toEqual(["one"]);
    expect(eventsOnDay(salt, events, 1, 1, 1).map((e) => e.id)).toEqual(["trip"]);
    expect(eventsOnDay(salt, events, 1, 1, 3)).toEqual([]);
  });

  it("puts events side by side only when they don't overlap", () => {
    const events = [ev("a", { year: 0 }, { year: 10 }), ev("b", { year: 5 }), ev("c", { year: 12 }), ev("d", { year: 20 })];
    const placed = layoutLanes(salt, events, () => 3);
    const lane = Object.fromEntries(placed.map((p) => [p.event.id, p.lane]));
    expect(lane).toEqual({ a: 0, b: 1, c: 0, d: 0 });
  });

  it("chooses round tick steps", () => {
    expect(tickStep(100)).toBe(1);
    expect(tickStep(30)).toBe(5);
    expect(tickStep(0.5)).toBe(200);
  });
});
