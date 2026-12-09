import { useEffect, useMemo, useState } from "react";
import { Network, Plus, CalendarDays, ImagePlus } from "lucide-react";
import { pickImage } from "../lib/api";
import { excerptAround, SECTION_LABEL, type Section } from "../lib/links";
import { fuzzyScore } from "../lib/search";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { useAppearances, useGraph, useLinkIndex } from "../lib/useLinks";
import { Crumbs } from "./Crumbs";
import { GraphView, SECTION_COLOR } from "./GraphView";

type Tab = "list" | "graph" | "tags";

const INTRO: Partial<Record<Section, string>> = {
  notes: "Ideas, plans and loose threads. Link anything with [[double brackets]]: characters, places, other notes.",
  places: "Every location in your story, with its maps and pictures. Link a place from a scene with [[double brackets]] and it will show up here.",
  research: "References, sources and pictures you gather while writing. Link them from your notes and scenes.",
};

/** The home of the Notes and Research sections: search, tags, a list of pages and the graph of how they connect. */
export function NotesHub({ path }: { path: string }) {
  const section: Section = path === "Research" ? "research" : path === "Places" ? "places" : "notes";
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const openDailyNote = useStore((s) => s.openDailyNote);
  const addImage = useStore((s) => s.addImage);
  const hubFilter = useStore((s) => s.hubFilter);
  const setHubFilter = useStore((s) => s.setHubFilter);
  const index = useLinkIndex();

  const [tab, setTab] = useState<Tab>("list");
  const [everything, setEverything] = useState(false);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [showAppearances, setShowAppearances] = useState(true);

  // Tag clicks and menu items elsewhere can ask this page to open in a certain way.
  useEffect(() => {
    if (!hubFilter) return;
    if (hubFilter.tab) setTab(hubFilter.tab);
    if (hubFilter.everything !== undefined) setEverything(hubFilter.everything);
    setTag(hubFilter.tag ?? null);
    setHubFilter(null);
  }, [hubFilter, setHubFilter]);

  const inScope = (p: string) => everything || index.entries.get(p)?.section === section;

  const items = useMemo(() => {
    const q = query.trim();
    const rows = [...index.entries.values()]
      .filter((e) => inScope(e.path) && (everything ? e.kind !== "folder" : e.kind === "document" || e.kind === "image"))
      .filter((e) => !tag || (index.docTags.get(e.path) ?? []).includes(tag))
      .map((e) => {
        const text = e.kind === "document" ? htmlToText(docs[e.path] ?? "") : "";
        const inText = q && text.toLowerCase().includes(q.toLowerCase());
        const score = q ? Math.max(fuzzyScore(q, e.title) * 2, inText ? 30 : 0) : 1;
        return { e, text, score, inText: Boolean(inText) };
      })
      .filter((r) => r.score > 0);
    return rows.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, docs, query, tag, everything, section]);

  const appearances = useAppearances(tab === "graph" && showAppearances);
  const fullGraph = useGraph(index, appearances);
  const graph = useMemo(() => {
    if (everything) return fullGraph;
    const own = new Set(fullGraph.nodes.filter((n) => n.section === section).map((n) => n.id));
    const keep = new Set(own);
    fullGraph.edges.forEach((e) => {
      if (own.has(e.source)) keep.add(e.target);
      if (own.has(e.target)) keep.add(e.source);
    });
    return { nodes: fullGraph.nodes.filter((n) => keep.has(n.id)), edges: fullGraph.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) };
  }, [fullGraph, everything, section]);

  const tagList = useMemo(
    () => [...index.tags.entries()].map(([name, paths]) => ({ name, count: paths.filter(inScope).length })).filter((t) => t.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, everything, section],
  );

  const newNote = async () => {
    const created = await createNote(query.trim() || "Untitled note", path);
    if (created) open(created);
  };
  const addPicture = async () => {
    const source = await pickImage();
    if (source) await addImage(path, source);
  };

  return (
    <div className="page-scroll">
      <div className={`folder-page hub${tab === "graph" ? " hub-graph" : ""}`}>
        <Crumbs />
        <p className="eyebrow">Section</p>
        <h1 className="folder-title">{SECTION_LABEL[section]}</h1>
        <p className="muted">{INTRO[section]}</p>

        <div className="folder-actions">
          <button className="primary" onClick={() => void newNote()}>
            <Plus size={15} /> {section === "places" ? "New place" : "New note"}
          </button>
          {section === "notes" && (
            <button onClick={() => void openDailyNote()}>
              <CalendarDays size={15} /> Today’s note
            </button>
          )}
          {section !== "notes" && (
            <button onClick={() => void addPicture()}>
              <ImagePlus size={15} /> {section === "places" ? "Add map or image…" : "Add image…"}
            </button>
          )}
        </div>

        <div className="hub-bar">
          <div className="seg" role="tablist">
            {(["list", "graph", "tags"] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                {t === "graph" && <Network size={14} />}
                {t === "list" ? "Pages" : t === "graph" ? "Graph" : "Tags"}
              </button>
            ))}
          </div>
          <input
            className="hub-search"
            type="search"
            placeholder={tab === "list" ? "Search titles and text…" : "Search…"}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (tab !== "list") setTab("list");
            }}
          />
          <label className="check">
            <input type="checkbox" checked={everything} onChange={(e) => setEverything(e.target.checked)} />
            Whole book
          </label>
        </div>

        {tag && (
          <p className="hub-filter">
            Showing pages tagged <strong>#{tag}</strong>{" "}
            <button className="link-btn" onClick={() => setTag(null)}>
              Clear
            </button>
          </p>
        )}

        {tab === "list" &&
          (items.length === 0 ? (
            <p className="empty-hint">{query || tag ? "No pages match." : "Nothing here yet. Create a note, or press Ctrl+O to jump anywhere."}</p>
          ) : (
            <ul className="folder-list">
              {items.map(({ e, text, inText }) => {
                const tags = index.docTags.get(e.path) ?? [];
                const back = index.backlinks.get(e.path)?.length ?? 0;
                return (
                  <li key={e.path}>
                    <button className="folder-item note-item" onClick={() => open(e.path)}>
                      <span className="lp-dot" style={{ background: SECTION_COLOR[e.section] }} />
                      <span className="note-main">
                        <span className="folder-item-title">{e.title}</span>
                        {e.kind === "document" && text && <span className="note-excerpt">{excerptAround(text, inText ? query.trim() : "", 90)}</span>}
                      </span>
                      <span className="note-tags">
                        {tags.slice(0, 3).map((t) => (
                          <span key={t} className="tag-chip static">
                            #{t}
                          </span>
                        ))}
                      </span>
                      <span className="folder-item-kind">{everything ? SECTION_LABEL[e.section] : ""}</span>
                      <span className="folder-item-count">{back > 0 ? `${back} link${back === 1 ? "" : "s"}` : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {tab === "tags" &&
          (tagList.length === 0 ? (
            <p className="empty-hint">Write #tags inside a note and they will collect here.</p>
          ) : (
            <div className="tag-chips big">
              {tagList.map((t) => (
                <button
                  key={t.name}
                  className="tag-chip"
                  onClick={() => {
                    setTag(t.name);
                    setTab("list");
                  }}
                >
                  #{t.name} <span className="lp-count">{t.count}</span>
                </button>
              ))}
            </div>
          ))}

        {tab === "graph" && (
          <>
            <div className="graph-legend">
              {(["manuscript", "characters", "places", "notes", "research"] as Section[]).map((s) => (
                <span key={s}>
                  <i style={{ background: SECTION_COLOR[s] }} />
                  {SECTION_LABEL[s]}
                </span>
              ))}
              <label className="check">
                <input type="checkbox" checked={showAppearances} onChange={(e) => setShowAppearances(e.target.checked)} />
                Show where characters appear
              </label>
            </div>
            <div className="graph-box">
              {graph.nodes.length ? <GraphView nodes={graph.nodes} edges={graph.edges} onOpen={open} /> : <p className="empty-hint">Add some pages to see how they connect.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
