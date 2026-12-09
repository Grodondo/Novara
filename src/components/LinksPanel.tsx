import { X } from "lucide-react";
import { useMemo } from "react";
import { getActiveEditor } from "../editor/editorRef";
import { excerptAround, extractHeadings, localGraph, SECTION_LABEL, unlinkedMentions } from "../lib/links";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { useAppearances, useGraph, useLinkIndex } from "../lib/useLinks";
import { GraphView, SECTION_COLOR } from "./GraphView";

function Group({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="lp-group">
      <h3>
        {title}
        {count !== undefined && <span className="lp-count">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

/** The side panel beside a document: what links here, what it links to, tags, outline and a small graph. */
export function LinksPanel({ path }: { path: string }) {
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const setHubFilter = useStore((s) => s.setHubFilter);
  const toggle = useStore((s) => s.toggleLinksPanel);
  const index = useLinkIndex();
  const appearances = useAppearances(true);
  const graph = useGraph(index, appearances);

  const entry = index.entries.get(path);
  const html = docs[path] ?? "";
  const backlinks = index.backlinks.get(path) ?? [];
  const outgoing = index.outgoing.get(path) ?? [];
  const broken = (index.written.get(path) ?? []).filter((t) => !index.resolve(t));
  const tags = index.docTags.get(path) ?? [];
  const headings = useMemo(() => extractHeadings(html), [html]);
  const unlinked = useMemo(() => (entry ? unlinkedMentions(index, docs, path, entry.title) : []), [index, docs, path, entry]);
  const local = useMemo(() => localGraph(graph, path, 1), [graph, path]);
  const appears = (appearances?.get(path) ?? []).filter((id) => index.entries.has(id));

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

  const titleOf = (p: string) => index.entries.get(p)?.title ?? p;
  const row = (p: string, excerptOf?: string) => (
    <li key={p}>
      <button className="lp-row" onClick={() => open(p)}>
        <span className="lp-dot" style={{ background: SECTION_COLOR[index.entries.get(p)?.section ?? "other"] }} />
        <span className="lp-name">{titleOf(p)}</span>
        <small>{SECTION_LABEL[index.entries.get(p)?.section ?? "other"]}</small>
        {excerptOf !== undefined && <span className="lp-excerpt">{excerptAround(htmlToText(docs[p] ?? ""), excerptOf)}</span>}
      </button>
    </li>
  );

  return (
    <aside className="links-panel" aria-label="Links and connections">
      <header>
        <strong>Connections</strong>
        <button className="icon-btn small" onClick={toggle} title="Hide connections" aria-label="Hide connections">
          <X size={15} />
        </button>
      </header>
      <div className="lp-scroll">
        <Group title="Linked here" count={backlinks.length}>
          {backlinks.length ? <ul>{backlinks.map((p) => row(p, entry?.title))}</ul> : <p className="lp-empty">Nothing links here yet. Type [[ in another note to link to this one.</p>}
        </Group>

        {unlinked.length > 0 && (
          <Group title="Mentioned without a link" count={unlinked.length}>
            <ul>{unlinked.map((p) => row(p, entry?.title))}</ul>
          </Group>
        )}

        <Group title="Links from this page" count={outgoing.length + broken.length}>
          {outgoing.length + broken.length === 0 ? (
            <p className="lp-empty">No links yet.</p>
          ) : (
            <ul>
              {outgoing.map((p) => row(p))}
              {broken.map((t) => (
                <li key={`missing-${t}`}>
                  <button
                    className="lp-row missing"
                    onClick={async () => {
                      const created = await createNote(t);
                      if (created) open(created);
                    }}
                    title="Create this note"
                  >
                    <span className="lp-dot hollow" />
                    <span className="lp-name">{t}</span>
                    <small>Create</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Group>

        {appears.length > 0 && (
          <Group title="Characters named here" count={appears.length}>
            <ul>{appears.map((p) => row(p))}</ul>
          </Group>
        )}

        {tags.length > 0 && (
          <Group title="Tags">
            <div className="tag-chips">
              {tags.map((t) => (
                <button
                  key={t}
                  className="tag-chip"
                  onClick={() => {
                    setHubFilter({ tag: t, tab: "list", everything: true });
                    open("Notes");
                  }}
                >
                  #{t}
                </button>
              ))}
            </div>
          </Group>
        )}

        {headings.length > 0 && (
          <Group title="Outline">
            <ul className="lp-outline">
              {headings.map((h, i) => (
                <li key={i} style={{ paddingLeft: (h.level - 1) * 12 }}>
                  <button onClick={() => jumpToHeading(i)}>{h.text}</button>
                </li>
              ))}
            </ul>
          </Group>
        )}

        <Group title="Around this page">
          {local.nodes.length > 1 ? (
            <div className="lp-graph">
              <GraphView nodes={local.nodes} edges={local.edges} focus={path} compact onOpen={open} />
            </div>
          ) : (
            <p className="lp-empty">Links will draw a small map here.</p>
          )}
        </Group>
      </div>
    </aside>
  );
}
