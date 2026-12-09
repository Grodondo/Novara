import { useMemo } from "react";
import { useStore } from "../lib/store";
import { languageOf } from "../lib/languages";
import { totalsByPath } from "../lib/tree";
import type { ThemeMode } from "../lib/types";

const NEXT_THEME: Record<ThemeMode, ThemeMode> = { auto: "light", light: "dark", dark: "auto" };
const THEME_LABEL: Record<ThemeMode, string> = { auto: "Auto", light: "Light", dark: "Dark" };

export function StatusBar() {
  const tree = useStore((s) => s.tree);
  const words = useStore((s) => s.words);
  const view = useStore((s) => s.view);
  const saveState = useStore((s) => s.saveState);
  const notice = useStore((s) => s.notice);
  const theme = useStore((s) => s.theme);
  const clickOpens = useStore((s) => s.clickOpensCharacter);
  const meta = useStore((s) => s.meta);
  const { setClickOpens, setTheme, dismissNotice, openDialog } = useStore.getState();

  const manuscriptWords = useMemo(() => totalsByPath(tree, words).get("Manuscript") ?? 0, [tree, words]);
  const current = view.kind === "document" ? (words[view.path] ?? 0) : null;

  return (
    <footer className="statusbar">
      <span>
        {current !== null && `${current.toLocaleString()} words here · `}
        {manuscriptWords.toLocaleString()} in manuscript
      </span>
      {notice && (
        <button className="notice" onClick={dismissNotice} title="Dismiss">
          {notice}
        </button>
      )}
      <span className="statusbar-right">
        <button className="plain" onClick={() => openDialog({ kind: "settings", tab: "writing" })} title="Spelling, autocorrect and language">
          {languageOf(meta?.language).label}
        </button>
        <label className="check" title="When off, hold Ctrl/Cmd and click a name to open the character">
          <input type="checkbox" checked={clickOpens} onChange={(e) => setClickOpens(e.target.checked)} />
          Click names to open
        </label>
        <button className="plain" onClick={() => setTheme(NEXT_THEME[theme])} title="Switch theme">
          Theme: {THEME_LABEL[theme]}
        </button>
        <span className={`save-state ${saveState}`}>
          {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : "Save failed"}
        </span>
      </span>
    </footer>
  );
}
