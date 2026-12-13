import { LocateFixed, Plus, Search } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store";
import {
  endPosition,
  EVENT_COLORS,
  eraOf,
  formatDate,
  formatYear,
  monthNames,
  sortEvents,
  startPosition,
  type Era,
  type WorldDate,
  type WorldEvent,
} from "../lib/world";
import { EventDialog, newEventId } from "./WorldEvent";
import { WorldSettings } from "./WorldSettings";
import { clearWorldFocus, EventCard, peekWorldFocus, showOnCalendar, WorldHeader } from "./WorldShell";
import { currentLanguage, plural, t } from "../i18n";

type Item = { kind: "event"; event: WorldEvent; pos: number; end: number } | { kind: "present"; date: WorldDate; pos: number; end: number };
interface Group {
  era?: Era;
  start: number;
  items: Item[];
}

/** The history of the world, read top to bottom like a chronicle and grouped into its eras, with a strip of the whole span above. */
export function TimelineView() {
  const world = useStore((s) => s.world);
  const { calendar, events, eras, today } = world;
  const locale = currentLanguage();
  const months = monthNames(calendar, locale);

  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ event: WorldEvent; isNew: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [visible, setVisible] = useState<[number, number] | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const all = useMemo(() => sortEvents(calendar, events), [calendar, events]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter((e) => [e.title, e.text, ...e.links].some((s) => s.toLowerCase().includes(q))) : all;
  }, [all, query]);

  // Events (and the story's present) in order, gathered into the eras they fall in.
  const groups = useMemo(() => {
    const items: Item[] = shown.map((event) => {
      const pos = startPosition(calendar, event.start);
      return { kind: "event", event, pos, end: event.end ? Math.max(pos, endPosition(calendar, event.end)) : pos };
    });
    if (today && !query.trim()) {
      const pos = startPosition(calendar, today);
      const at = items.findIndex((i) => i.pos > pos);
      items.splice(at < 0 ? items.length : at, 0, { kind: "present", date: today, pos, end: pos });
    }
    const out: Group[] = [];
    for (const item of items) {
      const era = eraOf(eras, Math.floor(item.pos));
      const last = out[out.length - 1];
      if (last && last.era?.id === era?.id) last.items.push(item);
      else out.push({ era, start: era ? era.start : item.pos, items: [item] });
    }
    if (!query.trim()) for (const era of eras) if (!out.some((g) => g.era?.id === era.id)) out.push({ era, start: era.start, items: [] });
    return out.sort((a, b) => a.start - b.start);
  }, [shown, calendar, eras, today, query]);

  // The span the strip covers: every event, era and the story's present.
  const range = useMemo(() => {
    const points: number[] = [];
    for (const e of all) points.push(startPosition(calendar, e.start), e.end ? endPosition(calendar, e.end) : startPosition(calendar, e.start));
    for (const era of eras) points.push(era.start, ...(era.end !== undefined ? [era.end + 1] : []));
    if (today) points.push(startPosition(calendar, today));
    if (!points.length) return null;
    let lo = Math.min(...points);
    let hi = Math.max(...points);
    if (hi - lo < 1) (lo -= 0.5), (hi += 0.5);
    const pad = (hi - lo) * 0.02;
    return { lo: lo - pad, hi: hi + pad };
  }, [all, eras, today, calendar]);
  const pct = (pos: number) => (range ? ((pos - range.lo) / (range.hi - range.lo)) * 100 : 0);

  // Which stretch of history is on screen, drawn as a window on the strip.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      let lo = Infinity;
      let hi = -Infinity;
      for (const row of el.querySelectorAll<HTMLElement>("[data-pos]")) {
        const r = row.getBoundingClientRect();
        if (r.bottom < box.top + 120 || r.top > box.bottom) continue;
        lo = Math.min(lo, Number(row.dataset.pos));
        hi = Math.max(hi, Number(row.dataset.end));
      }
      setVisible(Number.isFinite(lo) ? [lo, hi] : null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener("scroll", onScroll);
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [groups]);

  const reveal = (id: string) => {
    const row = scroller.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1800);
  };
  // Arriving from the calendar's "On the timeline".
  useLayoutEffect(() => {
    const id = peekWorldFocus()?.eventId;
    clearWorldFocus();
    if (id) requestAnimationFrame(() => reveal(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Clicking the strip jumps to the event nearest that moment. */
  const jump = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!range || !shown.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const pos = range.lo + ((e.clientX - r.left) / r.width) * (range.hi - range.lo);
    let best = shown[0];
    let gap = Infinity;
    for (const ev of shown) {
      const d = Math.abs(startPosition(calendar, ev.start) - pos);
      if (d < gap) (gap = d), (best = ev);
    }
    reveal(best.id);
  };

  const create = (start: WorldDate) => setEditing({ event: { id: newEventId(), title: "", text: "", start, color: EVENT_COLORS[0], links: [] }, isNew: true });
  const edit = (event: WorldEvent) => setEditing({ event, isNew: false });
  const dayAndMonth = (d: WorldDate) => (d.month === undefined ? "" : d.day === undefined ? months[d.month] : `${d.day} ${months[d.month]}`);

  return (
    <div className="page-scroll" ref={scroller}>
      <div className="folder-page wide world-page">
        <WorldHeader tab="timeline" onSettings={() => setSettings(true)} onNew={() => create(today ? { year: today.year } : { year: 1 })} />

        {events.length === 0 && eras.length === 0 ? (
          <div className="chron-empty">
            <p>{t("Your world’s history is empty.")}</p>
            <p className="muted">{t("Add an event, or set up eras in the calendar settings, and they will appear here in order.")}</p>
            <button className="primary" onClick={() => create(today ? { year: today.year } : { year: 1 })}>
              <Plus size={15} /> {t("Add the first event")}
            </button>
          </div>
        ) : (
          <div className="chron-body">
            {range && (
              <div className="chron-strip-wrap">
                <div className="chron-strip" onClick={jump} title={t("Click to jump there")} role="img" aria-label={t("The whole history")}>
                  {eras.map((era) => {
                    const left = pct(era.start);
                    const right = pct(era.end !== undefined ? era.end + 1 : range.hi);
                    return (
                      <span key={era.id} className="chron-strip-era" style={{ left: `${left}%`, width: `${Math.max(0.5, right - left)}%`, ["--era" as string]: era.color }}>
                        <em>{era.name}</em>
                      </span>
                    );
                  })}
                  {all.map((e) => {
                    const from = pct(startPosition(calendar, e.start));
                    const to = e.end ? pct(endPosition(calendar, e.end)) : from;
                    const dim = query.trim() && !shown.includes(e);
                    return <i key={e.id} className={`chron-strip-mark${dim ? " dim" : ""}`} style={{ left: `${from}%`, width: to - from > 0.6 ? `${to - from}%` : undefined, ["--event" as string]: e.color }} />;
                  })}
                  {today && <b className="chron-strip-today" style={{ left: `${pct(startPosition(calendar, today))}%` }} />}
                  {visible && <span className="chron-strip-window" style={{ left: `${pct(visible[0])}%`, width: `max(4px, ${pct(visible[1]) - pct(visible[0])}%)` }} />}
                </div>
                <div className="chron-strip-ends">
                  <span>{formatYear(calendar, Math.round(range.lo))}</span>
                  <span>{formatYear(calendar, Math.round(range.hi))}</span>
                </div>
              </div>
            )}

            <div className="chron-tools">
              <label className="chron-search">
                <Search size={14} />
                <input value={query} placeholder={t("Show only events with…")} onChange={(e) => setQuery(e.target.value)} aria-label={t("Filter events")} />
              </label>
              <span className="muted small">{plural(shown.length, "{n} event", "{n} events")}</span>
            </div>

            {shown.length === 0 && query.trim() ? (
              <p className="chron-none muted">{t("No events match.")}</p>
            ) : (
              <div className="chronicle">
                {groups.map((group, gi) => (
                  <section key={group.era?.id ?? `none-${gi}`} className={`chron-group${group.era ? "" : " outside"}`} style={group.era ? { ["--era" as string]: group.era.color } : undefined}>
                    {(group.era || eras.length > 0) && (
                      <header className="chron-era">
                        <h3>{group.era ? group.era.name : t("Outside any era")}</h3>
                        {group.era && (
                          <span>
                            {formatYear(calendar, group.era.start)} – {group.era.end !== undefined ? formatYear(calendar, group.era.end) : t("now")}
                          </span>
                        )}
                      </header>
                    )}
                    <ol>
                      {group.items.map((item, i) => {
                        const prev = group.items[i - 1];
                        const years = prev ? Math.floor(item.pos) - Math.floor(prev.end) : 0;
                        const sameYear = prev && Math.floor(prev.pos) === Math.floor(item.pos);
                        const date = item.kind === "event" ? item.event.start : item.date;
                        const gap = years >= 1 && <li className="chron-gap"><span>{plural(years, "{n} year later", "{n} years later")}</span></li>;
                        if (item.kind === "present")
                          return (
                            <Fragment key="present">
                              {gap}
                              <li className="chron-item chron-present" data-pos={item.pos} data-end={item.end}>
                                <div className="chron-when">
                                  {!sameYear && <strong>{formatYear(calendar, date.year)}</strong>}
                                  <small>{dayAndMonth(date)}</small>
                                </div>
                                <div className="chron-spine">
                                  <i />
                                </div>
                                <p>
                                  <LocateFixed size={14} /> {t("The story’s present")}
                                  <span>{formatDate(calendar, date, locale)}</span>
                                </p>
                              </li>
                            </Fragment>
                          );
                        const { event } = item;
                        return (
                          <Fragment key={event.id}>
                            {gap}
                            <li className={`chron-item${flash === event.id ? " flash" : ""}`} data-pos={item.pos} data-end={item.end} data-id={event.id}>
                              <div className="chron-when">
                                {!sameYear && <strong>{formatYear(calendar, date.year)}</strong>}
                                <small>{dayAndMonth(date)}</small>
                              </div>
                              <div className="chron-spine" style={{ ["--event" as string]: event.color }}>
                                <i />
                              </div>
                              <EventCard
                                event={event}
                                showDate={Boolean(event.end)}
                                onEdit={() => edit(event)}
                                action={event.start.month !== undefined ? { label: t("Show in the calendar"), onClick: () => showOnCalendar(event.start) } : undefined}
                              />
                            </li>
                          </Fragment>
                        );
                      })}
                    </ol>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {editing && <EventDialog event={editing.event} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {settings && <WorldSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
