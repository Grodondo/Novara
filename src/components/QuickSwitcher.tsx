import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store";
import { searchEntries } from "../lib/search";
import { buildResolver } from "../lib/links";
import { t } from "../i18n";

/** Ctrl+O: type a few letters, jump to any page, character or image. Enter on a new name creates a note. */
export function QuickSwitcher() {
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const openDialog = useStore((s) => s.openDialog);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);
  const results = useMemo(() => searchEntries(resolver.entries.values(), query, 9), [resolver, query]);
  const typed = query.trim();
  const canCreate = typed.length > 0 && !resolver.resolve(typed);
  const count = results.length + (canCreate ? 1 : 0);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setIndex(0), [query]);

  const close = () => openDialog(null);
  const choose = async (i: number) => {
    close();
    if (i < results.length) open(results[i].path!);
    else if (canCreate) {
      const created = await createNote(typed);
      if (created) open(created);
    }
  };

  return (
    <div className="modal-backdrop top" onMouseDown={close}>
      <div className="switcher" role="dialog" aria-label={t("Go to")} onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={query}
          placeholder={t("Go to a page, character or image…")}
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
            else if (e.key === "ArrowDown" && count) {
              e.preventDefault();
              setIndex((index + 1) % count);
            } else if (e.key === "ArrowUp" && count) {
              e.preventDefault();
              setIndex((index + count - 1) % count);
            } else if (e.key === "Enter" && count) void choose(index);
          }}
        />
        <ul>
          {results.map((r, i) => (
            <li key={r.path}>
              <button className={i === index ? "on" : ""} onMouseEnter={() => setIndex(i)} onClick={() => void choose(i)}>
                <span>{r.label}</span>
                <small>{r.hint}</small>
              </button>
            </li>
          ))}
          {canCreate && (
            <li>
              <button className={index === results.length ? "on" : ""} onMouseEnter={() => setIndex(results.length)} onClick={() => void choose(results.length)}>
                <span>{t("Create “{name}”", { name: typed })}</span>
                <small>{t("New note")}</small>
              </button>
            </li>
          )}
          {count === 0 && <li className="switcher-empty">{t("Nothing yet. Start typing.")}</li>}
        </ul>
      </div>
    </div>
  );
}
