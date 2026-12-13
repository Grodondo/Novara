import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useStore } from "../lib/store";
import { EVENT_COLORS, formatYear, type CustomMonth, type Era, type WorldCalendar, type WorldData, type WorldDate } from "../lib/world";
import { DatePicker, newEventId } from "./WorldEvent";
import { Modal } from "./Modal";
import { t } from "../i18n";

/** How the world counts time: Earth's calendar or one of the writer's own, what years are called, "today" in the story, and its eras. */
export function WorldSettings({ onClose }: { onClose: () => void }) {
  const world = useStore((s) => s.world);
  const setWorld = useStore((s) => s.setWorld);
  const [draft, setDraft] = useState<WorldData>(world);
  const cal = draft.calendar;
  const setCal = (patch: Partial<WorldCalendar>) => setDraft((d) => ({ ...d, calendar: { ...d.calendar, ...patch } }));
  const setMonth = (i: number, patch: Partial<CustomMonth>) => setCal({ months: cal.months.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const setEra = (id: string, patch: Partial<Era>) => setDraft((d) => ({ ...d, eras: d.eras.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const [weekdayText, setWeekdayText] = useState(cal.weekdays.join(", "));

  const save = () => {
    const weekdays = weekdayText
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean);
    const months = cal.months.map((m) => ({ name: m.name.trim() || "?", days: Math.max(1, Math.min(400, Math.round(m.days) || 1)) }));
    const eras = draft.eras.map((e) => ({ ...e, name: e.name.trim() || t("Untitled era"), ...(e.end !== undefined && e.end < e.start ? { end: undefined } : {}) }));
    setWorld(() => ({ ...draft, eras, calendar: { ...cal, months: months.length ? months : cal.months, weekdays: weekdays.length ? weekdays : cal.weekdays } }));
    onClose();
  };

  const useCustom = () => {
    // Fresh month names in the writer's language the first time they switch.
    const untouched = cal.months.every((m, i) => m.name === `Month ${i + 1}`);
    setCal({ kind: "custom", ...(untouched ? { months: cal.months.map((m, i) => ({ ...m, name: t("Month {n}", { n: i + 1 }) })) } : {}) });
    if (cal.weekdays.every((w, i) => w === `Day ${i + 1}`)) setWeekdayText(cal.weekdays.map((_, i) => t("Day {n}", { n: i + 1 })).join(", "));
  };

  return (
    <Modal
      title={t("Calendar settings")}
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose}>{t("Cancel")}</button>
          <button className="primary" onClick={save}>
            {t("Save")}
          </button>
        </>
      }
    >
      <div className="world-settings">
        <section>
          <h3>{t("Calendar")}</h3>
          <div className="seg">
            <button className={cal.kind === "earth" ? "on" : ""} onClick={() => setCal({ kind: "earth" })}>
              {t("Earth’s calendar")}
            </button>
            <button className={cal.kind === "custom" ? "on" : ""} onClick={useCustom}>
              {t("A calendar of my own")}
            </button>
          </div>
          <p className="muted small">
            {cal.kind === "earth"
              ? t("Real months, leap years and weekdays. Good for stories set in our world, past or future.")
              : t("Name your own months and weekdays, and give each month as many days as you like.")}
          </p>

          {cal.kind === "custom" && (
            <>
              <div className="month-editor">
                {cal.months.map((m, i) => (
                  <div className="month-row" key={i}>
                    <span className="muted">{i + 1}</span>
                    <input value={m.name} aria-label={t("Month name")} onChange={(e) => setMonth(i, { name: e.target.value })} />
                    <input type="number" min={1} max={400} value={m.days} aria-label={t("Days")} onChange={(e) => setMonth(i, { days: Number(e.target.value) })} />
                    <span className="muted small">{t("days")}</span>
                    <button className="icon-btn small" disabled={cal.months.length <= 1} onClick={() => setCal({ months: cal.months.filter((_, j) => j !== i) })} aria-label={t("Remove month")}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button className="add-row" onClick={() => setCal({ months: [...cal.months, { name: t("Month {n}", { n: cal.months.length + 1 }), days: 30 }] })}>
                  <Plus size={14} /> {t("Add a month")}
                </button>
              </div>
              <label className="field">
                <span>{t("Days of the week, separated by commas")}</span>
                <input value={weekdayText} onChange={(e) => setWeekdayText(e.target.value)} />
              </label>
              <p className="muted small">{t("{n} days in a year", { n: cal.months.reduce((s, m) => s + (Math.round(m.days) || 0), 0) })}</p>
            </>
          )}
        </section>

        <section>
          <h3>{t("Counting years")}</h3>
          <div className="field-row">
            <label className="field">
              <span>{t("After year 0")}</span>
              <input value={cal.era} placeholder={t("e.g. AD, or AG for “after the Guild”")} onChange={(e) => setCal({ era: e.target.value })} />
            </label>
            <label className="field">
              <span>{t("Before year 0")}</span>
              <input value={cal.beforeEra} placeholder={t("e.g. BC")} onChange={(e) => setCal({ beforeEra: e.target.value })} />
            </label>
          </div>
          <p className="muted small">{t("Year 29 will read “{a}”, year −200 “{b}”.", { a: formatYear(cal, 29), b: formatYear(cal, -200) })}</p>
        </section>

        <section>
          <h3>{t("The story’s present")}</h3>
          <label className="check">
            <input type="checkbox" checked={Boolean(draft.today)} onChange={(e) => setDraft((d) => ({ ...d, today: e.target.checked ? (d.today ?? ({ year: 1, month: 0, day: 1 } as WorldDate)) : undefined }))} />
            {t("Mark “today” in the story")}
          </label>
          {draft.today && <DatePicker calendar={cal} label={t("Today is")} value={draft.today} onChange={(today) => setDraft((d) => ({ ...d, today }))} />}
          <p className="muted small">{t("The calendar opens on this day and the timeline draws a line through it.")}</p>
        </section>

        <section>
          <h3>{t("Eras")}</h3>
          <p className="muted small">{t("Long stretches of history, shown as bands along the timeline.")}</p>
          {draft.eras.map((era) => (
            <div className="era-row" key={era.id}>
              <input className="era-name" value={era.name} placeholder={t("Name")} aria-label={t("Era name")} onChange={(e) => setEra(era.id, { name: e.target.value })} />
              <label>
                <span className="muted small">{t("from")}</span>
                <input type="number" value={era.start} aria-label={t("First year")} onChange={(e) => setEra(era.id, { start: Math.trunc(Number(e.target.value)) || 0 })} />
              </label>
              <label>
                <span className="muted small">{t("to")}</span>
                <input
                  type="number"
                  value={era.end ?? ""}
                  placeholder={t("now")}
                  aria-label={t("Last year")}
                  onChange={(e) => setEra(era.id, { end: e.target.value === "" ? undefined : Math.trunc(Number(e.target.value)) })}
                />
              </label>
              <span className="era-colors">
                {EVENT_COLORS.slice(0, 6).map((c) => (
                  <button key={c} className={`cv-swatch${era.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => setEra(era.id, { color: c })} aria-label={t("Colour {c}", { c })} />
                ))}
              </span>
              <button className="icon-btn small" onClick={() => setDraft((d) => ({ ...d, eras: d.eras.filter((e) => e.id !== era.id) }))} aria-label={t("Remove era")}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button
            className="add-row"
            onClick={() => {
              const last = draft.eras.reduce((m, e) => Math.max(m, (e.end ?? e.start) + 1), draft.today?.year ?? 0);
              setDraft((d) => ({ ...d, eras: [...d.eras, { id: newEventId(), name: "", start: d.eras.length ? last : 0, color: EVENT_COLORS[d.eras.length % 6] }] }));
            }}
          >
            <Plus size={14} /> {t("Add an era")}
          </button>
        </section>
      </div>
    </Modal>
  );
}
