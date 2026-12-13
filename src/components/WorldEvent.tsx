import { Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { buildResolver } from "../lib/links";
import { searchEntries } from "../lib/search";
import { useStore } from "../lib/store";
import { clampDate, daysInMonth, EVENT_COLORS, monthCount, monthNames, type WorldCalendar, type WorldDate, type WorldEvent } from "../lib/world";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { currentLanguage, t } from "../i18n";

export const newEventId = () => crypto.randomUUID();

/** Year, then (optionally) month, then (optionally) day: a date only as precise as the writer knows it. */
export function DatePicker({ calendar, value, onChange, label }: { calendar: WorldCalendar; value: WorldDate; onChange: (date: WorldDate) => void; label: string }) {
  const months = monthNames(calendar, currentLanguage());
  const days = value.month !== undefined ? daysInMonth(calendar, value.year, value.month) : 0;
  const [yearText, setYearText] = useState(String(value.year));
  return (
    <div className="field">
      <span>{label}</span>
      <div className="date-picker">
        <input
          type="number"
          className="date-year"
          aria-label={t("Year")}
          value={yearText}
          onChange={(e) => {
            setYearText(e.target.value);
            const year = Number.parseInt(e.target.value, 10);
            if (Number.isFinite(year)) onChange(clampDate(calendar, { ...value, year }));
          }}
          onBlur={() => setYearText(String(value.year))}
        />
        <select
          aria-label={t("Month")}
          value={value.month ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? { year: value.year } : clampDate(calendar, { ...value, month: Number(e.target.value) }))}
        >
          <option value="">{t("Any month")}</option>
          {months.slice(0, monthCount(calendar)).map((m, i) => (
            <option key={i} value={i}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label={t("Day")}
          disabled={value.month === undefined}
          value={value.day ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? { year: value.year, month: value.month } : { ...value, day: Number(e.target.value) })}
        >
          <option value="">{t("Any day")}</option>
          {Array.from({ length: days }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** The characters, places and pages an event involves, as chips; type to add one from the book. */
function LinkPicker({ links, onChange }: { links: string[]; onChange: (links: string[]) => void }) {
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);
  const [query, setQuery] = useState("");
  const results = query.trim() ? searchEntries(resolver.entries.values(), query, 6).filter((r) => r.kind !== "folder" && !links.includes(r.target)) : [];
  const add = (name: string) => {
    const clean = name.trim();
    if (clean && !links.some((l) => l.toLowerCase() === clean.toLowerCase())) onChange([...links, clean]);
    setQuery("");
  };
  return (
    <div className="field">
      <span>{t("Who and where")}</span>
      <div className="chips event-links">
        {links.map((link) => {
          const path = resolver.resolve(link);
          const character = path ? characters.find((c) => c.id === path) : undefined;
          return (
            <span className={`chip${path ? "" : " missing"}`} key={link} title={path ? undefined : t("Not in the book yet")}>
              {character && <Avatar character={character} size={14} />}
              {character?.name ?? link}
              <button onClick={() => onChange(links.filter((l) => l !== link))} aria-label={t("Remove")}>
                ×
              </button>
            </span>
          );
        })}
        <div className="event-link-input">
          <input
            value={query}
            placeholder={t("Add a character, place or page")}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(results[0]?.target ?? query);
              } else if (e.key === "Backspace" && !query && links.length) onChange(links.slice(0, -1));
            }}
          />
          {results.length > 0 && (
            <ul className="event-suggestions">
              {results.map((r) => (
                <li key={r.path}>
                  <button onMouseDown={(e) => e.preventDefault()} onClick={() => add(r.target)}>
                    <span>{r.label}</span>
                    <small>{r.hint}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** Creating or changing one event of the world. */
export function EventDialog({ event, isNew, onClose }: { event: WorldEvent; isNew: boolean; onClose: () => void }) {
  const calendar = useStore((s) => s.world.calendar);
  const setWorld = useStore((s) => s.setWorld);
  const [draft, setDraft] = useState<WorldEvent>(event);
  const [lasts, setLasts] = useState(Boolean(event.end));
  const set = (patch: Partial<WorldEvent>) => setDraft((d) => ({ ...d, ...patch }));

  const save = () => {
    const clean: WorldEvent = { ...draft, title: draft.title.trim() || t("Untitled event"), text: draft.text.trim() };
    if (!lasts) delete clean.end;
    setWorld((w) => ({ ...w, events: isNew ? [...w.events, clean] : w.events.map((e) => (e.id === clean.id ? clean : e)) }));
    onClose();
  };
  const remove = () => {
    setWorld((w) => ({ ...w, events: w.events.filter((e) => e.id !== event.id) }));
    onClose();
  };

  return (
    <Modal
      title={isNew ? t("New event") : t("Event")}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="danger event-delete" onClick={remove}>
              <Trash2 size={14} /> {t("Delete")}
            </button>
          )}
          <button onClick={onClose}>{t("Cancel")}</button>
          <button className="primary" onClick={save}>
            {isNew ? t("Add event") : t("Save")}
          </button>
        </>
      }
    >
      <div className="event-form">
        <label className="field">
          <span>{t("What happens")}</span>
          <input
            autoFocus
            className="event-title"
            value={draft.title}
            placeholder={t("e.g. The lighter drifts into Saltmere")}
            onChange={(e) => set({ title: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        </label>
        <DatePicker calendar={calendar} label={lasts ? t("From") : t("When")} value={draft.start} onChange={(start) => set({ start })} />
        <label className="check">
          <input
            type="checkbox"
            checked={lasts}
            onChange={(e) => {
              setLasts(e.target.checked);
              if (e.target.checked && !draft.end) set({ end: draft.start });
            }}
          />
          {t("Lasts a while (has an end date)")}
        </label>
        {lasts && <DatePicker calendar={calendar} label={t("Until")} value={draft.end ?? draft.start} onChange={(end) => set({ end })} />}
        <LinkPicker links={draft.links} onChange={(links) => set({ links })} />
        <label className="field">
          <span>{t("Notes")}</span>
          <textarea rows={4} value={draft.text} onChange={(e) => set({ text: e.target.value })} spellCheck />
        </label>
        <div className="field">
          <span>{t("Colour")}</span>
          <div className="event-colors">
            {EVENT_COLORS.map((c) => (
              <button key={c} className={`cv-swatch${draft.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => set({ color: c })} aria-label={t("Colour {c}", { c })} />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** One event as a compact line: colour, title, and the people and places in it. Clicking opens it. */
export function EventChip({ event, onOpen, showDate }: { event: WorldEvent; onOpen: () => void; showDate?: string }) {
  return (
    <button className="event-chip" style={{ ["--event" as string]: event.color }} onClick={onOpen} title={event.text || event.title}>
      <i />
      <span>{event.title || t("Untitled event")}</span>
      {showDate && <small>{showDate}</small>}
    </button>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon-btn small" onClick={onClick} aria-label={t("Close")}>
      <X size={16} />
    </button>
  );
}
