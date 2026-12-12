import { useMemo } from "react";
import { dayKey, lastDays, streak, useStats, wordsPerDayNeeded, writtenOn, type Goals } from "../lib/stats";
import { useStore } from "../lib/store";
import { totalsByPath } from "../lib/tree";
import { Modal } from "./Modal";
import { t, nWords, plural } from "../i18n";

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="goal-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value?: number; onChange: (n: number | undefined) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        key={value ?? "none"}
        type="number"
        min={0}
        step={50}
        defaultValue={value ?? ""}
        placeholder={t("No goal")}
        onBlur={(e) => onChange(e.target.value ? Math.max(0, Math.round(Number(e.target.value))) || undefined : undefined)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
}

/** Optional word targets and a look at how the writing has been going. Nothing here is shown elsewhere until a goal is set. */
export function GoalsDialog() {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const goals = useStore((s) => s.meta?.goals) ?? {};
  const stats = useStats((s) => s.stats);
  const { openDialog, updateMeta } = useStore.getState();
  const today = dayKey();
  const total = useMemo(() => totalsByPath(tree, words).get("Manuscript") ?? 0, [tree, words]);
  const set = (patch: Partial<Goals>) => updateMeta({ goals: { ...goals, ...patch } });
  const done = writtenOn(stats, today);
  const days = lastDays(stats, 14, today);
  const peak = Math.max(goals.daily ?? 0, ...days.map((d) => d.words), 1);
  const needed = wordsPerDayNeeded(total, goals.total, goals.deadline, today);
  const run = goals.daily ? streak(stats, goals.daily, today) : 0;

  return (
    <Modal title={t("Writing goals")} onClose={() => openDialog(null)}>
      <div className="goals">
        <p className="muted">{t("Everything here is optional. Words count only in the Manuscript; deleting words subtracts them.")}</p>

        <section className="goal-today">
          <div className="goal-line">
            <strong>{t("Today")}</strong>
            <span>
              {goals.daily ? t("{done} words of {goal}", { done: done.toLocaleString(), goal: goals.daily.toLocaleString() }) : nWords(done)}
            </span>
          </div>
          {goals.daily ? <Bar value={done} max={goals.daily} /> : null}
          {run > 0 && <p className="muted">{plural(run, "{n} day in a row meeting the daily goal.", "{n} days in a row meeting the daily goal.")}</p>}
        </section>

        {goals.total ? (
          <section>
            <div className="goal-line">
              <strong>{t("Manuscript")}</strong>
              <span>
                {t("{done} of {goal} words", { done: total.toLocaleString(), goal: goals.total.toLocaleString() })}
              </span>
            </div>
            <Bar value={total} max={goals.total} />
            {needed !== null && <p className="muted">{needed === 0 ? t("You are on track.") : t("About {n} words a day to finish by {date}.", { n: needed.toLocaleString(), date: goals.deadline ?? "" })}</p>}
          </section>
        ) : null}

        <section className="goal-chart" aria-label={t("Words written in the last 14 days")}>
          {days.map((d) => (
            <span key={d.day} className={`goal-col${d.day === today ? " today" : ""}`} title={`${d.day}: ${nWords(d.words)}`}>
              <i style={{ height: `${Math.max(2, (d.words / peak) * 100)}%` }} />
            </span>
          ))}
        </section>

        <div className="goal-fields">
          <NumberField label={t("Words per day")} value={goals.daily} onChange={(daily) => set({ daily })} />
          <NumberField label={t("Manuscript length goal")} value={goals.total} onChange={(total) => set({ total })} />
          <label className="field">
            <span>{t("Finish by")}</span>
            <input type="date" value={goals.deadline ?? ""} onChange={(e) => set({ deadline: e.target.value || undefined })} />
          </label>
        </div>
      </div>
    </Modal>
  );
}
