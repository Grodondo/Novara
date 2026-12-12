import { Languages } from "lucide-react";
import { currentLanguage, setLanguage, t, UI_LANGUAGES, type UiLanguage } from "../i18n";
import { useStore } from "../lib/store";

/** Switches the app's language: saves what is being written, then restarts the interface with the same book and page open. */
export async function changeLanguage(code: UiLanguage) {
  if (code === currentLanguage()) return;
  const { flush, root, view } = useStore.getState();
  await flush().catch(() => undefined);
  setLanguage(code, root ? { book: root, path: "path" in view ? view.path : undefined } : null);
}

/** A small language menu for the screens that have no menu bar (the welcome screen and the library). */
export function LanguagePicker() {
  return (
    <label className="language-picker" title={t("Language of the app")}>
      <Languages size={15} aria-hidden />
      <select value={currentLanguage()} onChange={(e) => void changeLanguage(e.target.value as UiLanguage)} aria-label={t("Language of the app")}>
        {UI_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
