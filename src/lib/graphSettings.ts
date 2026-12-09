import { useState } from "react";
import type { Section } from "./links";

/** Everything the graph's settings panel can change (the same four groups Obsidian uses). */
export interface GraphSettings {
  // Filters
  orphans: boolean;
  existingOnly: boolean;
  /** Show picture files (portraits, maps) as dots too. */
  attachments: boolean;
  appearances: boolean;
  hidden: Section[];
  // Display
  arrows: boolean;
  /** 0 shows every label all the time, 1 only when zoomed in a lot. */
  textFade: number;
  nodeSize: number;
  linkWidth: number;
  // Forces
  center: number;
  repel: number;
  linkForce: number;
  linkDistance: number;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  orphans: true,
  existingOnly: true,
  attachments: false,
  appearances: true,
  hidden: [],
  arrows: false,
  textFade: 0.45,
  nodeSize: 1,
  linkWidth: 1,
  center: 0.3,
  repel: 0.45,
  linkForce: 0.6,
  linkDistance: 70,
};

const KEY = "graph-settings";

function load(): GraphSettings {
  try {
    return { ...DEFAULT_GRAPH_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<GraphSettings>) };
  } catch {
    return DEFAULT_GRAPH_SETTINGS;
  }
}

/** Graph settings that persist between sessions and are shared by every graph in the app. */
export function useGraphSettings(): [GraphSettings, (patch: Partial<GraphSettings>) => void, () => void] {
  const [settings, setSettings] = useState<GraphSettings>(load);
  const update = (patch: Partial<GraphSettings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  const reset = () => {
    localStorage.removeItem(KEY);
    setSettings(DEFAULT_GRAPH_SETTINGS);
  };
  return [settings, update, reset];
}
