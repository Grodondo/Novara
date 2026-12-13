import { CalendarDays, ChartGantt } from "lucide-react";
import { useMemo } from "react";
import { useStore } from "../lib/store";
import { totalsByPath } from "../lib/tree";
import { Crumbs } from "./Crumbs";
import { FolderTiles, Tile } from "./Tiles";
import { formatYear } from "../lib/world";
import { plural, t } from "../i18n";

/** The top of the book: its sections (Manuscript, Characters, Places, Notes, Research) as big tiles. */
export function BookRoot() {
  const tree = useStore((s) => s.tree);
  const meta = useStore((s) => s.meta);
  const words = useStore((s) => s.words);
  const world = useStore((s) => s.world);
  const { openCalendar, openTimeline } = useStore.getState();
  const total = useMemo(() => [...totalsByPath(tree, words).entries()].filter(([p]) => !p.includes("/")).reduce((n, [, w]) => n + w, 0), [tree, words]);

  return (
    <div className="page-scroll">
      <div className="folder-page wide">
        <Crumbs />
        <h1 className="folder-title">{meta?.title ?? t("Book")}</h1>
        <p className="muted">
          {meta?.author ? `${meta.author} · ` : ""}
          {t("{n} words in the manuscript", { n: total.toLocaleString() })}
        </p>
        <FolderTiles nodes={tree} />
        <h2 className="book-root-sub">{t("Your world")}</h2>
        <ul className="ms-tiles">
          <Tile
            title={t("Calendar")}
            meta={world.today ? formatYear(world.calendar, world.today.year) : t("Days and events")}
            thumb={
              <span className="ms-thumb is-section" style={{ color: "#3b82c4" }}>
                <CalendarDays size={54} strokeWidth={1.2} />
              </span>
            }
            onOpen={openCalendar}
            onMenu={(e) => e.preventDefault()}
          />
          <Tile
            title={t("Timeline")}
            meta={world.events.length ? plural(world.events.length, "{n} event", "{n} events") : t("The world’s history")}
            thumb={
              <span className="ms-thumb is-section" style={{ color: "#c0392b" }}>
                <ChartGantt size={54} strokeWidth={1.2} />
              </span>
            }
            onOpen={openTimeline}
            onMenu={(e) => e.preventDefault()}
          />
        </ul>
      </div>
    </div>
  );
}
