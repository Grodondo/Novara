import { Download, X } from "lucide-react";
import { useEffect } from "react";
import { t } from "../i18n";
import { autoCheckOn, checkForUpdates, installUpdate, useUpdates } from "../lib/updates";

/** How long after start-up to look for a new version, so the check never slows down opening the app. */
const CHECK_DELAY_MS = 8000;

/** A small card offering a new version, found at start-up or through Help → Check for updates. */
export function UpdateNotice() {
  const available = useUpdates((s) => s.available);
  const installing = useUpdates((s) => s.installing);
  const progress = useUpdates((s) => s.progress);
  const dismiss = useUpdates((s) => s.dismiss);

  useEffect(() => {
    if (!autoCheckOn()) return;
    const timer = setTimeout(() => void checkForUpdates(), CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!available) return null;
  return (
    <div className="update-notice" role="status">
      <div className="update-text">
        <strong>{t("Novara {version} is available", { version: available.version })}</strong>
        <span>{installing ? (progress === null ? t("Downloading…") : t("Downloading… {percent}%", { percent: Math.round(progress * 100) })) : t("Your work is saved before it installs. Novara restarts by itself.")}</span>
      </div>
      <button className="primary" disabled={installing} onClick={() => void installUpdate()}>
        <Download size={15} /> {t("Install and restart")}
      </button>
      {!installing && (
        <button className="icon-btn small" onClick={dismiss} title={t("Later")} aria-label={t("Later")}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}
