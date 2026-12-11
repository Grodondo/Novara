import { create } from "zustand";
import { fsApi } from "./api";
import { dayKey, recordTotal, type DayStat, type Stats } from "./statsCore";
import { useStore } from "./store";
import { totalsByPath } from "./tree";

export * from "./statsCore";

const FILE = ".stats.json";

interface StatsState {
  stats: Stats;
}
export const useStats = create<StatsState>(() => ({ stats: {} }));

function parse(text: string | null): Stats {
  try {
    const raw = JSON.parse(text ?? "{}") as Record<string, Partial<DayStat>>;
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => Number.isFinite(v?.start) && Number.isFinite(v?.end))) as Stats;
  } catch {
    return {};
  }
}

let loadedRoot: string | null = null;
let timer: number | undefined;

/** Keeps today's count up to date as the book changes, and saves it (a few seconds after the last change) in the book folder. */
export function initStats(): () => void {
  const record = () => {
    const { root, tree, words } = useStore.getState();
    if (!root || loadedRoot !== root) return;
    const total = totalsByPath(tree, words).get("Manuscript") ?? 0;
    const current = useStats.getState().stats;
    const next = recordTotal(current, dayKey(), total);
    if (next === current) return;
    useStats.setState({ stats: next });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void fsApi.writeText(root, FILE, JSON.stringify(next)).catch(() => undefined), 4000);
  };

  return useStore.subscribe((s, prev) => {
    if (!s.root) {
      loadedRoot = null;
      if (Object.keys(useStats.getState().stats).length) useStats.setState({ stats: {} });
      return;
    }
    if (s.root !== loadedRoot) {
      const root = s.root;
      loadedRoot = null;
      void fsApi.readText(root, FILE).then((text) => {
        if (useStore.getState().root !== root) return;
        useStats.setState({ stats: parse(text) });
        loadedRoot = root;
        record();
      });
      return;
    }
    if (s.words !== prev.words || s.tree !== prev.tree) record();
  });
}
