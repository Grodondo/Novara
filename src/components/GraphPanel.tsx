import { Maximize, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { useGraphSettings, type GraphSettings } from "../lib/graphSettings";
import { filterGraph, localGraph, SECTION_LABEL, type Section } from "../lib/links";
import { useStore } from "../lib/store";
import { useAppearances, useGraph, useLinkIndex } from "../lib/useLinks";
import { GraphView, SECTION_COLOR } from "./GraphView";

const GROUPS: Section[] = ["manuscript", "characters", "places", "notes", "research"];

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="gs-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="gs-switch">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden />
    </label>
  );
}

interface Props {
  /** Show this section and whatever it connects to; null shows the whole book. */
  section?: Section | null;
  /** Show only what is near this page (the local graph). */
  focus?: string;
  compact?: boolean;
}

/** The graph with Obsidian's controls: filters, groups, display and forces. */
export function GraphPanel({ section = null, focus, compact }: Props) {
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const [settings, update, reset] = useGraphSettings();
  const [panel, setPanel] = useState(false);
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState(1);
  const [fitSignal, setFitSignal] = useState(0);

  const index = useLinkIndex();
  const appearances = useAppearances(settings.appearances);
  const full = useGraph(index, appearances, !settings.existingOnly);

  const graph = useMemo(() => {
    let base = full;
    if (focus) base = localGraph(full, focus, depth);
    else if (section) {
      const own = new Set(full.nodes.filter((n) => n.section === section).map((n) => n.id));
      const keep = new Set(own);
      full.edges.forEach((e) => {
        if (own.has(e.source)) keep.add(e.target);
        if (own.has(e.target)) keep.add(e.source);
      });
      base = filterGraph(full, (n) => keep.has(n.id));
    }
    const q = query.trim().toLowerCase();
    return filterGraph(
      base,
      (n) => n.id === focus || (!settings.hidden.includes(n.section) && (settings.attachments || n.kind !== "image") && (!q || n.label.toLowerCase().includes(q))),
      !settings.orphans && !focus,
    );
  }, [full, focus, depth, section, query, settings.hidden, settings.orphans, settings.attachments]);

  const choose = async (id: string) => {
    if (!id.startsWith("?")) return open(id);
    const label = graph.nodes.find((n) => n.id === id)?.label;
    const created = label ? await createNote(label) : null;
    if (created) open(created);
  };

  const toggleGroup = (s: Section) =>
    update({ hidden: settings.hidden.includes(s) ? settings.hidden.filter((x) => x !== s) : [...settings.hidden, s] });
  const set = <K extends keyof GraphSettings>(key: K) => (value: GraphSettings[K]) => update({ [key]: value } as Partial<GraphSettings>);

  return (
    <div className={`graph-panel${compact ? " compact" : ""}`}>
      {graph.nodes.length ? (
        <GraphView nodes={graph.nodes} edges={graph.edges} settings={settings} focus={focus} compact={compact} fitSignal={fitSignal} onOpen={(id) => void choose(id)} />
      ) : (
        <p className="graph-empty">{query ? "Nothing matches." : "Add some pages and link them with [[double brackets]] to see them here."}</p>
      )}

      <div className="graph-tools">
        {focus && (
          <div className="graph-depth" title="How many steps of links to show">
            {[1, 2, 3].map((d) => (
              <button key={d} className={depth === d ? "on" : ""} onClick={() => setDepth(d)}>
                {d}
              </button>
            ))}
          </div>
        )}
        <button className="icon-btn small" onClick={() => setFitSignal((n) => n + 1)} title="Frame everything (or double-click the background)" aria-label="Frame everything">
          <Maximize size={15} />
        </button>
        {!compact && (
          <button className={`icon-btn small${panel ? " on" : ""}`} onClick={() => setPanel(!panel)} title="Graph settings" aria-label="Graph settings" aria-pressed={panel}>
            <SlidersHorizontal size={15} />
          </button>
        )}
      </div>

      <span className="graph-stats">
        {graph.nodes.length} {graph.nodes.length === 1 ? "page" : "pages"} · {graph.edges.length} {graph.edges.length === 1 ? "link" : "links"}
      </span>

      {panel && !compact && (
        <aside className="graph-settings" aria-label="Graph settings">
          <details open>
            <summary>Filters</summary>
            <input className="gs-search" type="search" placeholder="Search pages…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Switch label="Existing pages only" checked={settings.existingOnly} onChange={set("existingOnly")} />
            <Switch label="Pictures" checked={settings.attachments} onChange={set("attachments")} />
            <Switch label="Pages with no links" checked={settings.orphans} onChange={set("orphans")} />
            <Switch label="Where characters appear" checked={settings.appearances} onChange={set("appearances")} />
          </details>
          <details open>
            <summary>Groups</summary>
            {GROUPS.map((g) => (
              <label key={g} className="gs-group">
                <input type="checkbox" checked={!settings.hidden.includes(g)} onChange={() => toggleGroup(g)} />
                <i style={{ background: SECTION_COLOR[g] }} />
                {SECTION_LABEL[g]}
              </label>
            ))}
          </details>
          <details open>
            <summary>Display</summary>
            <Switch label="Arrows" checked={settings.arrows} onChange={set("arrows")} />
            <Slider label="Text fade threshold" value={settings.textFade} min={0} max={1} step={0.05} onChange={set("textFade")} />
            <Slider label="Node size" value={settings.nodeSize} min={0.5} max={2} step={0.05} onChange={set("nodeSize")} />
            <Slider label="Link thickness" value={settings.linkWidth} min={0.5} max={3} step={0.1} onChange={set("linkWidth")} />
          </details>
          <details>
            <summary>Forces</summary>
            <Slider label="Center force" value={settings.center} min={0} max={1} step={0.05} onChange={set("center")} />
            <Slider label="Repel force" value={settings.repel} min={0} max={1} step={0.05} onChange={set("repel")} />
            <Slider label="Link force" value={settings.linkForce} min={0} max={1} step={0.05} onChange={set("linkForce")} />
            <Slider label="Link distance" value={settings.linkDistance} min={20} max={200} step={5} onChange={set("linkDistance")} />
          </details>
          <button className="gs-reset" onClick={reset}>
            <RotateCcw size={13} /> Restore defaults
          </button>
        </aside>
      )}
    </div>
  );
}
