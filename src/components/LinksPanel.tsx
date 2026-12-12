import { ListTree, Link2, ArrowUpRight, Tag, ChevronRight, Users, MessageSquare } from "lucide-react";
import { editComment, jumpToComment, listComments } from "../editor/comments";
import { useMemo, useState, type ReactNode } from "react";
import { getActiveEditor } from "../editor/editorRef";
import { excerptAround, extractHeadings, linkFirstMention, SECTION_COLOR, SECTION_LABEL, unlinkedMentions } from "../lib/links";
import { useStore } from "../lib/store";
import { Avatar } from "./Avatar";
import { htmlToText } from "../lib/text";
import { useAppearances, useLinkIndex } from "../lib/useLinks";
import { t } from "../i18n";

type Tab = "backlinks" | "outgoing" | "tags" | "outline" | "cast" | "comments";

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "backlinks", label: t("Backlinks"), icon: <Link2 size={16} /> },
  { id: "outgoing", label: t("Outgoing links"), icon: <ArrowUpRight size={16} /> },
  { id: "tags", label: t("Tags"), icon: <Tag size={16} /> },
  { id: "outline", label: t("Outline"), icon: <ListTree size={16} /> },
  { id: "cast", label: t("Characters in scenes"), icon: <Users size={16} /> },
  { id: "comments", label: t("Comments"), icon: <MessageSquare size={16} /> },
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

/** The right-hand panel beside a page, laid out like Obsidian's: one tab each for backlinks, outgoing links, tags and the outline. */
export function LinksPanel({ path }: { path: string }) {
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);
  const characters = useStore((s) => s.characters);
  const createNote = useStore((s) => s.createNote);
  const setDocText = useStore((s) => s.setDocText);
  const setHubFilter = useStore((s) => s.setHubFilter);
  const index = useLinkIndex();
  const appearances = useAppearances(true);
  const [tab, setTabState] = useState<Tab>(() => {
    const saved = localStorage.getItem(TAB_KEY) as Tab | null;
    return saved && TABS.some((t) => t.id === saved) ? saved : "backlinks";
  });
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const comments = useMemo(() => (getActiveEditor() ? listComments(getActiveEditor()!) : []), [html]);
  const unlinked = useMemo(() => (entry ? unlinkedMentions(index, docs, path, entry.title) : []), [index, docs, path, entry]);
  const appears = (appearances?.get(path) ?? []).filter((id) => index.entries.has(id));
  const allTags = useMemo(() => [...index.tags.entries()].map(([name, paths]) => ({ name, count: paths.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), [index]);

  // Who is in which scene: the characters named in each Manuscript page, from the same name matching the editor uses.
  const cast = useMemo(() => {
    const scenes = [...(appearances?.keys() ?? [])].filter((p) => p.startsWith("Manuscript/")).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return characters
      .map((c) => ({ character: c, scenes: scenes.filter((p) => appearances?.get(p)?.includes(c.id)) }))
      .sort((a, b) => b.scenes.length - a.scenes.length || a.character.name.localeCompare(b.character.name));
  }, [appearances, characters]);
  const here = cast.filter((c) => c.scenes.includes(path));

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
    setHubFilter({ tag: t, everything: true });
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
    <aside className="links-panel" aria-label={t("Links and connections")}>
      <div className="lp-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} title={t.label} aria-label={t.label} onClick={() => setTab(t.id)}>
            {t.icon}
          </button>
        ))}
      </div>
      <div className="lp-heading">{TABS.find((t) => t.id === tab)?.label}</div>

      <div className="lp-scroll">
        {tab === "comments" && (
          <Fold title={t("In this page")} count={comments.length}>
            {comments.length ? (
              <ul>
                {comments.map((c) => (
                  <li key={c.id} className="lp-item">
                    <button className="lp-row" onClick={() => jumpToComment(c.id)} title={t("Go to these words")}>
                      <span className="lp-dot" style={{ background: "#e0a800" }} />
                      <span className="lp-name">“{c.quote.length > 40 ? `${c.quote.slice(0, 40)}…` : c.quote}”</span>
                    </button>
                    <p className="lp-excerpt">
                      {c.text}{" "}
                      <button className="lp-link-it" onClick={() => getActiveEditor() && editComment(getActiveEditor()!, c.id)}>
                        {t("Edit")}</button>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="lp-empty">{t("No comments here. Select some words and use Insert → Comment.")}</p>
            )}
          </Fold>
        )}

        {tab === "backlinks" && (
          <>
            <Fold title={t("Linked mentions")} count={backlinks.length}>
              {backlinks.length ? <ul>{backlinks.map((p) => row(p, entry?.title))}</ul> : <p className="lp-empty">{t("No backlinks found. Type [[ in another page to link here.")}</p>}
            </Fold>
            <Fold title={t("Unlinked mentions")} count={unlinked.length} open={false}>
              {unlinked.length ? (
                <ul>
                  {unlinked.map((p) =>
                    row(
                      p,
                      entry?.title,
                      <button className="lp-link-it" onClick={() => linkIt(p)}>
                        {t("Link")}</button>,
                    ),
                  )}
                </ul>
              ) : (
                <p className="lp-empty">{t("No unlinked mentions found.")}</p>
              )}
            </Fold>
          </>
        )}

        {tab === "outgoing" && (
          <>
            <Fold title={t("Links")} count={outgoing.length}>
              {outgoing.length ? <ul>{outgoing.map((p) => row(p))}</ul> : <p className="lp-empty">{t("No outgoing links.")}</p>}
            </Fold>
            {broken.length > 0 && (
              <Fold title={t("Not created yet")} count={broken.length}>
                <ul>
                  {broken.map((missing) => (
                    <li key={missing} className="lp-item">
                      <button
                        className="lp-row missing"
                        title={t("Create this page")}
                        onClick={async () => {
                          const created = await createNote(missing);
                          if (created) open(created);
                        }}
                      >
                        <span className="lp-dot hollow" />
                        <span className="lp-name">{missing}</span>
                        <small>{t("Create")}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </Fold>
            )}
            {appears.length > 0 && (
              <Fold title={t("Characters named here")} count={appears.length}>
                <ul>{appears.map((p) => row(p))}</ul>
              </Fold>
            )}
          </>
        )}

        {tab === "tags" && (
          <>
            <Fold title={t("In this page")} count={tags.length}>
              {tags.length ? (
                <div className="tag-chips">
                  {tags.map((t) => (
                    <button key={t} className="tag-chip" onClick={() => showTag(t)}>
                      #{t}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="lp-empty">{t("No tags. Write #tag anywhere in the text.")}</p>
              )}
            </Fold>
            <Fold title={t("All tags")} count={allTags.length}>
              {allTags.length ? (
                <div className="tag-chips">
                  {allTags.map((t) => (
                    <button key={t.name} className="tag-chip" onClick={() => showTag(t.name)}>
                      #{t.name} <span className="lp-count">{t.count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="lp-empty">{t("No tags in the book yet.")}</p>
              )}
            </Fold>
          </>
        )}

        {tab === "cast" && (
          <>
            <Fold title={t("In this page")} count={here.length}>
              {here.length ? (
                <ul>
                  {here.map(({ character: c }) => (
                    <li key={c.id} className="lp-item">
                      <button className="lp-row" onClick={() => open(c.id)}>
                        <Avatar character={c} size={16} />
                        <span className="lp-name">{c.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="lp-empty">{t("No character is named on this page.")}</p>
              )}
            </Fold>
            <Fold title={t("Across the manuscript")} count={cast.length}>
              {cast.map(({ character: c, scenes }) => (
                <details key={c.id} className="cast-row">
                  <summary>
                    <Avatar character={c} size={16} />
                    <span className="lp-name">{c.name}</span>
                    <span className="lp-count">{scenes.length}</span>
                  </summary>
                  <ul>
                    {scenes.map((p) => (
                      <li key={p}>
                        <button className={p === path ? "on" : ""} onClick={() => open(p)}>
                          {index.entries.get(p)?.title ?? p}
                        </button>
                      </li>
                    ))}
                    {!scenes.length && <li className="lp-empty">{t("Not named in any scene yet.")}</li>}
                  </ul>
                </details>
              ))}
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
            <p className="lp-empty">{t("No headings. Start a line with # to make one.")}</p>
          ))}
      </div>
    </aside>
  );
}
