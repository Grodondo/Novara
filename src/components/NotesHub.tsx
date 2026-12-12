import { useEffect, useMemo, useState } from "react";
import { Plus, CalendarDays, FileText, Image as ImageIcon, ImagePlus, LayoutDashboard, LayoutGrid, List as ListIcon, Map as MapIcon, Users } from "lucide-react";
import { pickImage } from "../lib/api";
import { parseMap } from "../lib/boards";
import { excerptAround, SECTION_COLOR, SECTION_LABEL, type Section } from "../lib/links";
import { fuzzyScore } from "../lib/search";
import { useStore } from "../lib/store";
import { htmlToText } from "../lib/text";
import { cardOf, collect, findNode, joinPath, mapOf, parentOf } from "../lib/tree";
import { useLinkIndex } from "../lib/useLinks";
import { Crumbs } from "./Crumbs";
import { useBackgroundMenu, useItemMenu } from "./ItemMenu";
import { FolderTiles } from "./Tiles";
import { useImageUrl } from "./useImageUrl";
import { t, nWords } from "../i18n";

type Tab = "list" | "tags";

/** A map in the gallery: its picture with the number of pins on it. */
function MapCard({ path, title, pins, onOpen, onMenu }: { path: string; title: string; pins: number; onOpen: () => void; onMenu: (e: React.MouseEvent) => void }) {
  const raw = useStore((s) => s.boards[path]);
  const image = parseMap(raw).image;
  const url = useImageUrl(image ? joinPath(parentOf(path), image) : undefined);
  return (
    <button className="map-card" onClick={onOpen} onContextMenu={onMenu}>
      <span className="map-card-art">{url ? <img src={url} alt="" /> : null}</span>
      <strong>{title}</strong>
      <small>
        {pins} {pins === 1 ? "pin" : "pins"}
      </small>
    </button>
  );
}

const INTRO: Partial<Record<Section, string>> = {
  notes: t("Ideas, plans and loose threads. Link anything with [[double brackets]]: characters, places, other notes."),
  places: t("Every location in your story, with its maps and pictures. Link a place from a scene with [[double brackets]] and it will show up here."),
  research: t("References, sources and pictures you gather while writing. Link them from your notes and scenes."),
};

/** The home of the Notes, Places and Research sections: search, tags and a list of pages. */
export function NotesHub({ path }: { path: string }) {
  const section: Section = path === "Research" ? "research" : path === "Places" ? "places" : "notes";
  const docs = useStore((s) => s.docs);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const openDailyNote = useStore((s) => s.openDailyNote);
  const addImage = useStore((s) => s.addImage);
  const createCanvas = useStore((s) => s.createCanvas);
  const openDialog = useStore((s) => s.openDialog);
  const tree = useStore((s) => s.tree);
  const boards = useStore((s) => s.boards);
  const hubFilter = useStore((s) => s.hubFilter);
  const setHubFilter = useStore((s) => s.setHubFilter);
  const index = useLinkIndex();
  const menu = useItemMenu();
  const words = useStore((s) => s.words);

  const [tab, setTab] = useState<Tab>("list");
  const [layout, setLayoutState] = useState<"tiles" | "list">(() => (localStorage.getItem("hub-view") === "list" ? "list" : "tiles"));
  const setLayout = (v: "tiles" | "list") => {
    localStorage.setItem("hub-view", v);
    setLayoutState(v);
  };
  const [everything, setEverything] = useState(false);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);

  // Tag clicks and menu items elsewhere can ask this page to open in a certain way.
  useEffect(() => {
    if (!hubFilter) return;
    if (hubFilter.everything !== undefined) setEverything(hubFilter.everything);
    setTag(hubFilter.tag ?? null);
    setHubFilter(null);
  }, [hubFilter, setHubFilter]);

  const inScope = (p: string) => everything || index.entries.get(p)?.section === section;

  const items = useMemo(() => {
    const q = query.trim();
    const rows = [...index.entries.values()]
      .filter((e) => inScope(e.path) && (everything ? e.kind !== "folder" : ["document", "image", "canvas", "map"].includes(e.kind)))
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

  const tagList = useMemo(
    () => [...index.tags.entries()].map(([name, paths]) => ({ name, count: paths.filter(inScope).length })).filter((t) => t.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, everything, section],
  );

  const newNote = async () => {
    const created = await createNote(query.trim() || t("Untitled note"), path);
    if (created) open(created);
  };
  const addPicture = async () => {
    const source = await pickImage();
    if (source) await addImage(path, source);
  };
  const addMap = () => openDialog({ kind: "newmap", folder: path });
  const maps = useMemo(
    () =>
      collect(tree, "map")
        .filter((m) => section === "places" && m.path.startsWith("Places/"))
        .map((m) => {
          const data = parseMap(boards[m.path]);
          return { path: m.path, title: index.entries.get(m.path)?.title ?? m.title, pins: data.pins.length, image: data.image };
        }),
    [tree, boards, index, section],
  );

  const bg = useBackgroundMenu(() => {
    const note = { label: section === "places" ? t("New place") : t("New note"), onSelect: () => void newNote() };
    const picture = { label: t("Add image…"), onSelect: () => void addPicture() };
    const folder = { label: t("New folder"), onSelect: () => void useStore.getState().createItem(path, "folder") };
    if (section === "notes") return [{ label: t("New canvas"), onSelect: () => void createCanvas(path) }, note, { label: t("Today’s note"), onSelect: () => void openDailyNote() }, folder];
    if (section === "places") return [{ label: t("New map…"), onSelect: () => void addMap() }, note, folder, { ...picture, separatorBefore: true }];
    return [note, folder, { ...picture, separatorBefore: true }];
  });

  return (
    <div className="page-scroll" onContextMenu={bg.onContextMenu}>
      {bg.element}
      <div className="folder-page hub">
        <Crumbs />
        <h1 className="folder-title">{SECTION_LABEL[section]}</h1>
        <p className="muted">{INTRO[section]}</p>

        <div className="folder-actions">
          {section === "notes" && (
            <button className="primary" onClick={() => void createCanvas(path)}>
              <LayoutDashboard size={15} /> {t("New canvas")}</button>
          )}
          {section === "places" && (
            <button className="primary" onClick={() => void addMap()}>
              <MapIcon size={15} /> {t("New map…")}</button>
          )}
          <button className={section === "research" ? "primary" : ""} onClick={() => void newNote()}>
            <Plus size={15} /> {section === "places" ? t("New place") : t("New note")}
          </button>
          {section === "notes" && (
            <button onClick={() => void openDailyNote()}>
              <CalendarDays size={15} /> {t("Today’s note")}</button>
          )}
          {section !== "notes" && (
            <button onClick={() => void addPicture()}>
              <ImagePlus size={15} /> {t("Add image…")}</button>
          )}
        </div>
        {section === "places" && maps.length > 0 && tab === "list" && !query && !tag && (
          <section className="map-gallery" aria-label={t("Maps")}>
            {maps.map((m) => (
              <MapCard key={m.path} path={m.path} title={m.title} pins={m.pins} onOpen={() => open(m.path)} onMenu={(e) => menu.show(e, findNode(tree, m.path))} />
            ))}
          </section>
        )}

        <div className="hub-bar">
          <div className="seg" role="tablist">
            {(["list", "tags"] as Tab[]).map((name) => (
              <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? "on" : ""} onClick={() => setTab(name)}>
                {name === "list" ? t("Pages") : t("Tags")}
              </button>
            ))}
          </div>
          <input
            className="hub-search"
            type="search"
            placeholder={tab === "list" ? t("Search titles and text…") : t("Search…")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (tab !== "list") setTab("list");
            }}
          />
          <span className="ms-view" role="group" aria-label={t("View")}>
            <button className={layout === "tiles" ? "on" : ""} onClick={() => setLayout("tiles")} title={t("Large tiles")} aria-label={t("Large tiles")}>
              <LayoutGrid size={16} />
            </button>
            <button className={layout === "list" ? "on" : ""} onClick={() => setLayout("list")} title={t("List")} aria-label={t("List")}>
              <ListIcon size={16} />
            </button>
          </span>
          <label className="check">
            <input type="checkbox" checked={everything} onChange={(e) => setEverything(e.target.checked)} />
            {t("Whole book")}</label>
        </div>

        {tag && (
          <p className="hub-filter">
            {t("Showing pages tagged")} <strong>#{tag}</strong>{" "}
            <button className="link-btn" onClick={() => setTag(null)}>
              {t("Clear")}</button>
          </p>
        )}

        {tab === "list" && layout === "tiles" && (() => {
          // Folders first (only when browsing, not searching), then the pages; maps keep their own gallery above.
          const folders = !query && !tag && !everything ? (findNode(tree, path)?.children ?? []).filter((c) => c.kind === "folder" && !mapOf(c) && !cardOf(c)) : [];
          const pages = items.flatMap(({ e }) => {
            const node = findNode(tree, e.path);
            return node && node.kind !== "map" ? [node] : [];
          });
          const nodes = [...folders, ...pages];
          return nodes.length ? <FolderTiles nodes={nodes} /> : <p className="empty-hint">{query || tag ? t("No pages match.") : t("Nothing here yet. Create a note, or press Ctrl+O to jump anywhere.")}</p>;
        })()}

        {tab === "list" && layout === "list" &&
          (items.length === 0 ? (
            <p className="empty-hint">{query || tag ? t("No pages match.") : t("Nothing here yet. Create a note, or press Ctrl+O to jump anywhere.")}</p>
          ) : (
            <ul className="ms-list rich">
              <li className="ms-list-head">
                <span />
                <span>{t("Name")}</span>
                <span>{t("Preview")}</span>
                <span>{t("Tags")}</span>
                <span>{t("Words")}</span>
              </li>
              {items.map(({ e, text, inText }) => {
                const tags = index.docTags.get(e.path) ?? [];
                const node = findNode(tree, e.path);
                const icon = e.kind === "image" ? <ImageIcon size={18} strokeWidth={1.5} /> : e.kind === "canvas" ? <LayoutDashboard size={18} strokeWidth={1.5} /> : e.kind === "map" ? <MapIcon size={18} strokeWidth={1.5} /> : e.kind === "character" ? <Users size={18} strokeWidth={1.5} /> : <FileText size={18} strokeWidth={1.5} />;
                return (
                  <li key={e.path}>
                    <button onClick={() => open(e.path)} onContextMenu={(ev) => menu.show(ev, node)}>
                      <span className="ms-list-icon" style={{ color: SECTION_COLOR[e.section] }}>
                        {icon}
                      </span>
                      <span className="ms-list-name">{e.title}</span>
                      <span className="ms-list-excerpt">{e.kind === "document" && text ? excerptAround(text, inText ? query.trim() : "", 90) : everything ? SECTION_LABEL[e.section] : ""}</span>
                      <span className="ms-list-tags">
                        {tags.slice(0, 3).map((t) => (
                          <span key={t} className="tag-chip static">
                            #{t}
                          </span>
                        ))}
                      </span>
                      <span className="ms-list-words">{e.kind === "document" ? nWords(words[e.path] ?? 0) : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {menu.element}

        {tab === "tags" &&
          (tagList.length === 0 ? (
            <p className="empty-hint">{t("Write #tags inside a note and they will collect here.")}</p>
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
      </div>
    </div>
  );
}
