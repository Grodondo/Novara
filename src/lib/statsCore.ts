/** Optional targets, set in Tools → Writing goals. */
export interface Goals {
  /** Words the manuscript should reach. */
  total?: number;
  /** Words to write each day. */
  daily?: number;
  /** YYYY-MM-DD */
  deadline?: string;
}

/** The manuscript's word count when a day began and the latest count seen that day. */
export interface DayStat {
  start: number;
  end: number;
}
export type Stats = Record<string, DayStat>;


export function dayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Notes the manuscript's word count for `day`. A new day starts from where the last one ended, so what was written between sessions still counts. */
export function recordTotal(stats: Stats, day: string, total: number): Stats {
  const today = stats[day];
  if (today?.end === total) return stats;
  if (today) return { ...stats, [day]: { ...today, end: total } };
  const earlier = Object.keys(stats).filter((d) => d < day).sort();
  const start = earlier.length ? stats[earlier[earlier.length - 1]].end : total;
  return { ...stats, [day]: { start, end: total } };
}

/** Net words written on a day (never below zero). */
export const writtenOn = (stats: Stats, day: string) => Math.max(0, (stats[day]?.end ?? 0) - (stats[day]?.start ?? 0));

/** Days in a row, ending today or yesterday, on which the daily goal was met. */
export function streak(stats: Stats, daily: number, today: string): number {
  if (daily <= 0) return 0;
  let count = 0;
  const cursor = new Date(`${today}T12:00:00`);
  if (writtenOn(stats, today) < daily) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    if (writtenOn(stats, dayKey(cursor)) < daily) return count;
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
}

/** Words per day still needed to reach `target` by `deadline`, counting today; null without both or once the date has passed. */
export function wordsPerDayNeeded(total: number, target: number | undefined, deadline: string | undefined, today: string): number | null {
  if (!target || !deadline) return null;
  const days = Math.round((new Date(`${deadline}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000) + 1;
  if (days < 1) return null;
  return Math.max(0, Math.ceil((target - total) / days));
}

export const lastDays = (stats: Stats, count: number, today: string) => {
  const cursor = new Date(`${today}T12:00:00`);
  const days: { day: string; words: number }[] = [];
  for (let i = 0; i < count; i++) {
    const day = dayKey(cursor);
    days.unshift({ day, words: writtenOn(stats, day) });
    cursor.setDate(cursor.getDate() - 1);
  }
  return days;
};
