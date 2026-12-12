import { ImagePlus, Pencil } from "lucide-react";
import { useState } from "react";
import { pickImage } from "../lib/api";
import { MAP_SIZES, MAP_THEMES, type MapSizeId, type MapThemeId } from "../lib/mapDraw";
import { LAND_PRESETS, type LandPreset } from "../lib/mapGenerate";
import { useStore } from "../lib/store";
import { Modal } from "./Modal";
import { t } from "../i18n";

/** Starting a map: draw one here, or bring in a picture of one. */
export function NewMapDialog({ folder }: { folder: string }) {
  const { openDialog, createMap, createDrawnMap } = useStore.getState();
  const [mode, setMode] = useState<"draw" | "image">("draw");
  const [title, setTitle] = useState("");
  const [size, setSize] = useState<MapSizeId>("medium");
  const [theme, setTheme] = useState<MapThemeId>("parchment");
  const [land, setLand] = useState<LandPreset | "blank">("continent");
  const close = () => openDialog(null);

  return (
    <Modal title={t("New map")} onClose={close}>
      <div className="newmap-choice" role="tablist">
        <button role="tab" aria-selected={mode === "draw"} className={mode === "draw" ? "on" : ""} onClick={() => setMode("draw")}>
          <Pencil size={20} />
          <strong>{t("Draw a map")}</strong>
          <span>{t("Paint land and seas, add mountains, rivers, towns and names, right here.")}</span>
        </button>
        <button role="tab" aria-selected={mode === "image"} className={mode === "image" ? "on" : ""} onClick={() => setMode("image")}>
          <ImagePlus size={20} />
          <strong>{t("Use an image")}</strong>
          <span>{t("Bring a map you already have (from Wonderdraft, Inkarnate, a scan…) and pin places on it.")}</span>
        </button>
      </div>

      {mode === "draw" ? (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            close();
            void createDrawnMap(folder, { title: title.trim() || "Map", size, theme, land: land === "blank" ? undefined : land });
          }}
        >
          <label className="field">
            <span>{t("Name")}</span>
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("The Salt Coast")} />
          </label>
          <label className="field">
            <span>{t("Size")}</span>
            <select value={size} onChange={(e) => setSize(e.target.value as MapSizeId)}>
              {(Object.keys(MAP_SIZES) as MapSizeId[]).map((s) => (
                <option key={s} value={s}>
                  {MAP_SIZES[s].label}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>{t("Start with")}</span>
            <div className="md-chips wide">
              <button type="button" className={land === "blank" ? "on" : ""} onClick={() => setLand("blank")}>
                {t("Empty sea")}</button>
              {LAND_PRESETS.map((p) => (
                <button type="button" key={p.id} className={land === p.id ? "on" : ""} onClick={() => setLand(p.id)} title={p.hint}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>{t("Style (you can change it any time)")}</span>
            <div className="md-themes wide">
              {Object.values(MAP_THEMES).map((t) => (
                <button type="button" key={t.id} className={theme === t.id ? "on" : ""} onClick={() => setTheme(t.id)}>
                  <i style={{ background: `linear-gradient(135deg, ${t.water} 50%, ${t.land} 50%)`, borderColor: t.outline }} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="welcome-form-actions">
            <button type="submit" className="primary">
              {t("Start drawing")}</button>
            <button type="button" onClick={close}>
              {t("Cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="form-grid">
          <p className="muted small">{t("The picture is copied into the book, so the original can stay where it is. You can place pins on it and link them to your pages.")}</p>
          <div className="welcome-form-actions">
            <button
              className="primary"
              onClick={async () => {
                const source = await pickImage();
                if (!source) return;
                close();
                await createMap(folder, source);
              }}
            >
              {t("Choose an image…")}</button>
            <button onClick={close}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
