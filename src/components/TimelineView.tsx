import { CalendarDays, List, Maximize, Minus, Plus, Search, Settings2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useStore } from "../lib/store";
import {
  endPosition,
  EVENT_COLORS,
  eraOf,
  formatRange,
  formatYear,
  layoutLanes,
  monthCount,
  monthNames,
  sortEvents,
  startPosition,
  tickStep,
  type WorldEvent,
} from "../lib/world";
import { Crumbs } from "./Crumbs";
import { EventDialog, newEventId } from "./WorldEvent";
import { WorldSettings } from "./WorldSettings";
import { currentLanguage, t } from "../i18n";

const LANE = 34;
const TOP = 46;
const MIN_PPY = 0.002;
const MAX_PPY = 40000;
const labelPx = (title: string) => Math.min(260, title.length * 7 + 26);

interface View {
  /** Year at the left edge. */
  start: number;
  /** Pixels per year. */
  ppy: number;
  /** Vertical scroll of the rows, in pixels. */
  y: number;
}

/** The whole history of the world on one line: eras as bands, events as points or spans, the story's present as a line. */
export function TimelineView() {
  const world = useStore((s) => s.world);
  const openCalendar = useStore((s) => s.openCalendar);
  const { calendar, events, eras, today } = world;
  const locale = currentLanguage();

  const [query, setQuery] = useState("");
  const [list, setList] = useState(() => localStorage.getItem("timeline-list") !== "false");
  const [editing, setEditing] = useState<{ event: WorldEvent; isNew: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(400);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = sortEvents(calendar, events);
    return q ? all.filter((e) => [e.title, e.text, ...e.links].some((s) => s.toLowerCase().includes(q))) : all;
  }, [calendar, events, query]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.clientWidth);
      setHeight(el.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [list]);

  /** Frames everything there is: every event, era and the story's present. */
  const fit = () => {
    const points: number[] = [];
    for (const e of events) points.push(startPosition(calendar, e.start), e.end ? endPosition(calendar, e.end) : startPosition(calendar, e.start));
    for (const era of eras) points.push(era.start, (era.end ?? era.start) + 1);
    if (today) points.push(startPosition(calendar, today));
    if (!points.length) points.push(0, 10);
    let lo = Math.min(...points);
    let hi = Math.max(...points);
    if (hi - lo < 2) (lo -= 1), (hi += 1);
    const pad = (hi - lo) * 0.08;
    const usable = Math.max(200, width - 260);
    const ppy = Math.min(MAX_PPY, Math.max(MIN_PPY, usable / (hi - lo + pad * 2)));
    setView({ start: lo - pad, ppy, y: 0 });
  };
  // Frame the history the first time it is shown (once the width is known).
  useEffect(() => {
    if (!view && width > 0) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const v = view ?? { start: 0, ppy: 50, y: 0 };
  const x = (year: number) => (year - v.start) * v.ppy;
  const yearAt = (px: number) => v.start + px / v.ppy;
  const viewEnd = yearAt(width);

  const placed = useMemo(
    () =>
      layoutLanes(calendar, shown, (e) => {
        const from = startPosition(calendar, e.start);
        const span = e.end ? Math.max(0, endPosition(calendar, e.end) - from) : 0;
        const label = labelPx(e.title) / v.ppy;
        return span * v.ppy > labelPx(e.title) + 12 ? span : span + label + 8 / v.ppy;
      }),
    [calendar, shown, v.ppy],
  );
  const lanes = placed.reduce((n, p) => Math.max(n, p.lane + 1), 0);
  const maxY = Math.max(0, TOP + lanes * LANE + 30 - height);

  const zoomAt = (factor: number, px = width / 2) => {
    const cur = viewRef.current;
    if (!cur) return;
    const ppy = Math.min(MAX_PPY, Math.max(MIN_PPY, cur.ppy * factor));
    const anchor = cur.start + px / cur.ppy;
    setView({ ...cur, ppy, start: anchor - px / ppy });
  };

  // Wheel zooms around the pointer; Shift+wheel (or a sideways swipe) pans.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = viewRef.current;
      if (!cur) return;
      const r = el.getBoundingClientRect();
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const d = e.shiftKey ? e.deltaY : e.deltaX;
        setView({ ...cur, start: cur.start + d / cur.ppy });
      } else zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const drag = useRef<{ sx: number; sy: number; start: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".tl-event")) return;
    drag.current = { sx: e.clientX, sy: e.clientY, start: v.start, y: v.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    setView({ ppy: v.ppy, start: d.start - dx / v.ppy, y: Math.min(maxY, Math.max(0, d.y - dy)) });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const create = (year: number) => setEditing({ event: { id: newEventId(), title: "", text: "", start: { year }, color: EVENT_COLORS[0], links: [] }, isNew: true });
  const edit = (event: WorldEvent) => setEditing({ event, isNew: false });
  const goTo = (event: WorldEvent) => {
    const from = startPosition(calendar, event.start);
    const to = event.end ? endPosition(calendar, event.end) : from;
    const p = placed.find((pl) => pl.event.id === event.id);
    setView({ ppy: v.ppy, start: (from + to) / 2 - width / 2 / v.ppy, y: p ? Math.min(maxY, Math.max(0, TOP + p.lane * LANE - height / 2)) : v.y });
  };

  // Ruler: round years, and months once there is room for them.
  const step = tickStep(v.ppy);
  const ticks: number[] = [];
  for (let year = Math.ceil(v.start / step) * step; year <= viewEnd && ticks.length < 400; year += step) ticks.push(year);
  const count = monthCount(calendar);
  const showMonths = v.ppy / count >= 46;
  const monthTicks: { pos: number; label: string }[] = [];
  if (showMonths) {
    const names = monthNames(calendar, locale, "short");
    for (let year = Math.floor(v.start); year <= viewEnd && monthTicks.length < 600; year++) {
      for (let m = 1; m < count; m++) {
        const pos = startPosition(calendar, { year, month: m });
        if (pos >= v.start && pos <= viewEnd) monthTicks.push({ pos, label: names[m] });
      }
    }
  }

  const toggleList = () => {
    localStorage.setItem("timeline-list", String(!list));
    setList(!list);
  };

  return (
    <div className="timeline-page">
      <div className="timeline-head">
        <Crumbs />
        <div className="world-head">
          <div>
            <h1 className="folder-title">{t("Timeline")}</h1>
            <p className="muted">{t("The history of your world, from its first age to the last page. Double-click the line to add an event.")}</p>
          </div>
          <div className="world-head-tools">
            <button onClick={openCalendar}>
              <CalendarDays size={15} /> {t("Calendar")}
            </button>
            <button onClick={() => setSettings(true)}>
              <Settings2 size={15} /> {t("Calendar settings")}
            </button>
            <button className="primary" onClick={() => create(today?.year ?? Math.round(yearAt(width / 2)))}>
              <Plus size={15} /> {t("New event")}
            </button>
          </div>
        </div>
        <div className="tl-bar">
          <label className="tl-search">
            <Search size={14} />
            <input value={query} placeholder={t("Show only events with…")} onChange={(e) => setQuery(e.target.value)} aria-label={t("Filter events")} />
          </label>
          <span className="cal-spacer" />
          <div className="cv-group tl-zoom">
            <button className="cv-tool" onClick={() => zoomAt(0.6)} title={t("Zoom out")} aria-label={t("Zoom out")}>
              <Minus size={16} />
            </button>
            <button className="cv-tool" onClick={fit} title={t("Show everything")} aria-label={t("Show everything")}>
              <Maximize size={15} />
            </button>
            <button className="cv-tool" onClick={() => zoomAt(1.6)} title={t("Zoom in")} aria-label={t("Zoom in")}>
              <Plus size={16} />
            </button>
          </div>
          <button className={`icon-btn${list ? " on" : ""}`} onClick={toggleList} title={t("Show the list of events")} aria-label={t("List of events")}>
            <List size={17} />
          </button>
        </div>
      </div>

      <div className="tl-body">
        <div
          ref={box}
          className="tl-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest(".tl-event")) return;
            const r = box.current!.getBoundingClientRect();
            create(Math.floor(yearAt(e.clientX - r.left)));
          }}
        >
          {eras.map((era) => {
            const left = x(era.start);
            const right = era.end !== undefined ? x(era.end + 1) : width + 10;
            if (right < 0 || left > width) return null;
            return (
              <div key={era.id} className="tl-era" style={{ left, width: Math.max(2, right - left), ["--era" as string]: era.color }}>
                <span style={{ marginLeft: Math.max(0, -left) + 8 }}>{era.name}</span>
              </div>
            );
          })}

          <div className="tl-ruler">
            {monthTicks.map((m) => (
              <span key={m.pos} className="tl-tick month" style={{ left: x(m.pos) }}>
                {m.label}
              </span>
            ))}
            {ticks.map((year) => (
              <span key={year} className="tl-tick" style={{ left: x(year) }}>
                {formatYear(calendar, year)}
              </span>
            ))}
          </div>
          {ticks.map((year) => (
            <i key={year} className="tl-grid" style={{ left: x(year) }} />
          ))}

          {today && x(startPosition(calendar, today)) >= 0 && x(startPosition(calendar, today)) <= width && (
            <div className="tl-today" style={{ left: x(startPosition(calendar, today)) }}>
              <span>{t("Story’s today")}</span>
            </div>
          )}

          <div className="tl-rows" style={{ transform: `translateY(${-v.y}px)` }}>
            {placed.map(({ event, from, to, lane }) => {
              const left = x(from);
              const span = Math.max(0, x(to) - left);
              const ranged = Boolean(event.end) && span > 0;
              if (left + span + labelPx(event.title) < -20 || left > width + 20) return null;
              const inside = ranged && span > labelPx(event.title) + 12;
              return (
                <button
                  key={event.id}
                  className={`tl-event${ranged ? " ranged" : ""}${inside ? " inside" : ""}`}
                  style={{ left, top: TOP + lane * LANE, ["--event" as string]: event.color, ["--span" as string]: `${Math.max(span, 6)}px` }}
                  onClick={() => edit(event)}
                  title={`${formatRange(calendar, event, locale)}${event.text ? `\n${event.text}` : ""}`}
                >
                  {ranged ? <i className="tl-bar-shape" /> : <i className="tl-dot" />}
                  <span className="tl-label">{event.title || t("Untitled event")}</span>
                </button>
              );
            })}
          </div>

          {events.length === 0 && (
            <div className="tl-empty">
              <p>{t("Your world’s history is empty.")}</p>
              <p className="muted">{t("Add an event, or set up eras in the calendar settings, and they will appear here in order.")}</p>
              <button className="primary" onClick={() => create(today?.year ?? 1)}>
                <Plus size={15} /> {t("Add the first event")}
              </button>
            </div>
          )}
          {events.length > 0 && shown.length === 0 && <p className="tl-empty muted">{t("No events match.")}</p>}
        </div>

        {list && (
          <aside className="tl-list">
            {shown.length === 0 ? (
              <p className="empty-hint">{events.length ? t("No events match.") : t("No events yet.")}</p>
            ) : (
              <ol>
                {shown.map((e, i) => {
                  const era = eraOf(eras, e.start.year);
                  const prevEra = i > 0 ? eraOf(eras, shown[i - 1].start.year) : undefined;
                  return (
                    <li key={e.id}>
                      {era && era !== prevEra && (
                        <h4 className="tl-list-era" style={{ ["--era" as string]: era.color }}>
                          {era.name}
                        </h4>
                      )}
                      <button className="tl-list-item" style={{ ["--event" as string]: e.color }} onClick={() => goTo(e)} onDoubleClick={() => edit(e)}>
                        <i />
                        <span className="tl-list-date">{formatRange(calendar, e, locale)}</span>
                        <strong>{e.title || t("Untitled event")}</strong>
                        {e.links.length > 0 && <small>{e.links.join(", ")}</small>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {shown.length > 0 && <p className="muted small tl-list-hint">{t("Click to find it on the line, double-click to edit.")}</p>}
          </aside>
        )}
      </div>

      {editing && <EventDialog event={editing.event} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {settings && <WorldSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
