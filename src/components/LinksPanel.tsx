import { ListTree, Link2, ArrowUpRight, Tag, Waypoints, ChevronRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { getActiveEditor } from "../editor/editorRef";
import { excerptAround, extractHeadings, linkFirstMention, SECTION_LABEL, unlinkedMentions } from "../lib/links";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { useAppearances, useLinkIndex } from "../lib/useLinks";
import { GraphPanel } from "./GraphPanel";
import { SECTION_COLOR } from "./GraphView";

type Tab = "backlinks" | "outgoing" | "tags" | "outline" | "graph";

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "backlinks", label: "Backlinks", icon: <Link2 size={16} /> },
  { id: "outgoing", label: "Outgoing links", icon: <ArrowUpRight size={16} /> },
  { id: "tags", label: "Tags", icon: <Tag size={16} /> },
  { id: "outline", label: "Outline", icon: <ListTree size={16} /> },
  { id: "graph", label: "Local graph", icon: <Waypoints size={16} /> },
];

const TAB_KEY = "links-tab";

function Fold({ title, count, open = true, children }: { title: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details className="fold" open={open}>
      <summary>
        <ChevronRight size={14} className="fold-chevron" />
        <span>{title}</span>
        {count !== undefined && <span className="lp-count">{count}</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** The right-hand panel beside a page, laid out like Obsidian's: one tab each for backlinks, outgoing links, tags, outline and the local graph. */
export function LinksPanel({ path }: { path: string }) {
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const setDocText = useStore((s) => s.setDocText);
  const setHubFilter = useStore((s) => s.setHubFilter);
  const index = useLinkIndex();
  const appearances = useAppearances(true);
  const [tab, setTabState] = useState<Tab>(() => (localStorage.getItem(TAB_KEY) as Tab) || "backlinks");
  const setTab = (t: Tab) => {
    localStorage.setItem(TAB_KEY, t);
    setTabState(t);
  };

  const entry = index.entries.get(path);
  const html = docs[path] ?? "";
  const backlinks = index.backlinks.get(path) ?? [];
  const outgoing = index.outgoing.get(path) ?? [];
  const broken = (index.written.get(path) ?? []).filter((t) => !index.resolve(t));
  const tags = index.docTags.get(path) ?? [];
  const headings = useMemo(() => extractHeadings(html), [html]);
  const unlinked = useMemo(() => (entry ? unlinkedMentions(index, docs, path, entry.title) : []), [index, docs, path, entry]);
  const appears = (appearances?.get(path) ?? []).filter((id) => index.entries.has(id));
  const allTags = useMemo(() => [...index.tags.entries()].map(([name, paths]) => ({ name, count: paths.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), [index]);

  const jumpToHeading = (n: number) => {
    const editor = getActiveEditor();
    if (!editor) return;
    let seen = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "heading" || !node.textContent.trim()) return;
      if (seen++ === n) {
        editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
        return false;
      }
    });
  };

  const showTag = (t: string) => {
    setHubFilter({ tag: t, tab: "list", everything: true });
    open("Notes");
  };

  const section = (p: string) => index.entries.get(p)?.section ?? "other";
  const row = (p: string, snippet?: string, action?: ReactNode) => (
    <li key={p} className="lp-item">
      <button className="lp-row" onClick={() => open(p)}>
        <span className="lp-dot" style={{ background: SECTION_COLOR[section(p)] }} />
        <span className="lp-name">{index.entries.get(p)?.title ?? p}</span>
        <small>{SECTION_LABEL[section(p)]}</small>
      </button>
      {snippet !== undefined && (
        <p className="lp-excerpt">
          {excerptAround(htmlToText(docs[p] ?? ""), snippet)}
          {action}
        </p>
      )}
    </li>
  );

  const linkIt = (source: string) => {
    if (!entry) return;
    const next = linkFirstMention(docs[source] ?? "", entry.title, entry.title);
    if (next) setDocText(source, next);
  };

  return (
    <aside className="links-panel" aria-label="Links and connections">
      <div className="lp-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} title={t.label} aria-label={t.label} onClick={() => setTab(t.id)}>
            {t.icon}
          </button>
        ))}
      </div>
      <div className="lp-heading">{TABS.find((t) => t.id === tab)?.label}</div>

      <div className="lp-scroll">
        {tab === "backlinks" && (
          <>
            <Fold title="Linked mentions" count={backlinks.length}>
              {backlinks.length ? <ul>{backlinks.map((p) => row(p, entry?.title))}</ul> : <p className="lp-empty">No backlinks found. Type [[ in another page to link here.</p>}
            </Fold>
            <Fold title="Unlinked mentions" count={unlinked.length} open={false}>
              {unlinked.length ? (
                <ul>
                  {unlinked.map((p) =>
                    row(
                      p,
                      entry?.title,
                      <button className="lp-link-it" onClick={() => linkIt(p)}>
                        Link
                      </button>,
                    ),
                  )}
                </ul>
              ) : (
                <p className="lp-empty">No unlinked mentions found.</p>
              )}
            </Fold>
          </>
        )}

        {tab === "outgoing" && (
          <>
            <Fold title="Links" count={outgoing.length}>
              {outgoing.length ? <ul>{outgoing.map((p) => row(p))}</ul> : <p className="lp-empty">No outgoing links.</p>}
            </Fold>
            {broken.length > 0 && (
              <Fold title="Not created yet" count={broken.length}>
                <ul>
                  {broken.map((t) => (
                    <li key={t} className="lp-item">
                      <button
                        className="lp-row missing"
                        title="Create this page"
                        onClick={async () => {
                          const created = await createNote(t);
                          if (created) open(created);
                        }}
                      >
                        <span className="lp-dot hollow" />
                        <span className="lp-name">{t}</span>
                        <small>Create</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </Fold>
            )}
            {appears.length > 0 && (
              <Fold title="Characters named here" count={appears.length}>
                <ul>{appears.map((p) => row(p))}</ul>
              </Fold>
            )}
          </>
        )}

        {tab === "tags" && (
          <>
            <Fold title="In this page" count={tags.length}>
              {tags.length ? (
                <div className="tag-chips">
                  {tags.map((t) => (
                    <button key={t} className="tag-chip" onClick={() => showTag(t)}>
                      #{t}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="lp-empty">No tags. Write #tag anywhere in the text.</p>
              )}
            </Fold>
            <Fold title="All tags" count={allTags.length}>
              {allTags.length ? (
                <div className="tag-chips">
                  {allTags.map((t) => (
                    <button key={t.name} className="tag-chip" onClick={() => showTag(t.name)}>
                      #{t.name} <span className="lp-count">{t.count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="lp-empty">No tags in the book yet.</p>
              )}
            </Fold>
          </>
        )}

        {tab === "outline" &&
          (headings.length ? (
            <ul className="lp-outline">
              {headings.map((h, i) => (
                <li key={i} style={{ paddingLeft: (h.level - 1) * 14 }}>
                  <button onClick={() => jumpToHeading(i)}>{h.text}</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lp-empty">No headings. Start a line with # to make one.</p>
          ))}
      </div>

      {tab === "graph" && (
        <div className="lp-graph">
          <GraphPanel focus={path} compact />
        </div>
      )}
    </aside>
  );
}
