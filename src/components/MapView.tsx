import { ChevronLeft, ImagePlus, List as ListIcon, Maximize, MapPin as PinIcon, Minus, Pencil, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { fsApi, pickImage } from "../lib/api";
import { parseMap, PIN_COLORS, type MapData, type MapPin } from "../lib/boards";
import { forgetImage } from "../lib/images";
import { buildResolver } from "../lib/links";
import type { Drawing } from "../lib/mapDraw";
import { drawingToImage } from "../lib/mapRender";
import { useStore } from "../lib/store";
import { joinPath, parentOf } from "../lib/tree";
import { Crumbs } from "./Crumbs";
import { ImageLightbox } from "./ImageLightbox";
import { DrawCanvas, DrawPanel, DrawRail, DrawRing, useDrawEditor } from "./MapDraw";
import { useImageUrl } from "./useImageUrl";
import { t } from "../i18n";

/** Anything floating over the map that must not start a pan or drop a pin when clicked. */
const OVER_MAP = ".pin, .pin-popup, .map-controls, .pin-list, .map-top, .md-rail, .md-panel";

/** Drawn maps hold thousands of numbers, so they are saved compactly; pin-only maps stay easy to read. */
const serialize = (d: MapData) => (d.drawing ? JSON.stringify(d) : JSON.stringify(d, null, 2));

/** One of a pin's pictures, filling its box. */
function PinPicture({ folder, name }: { folder: string; name: string }) {
  const url = useImageUrl(joinPath(folder, name));
  return url ? <img src={url} alt="" draggable={false} /> : <span className="pin-picture-loading" />;
}

const newId = () => crypto.randomUUID();

/** The pin: a teardrop whose tip is the exact spot on the map. */
function Marker({ color }: { color: string }) {
  return (
    <svg width="28" height="38" viewBox="0 0 28 38" aria-hidden>
      <path d="M14 1C7 1 1.5 6.4 1.5 13.2c0 9.2 12.5 23.3 12.5 23.3s12.5-14.1 12.5-23.3C26.5 6.4 21 1 14 1z" fill={color} stroke="rgba(0,0,0,.35)" strokeWidth="1.2" />
      <circle cx="14" cy="13.2" r="4.6" fill="#fff" />
    </svg>
  );
}

/** A map with pins you can add, move, describe and link to pages, like a World Anvil map. */
export function MapView({ path }: { path: string }) {
  const raw = useStore((s) => s.boards[path]);
  const setBoard = useStore((s) => s.setBoard);
  const open = useStore((s) => s.open);
  const createNote = useStore((s) => s.createNote);
  const tree = useStore((s) => s.tree);
  const characters = useStore((s) => s.characters);
  const resolver = useMemo(() => buildResolver(tree, characters), [tree, characters]);

  const [data, setData] = useState<MapData>(() => parseMap(raw));
  const dataRef = useRef(data);
  dataRef.current = data;
  const imageUrl = useImageUrl(data.image && !data.drawing ? joinPath(parentOf(path), data.image) : undefined);
  const [size, setSize] = useState<{ w: number; h: number } | null>(() => (data.drawing ? { w: data.drawing.width, h: data.drawing.height } : null));
  // A map that was just created (nothing but the generated land, if any) opens ready to draw; otherwise it opens for looking and pins.
  const [mode, setMode] = useState<"pins" | "draw">(() => {
    const d = data.drawing;
    const fresh = d && !data.pins.length && d.land.every((s) => s.fill) && !d.regions.length && !d.paths.length && !d.symbols.length && !d.labels.length;
    return fresh ? "draw" : "pins";
  });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditingRaw] = useState<string | null>(null);
  // Pictures imported during this edit; they are deleted again if the edit is abandoned.
  const addedNow = useRef<string[]>([]);
  const [lightbox, setLightbox] = useState<{ pin: string; index: number } | null>(null);
  const addImage = useStore((s) => s.addImage);
  const discardFile = useStore((s) => s.discardFile);
  const folder = parentOf(path);
  const setEditing = (id: string | null) => {
    if (id === null && addedNow.current.length) {
      addedNow.current.forEach((name) => void discardFile(joinPath(folder, name)));
      addedNow.current = [];
    }
    setEditingRaw(id);
  };
  const [draft, setDraft] = useState<MapPin | null>(null);
  const [placing, setPlacing] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const box = useRef<HTMLDivElement>(null);

  const change = (fn: (d: MapData) => MapData) => {
    const next = fn(dataRef.current);
    dataRef.current = next;
    setData(next);
    boardPending.current = false;
    window.clearTimeout(boardTimer.current);
    setBoard(path, serialize(next));
  };

  // Drawing changes are written to the book a moment after the last stroke, not on every one: serialising a big drawing
  // and refreshing everything that watches the book is what made the next stroke stutter.
  const boardTimer = useRef<number>();
  const boardPending = useRef(false);
  const flushBoard = () => {
    window.clearTimeout(boardTimer.current);
    if (!boardPending.current) return;
    boardPending.current = false;
    setBoard(path, serialize(dataRef.current));
  };
  const flushBoardRef = useRef(flushBoard);
  flushBoardRef.current = flushBoard;

  // A drawn map keeps a picture of itself next to its file (for the gallery, exports and sharing), refreshed a moment after the last stroke.
  const root = useStore((s) => s.root);

  // Opening a drawn map shows its saved picture at once. The map is only redrawn from its strokes (a slow job for a big map)
  // when you start drawing, or if the picture is missing.
  const picture = useImageUrl(data.drawing ? joinPath(folder, data.image) : undefined);
  const [pictureMissing, setPictureMissing] = useState(false);
  const [drew, setDrew] = useState(mode === "draw");
  const [canvasOn, setCanvasOn] = useState(mode === "draw");
  useEffect(() => {
    if (data.drawing && root) void fsApi.exists(root, joinPath(folder, data.image)).then((ok) => !ok && setPictureMissing(true), () => setPictureMissing(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (mode === "draw") setDrew(true);
  }, [mode]);
  useEffect(() => {
    if (!drew || canvasOn) return;
    // Two frames, so "Preparing the map…" is on screen before the redraw starts holding things up.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setCanvasOn(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [drew, canvasOn]);
  const showCanvas = Boolean(data.drawing) && (pictureMissing || canvasOn);
  const pngTimer = useRef<number>();
  const pngPending = useRef<Drawing | null>(null);
  const writePng = async () => {
    const drawing = pngPending.current;
    if (!drawing || !root) return;
    pngPending.current = null;
    try {
      const rel = joinPath(folder, dataRef.current.image);
      await fsApi.writeBinary(root, rel, await drawingToImage(drawing));
      forgetImage(root, rel);
    } catch (e) {
      console.error(e);
    }
  };
  const writePngRef = useRef(writePng);
  writePngRef.current = writePng;
  useEffect(
    () => () => {
      window.clearTimeout(pngTimer.current);
      flushBoardRef.current();
      void writePngRef.current();
    },
    [],
  );
  const editor = useDrawEditor(
    data.drawing,
    (drawing) => {
      const next = { ...dataRef.current, drawing };
      dataRef.current = next;
      setData(next);
      boardPending.current = true;
      window.clearTimeout(boardTimer.current);
      boardTimer.current = window.setTimeout(() => flushBoardRef.current(), 1200);
      // The picture of the map is only for the gallery and sharing, so it waits until you have stopped for a while.
      pngPending.current = drawing;
      window.clearTimeout(pngTimer.current);
      pngTimer.current = window.setTimeout(() => void writePngRef.current(), 20000);
    },
    mode === "draw",
  );

  const fit = (s = size) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !s) return;
    // While drawing, keep the map clear of the tool column and the settings panel.
    const left = mode === "draw" ? 84 : 0;
    const right = mode === "draw" ? 280 : 0;
    const room = r.width - left - right;
    const k = Math.min((room - 40) / s.w, (r.height - 40) / s.h);
    setView({ k, x: left + (room - s.w * k) / 2, y: (r.height - s.h * k) / 2 });
  };
  useEffect(() => fit(), [size, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = (factor: number, px?: number, py?: number) => {
    const r = box.current!.getBoundingClientRect();
    const cx = px ?? r.width / 2;
    const cy = py ?? r.height / 2;
    const v = viewRef.current;
    const k = Math.min(8, Math.max(0.05, v.k * factor));
    setView({ k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k });
  };

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const toFraction = (clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: Math.min(1, Math.max(0, (clientX - r.left - v.x) / v.k / size!.w)), y: Math.min(1, Math.max(0, (clientY - r.top - v.y) / v.k / size!.h)) };
  };

  const startEdit = (pin: MapPin) => {
    if (editing && editing !== pin.id) setEditing(null);
    setSelected(pin.id);
    setEditingRaw(pin.id);
    setDraft(pin);
  };

  const addPinPicture = async () => {
    const source = await pickImage();
    if (!source || !draft) return;
    const name = await addImage(folder, source);
    if (!name) return;
    addedNow.current.push(name);
    setDraft((d) => (d ? { ...d, images: [...(d.images ?? []), name] } : d));
  };

  const addPinAt = (clientX: number, clientY: number) => {
    if (!size) return;
    const { x, y } = toFraction(clientX, clientY);
    const pin: MapPin = { id: newId(), x, y, title: t("New pin"), text: "", color: PIN_COLORS[0] };
    change((d) => ({ ...d, pins: [...d.pins, pin] }));
    startEdit(pin);
    setPlacing(false);
  };

  const onBackground = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest(OVER_MAP)) return;
    if (placing) return addPinAt(e.clientX, e.clientY);
    const start = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y, moved: false };
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 3) start.moved = true;
      setView((v) => ({ ...v, x: start.vx + ev.clientX - start.x, y: start.vy + ev.clientY - start.y }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!start.moved) {
        setSelected(null);
        setEditing(null);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const dragPin = (e: ReactPointerEvent, pin: MapPin) => {
    e.stopPropagation();
    setSelected(pin.id);
    const start = { x: e.clientX, y: e.clientY, moved: false };
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 4) start.moved = true;
      if (!start.moved) return;
      const { x, y } = toFraction(ev.clientX, ev.clientY);
      const next = { ...dataRef.current, pins: dataRef.current.pins.map((p) => (p.id === pin.id ? { ...p, x, y } : p)) };
      dataRef.current = next;
      setData(next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (start.moved) setBoard(path, serialize(dataRef.current));
      else if (editing !== pin.id) setEditing(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const remove = (id: string) => {
    // A pin's pictures live in the map's folder, so they go with it.
    dataRef.current.pins.find((p) => p.id === id)?.images?.forEach((name) => void discardFile(joinPath(folder, name)));
    change((d) => ({ ...d, pins: d.pins.filter((p) => p.id !== id) }));
    setSelected(null);
    setEditing(null);
  };

  const focusPin = (pin: MapPin) => {
    const r = box.current!.getBoundingClientRect();
    const k = Math.max(viewRef.current.k, 0.6);
    setView({ k, x: r.width / 2 - pin.x * size!.w * k, y: r.height / 2 - pin.y * size!.h * k + 40 });
    setSelected(pin.id);
    setEditing(null);
  };

  const pin = data.pins.find((p) => p.id === selected);
  const screen = (p: MapPin) => ({ left: view.x + p.x * (size?.w ?? 0) * view.k, top: view.y + p.y * (size?.h ?? 0) * view.k });
  const targetPath = pin?.target ? resolver.resolve(pin.target) : null;
  const shown = data.pins.filter((p) => !filter.trim() || p.title.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div
      ref={box}
      className={`map-view${placing ? " placing" : ""}${mode === "draw" ? " drawing" : ""}`}
      onPointerDown={onBackground}
      onDoubleClick={(e) => mode === "pins" && !(e.target as HTMLElement).closest(OVER_MAP) && addPinAt(e.clientX, e.clientY)}
    >
      {showCanvas && (
        <div className="map-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <DrawCanvas editor={editor} />
        </div>
      )}
      {data.drawing && !showCanvas && picture && (
        <div className="map-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <img src={picture} alt="" draggable={false} style={{ width: data.drawing.width, height: data.drawing.height }} />
        </div>
      )}
      {data.drawing && drew && !canvasOn && !pictureMissing && <p className="map-preparing">{t("Preparing the map…")}</p>}
      {imageUrl && (
        <div className="map-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <img src={imageUrl} alt="" draggable={false} onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
        </div>
      )}
      {!imageUrl && !data.drawing && <p className="map-missing">{t("The map image “{name}” can’t be found in this folder.", { name: data.image })}</p>}

      {size &&
        data.pins.map((p) => (
          <button
            key={p.id}
            className={`pin${selected === p.id ? " selected" : ""}`}
            style={screen(p)}
            onPointerDown={(e) => dragPin(e, p)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              startEdit(p);
            }}
            aria-label={p.title}
          >
            <Marker color={p.color} />
            <span className="pin-label">{p.title}</span>
          </button>
        ))}

      {pin && size && mode === "pins" && (
        <div className="pin-popup" style={screen(pin)} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <button className="pin-close" onClick={() => { setSelected(null); setEditing(null); }} aria-label={t("Close")}>
            ×
          </button>
          {editing === pin.id && draft ? (
            <form
              className="pin-form"
              onSubmit={(e) => {
                e.preventDefault();
                // Pictures taken off the pin are deleted from the map's folder; the ones added now are kept.
                const kept = draft.images ?? [];
                (pin.images ?? []).filter((name) => !kept.includes(name)).forEach((name) => void discardFile(joinPath(folder, name)));
                addedNow.current = [];
                change((d) => ({
                  ...d,
                  pins: d.pins.map((p) =>
                    p.id === draft.id ? { ...draft, title: draft.title.trim() || t("Untitled pin"), target: draft.target?.trim() || undefined, images: kept.length ? kept : undefined } : p,
                  ),
                }));
                setEditing(null);
              }}
            >
              <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t("Title")} aria-label={t("Pin title")} />
              <textarea value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder={t("Describe this place…")} rows={4} aria-label={t("Pin description")} />
              <div className="pin-pictures">
                {(draft.images ?? []).map((name) => (
                  <span key={name} className="pin-thumb">
                    <PinPicture folder={folder} name={name} />
                    <button type="button" aria-label={t("Remove {name}", { name })} title={t("Remove this picture")} onClick={() => setDraft({ ...draft, images: (draft.images ?? []).filter((n) => n !== name) })}>
                      ×
                    </button>
                  </span>
                ))}
                <button type="button" className="pin-add-picture" onClick={() => void addPinPicture()}>
                  <ImagePlus size={15} /> {t("Add picture")}</button>
              </div>
              <input
                list="map-targets"
                value={draft.target ?? ""}
                onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                placeholder={t("Link to a page (optional)")}
                aria-label={t("Linked page")}
              />
              <datalist id="map-targets">
                {[...resolver.entries.values()].filter((e) => e.kind !== "image" && e.path !== path).map((e) => (
                  <option key={e.path} value={e.title} />
                ))}
              </datalist>
              <div className="pin-colors">
                {PIN_COLORS.map((c) => (
                  <button type="button" key={c} className={`cv-swatch${draft.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => setDraft({ ...draft, color: c })} aria-label={t("Colour {c}", { c })} />
                ))}
              </div>
              <div className="pin-actions">
                <button type="submit" className="pin-btn dark">
                  {t("Save")}</button>
                <button type="button" className="pin-btn" onClick={() => setEditing(null)}>
                  {t("Cancel")}</button>
              </div>
            </form>
          ) : (
            <>
              {pin.images && pin.images.length > 0 && (
                <div className="pin-gallery">
                  {pin.images.map((name, i) => (
                    <button key={name} className={i === 0 ? "pin-gallery-main" : "pin-gallery-thumb"} onClick={() => setLightbox({ pin: pin.id, index: i })} title={t("Enlarge picture")} aria-label={t("Enlarge {name}", { name })}>
                      <PinPicture folder={folder} name={name} />
                    </button>
                  ))}
                </div>
              )}
              <h3>{pin.title}</h3>
              {pin.text && <p>{pin.text}</p>}
              {pin.target &&
                (targetPath ? (
                  <button className="pin-link" onClick={() => open(targetPath)}>
                    Open {resolver.entries.get(targetPath)?.title ?? pin.target} →
                  </button>
                ) : (
                  <button
                    className="pin-link"
                    onClick={async () => {
                      const created = await createNote(pin.target!, "Places");
                      if (created) open(created);
                    }}
                  >
                    {t("Create the page “{name}”", { name: pin.target })}
                  </button>
                ))}
              <div className="pin-actions">
                <button className="pin-btn dark" onClick={() => startEdit(pin)}>
                  {t("Edit")}</button>
                <button className="pin-btn red" onClick={() => remove(pin.id)}>
                  {t("Delete")}</button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="map-top">
        <Crumbs />
      </div>

      <div className="map-controls">
        {data.drawing && (
          <div className="cv-group md-mode" role="group" aria-label={t("Map mode")}>
            <button
              className={`cv-tool wide${mode === "pins" ? " on" : ""}`}
              onClick={() => {
                setMode("pins");
                editor.setSelection(null);
              }}
              title={t("Look at the map and place pins")}
            >
              <PinIcon size={16} /> {t("Pins")}</button>
            <button className={`cv-tool wide${mode === "draw" ? " on" : ""}`} onClick={() => { setMode("draw"); setSelected(null); setEditing(null); setPlacing(false); }} title={t("Draw and edit the map")}>
              <Pencil size={16} /> {t("Draw")}</button>
          </div>
        )}
        {mode === "pins" && (
          <button className={`cv-tool wide${placing ? " on" : ""}`} onClick={() => setPlacing(!placing)} title={t("Click, then click the map to drop a pin (or double-click the map)")} aria-pressed={placing}>
            <PinIcon size={16} /> {placing ? t("Click the map…") : t("Add pin")}
          </button>
        )}
        <div className="cv-group">
          <button className="cv-tool" onClick={() => zoomAt(1.3)} aria-label={t("Zoom in")} title={t("Zoom in")}>
            <Plus size={17} />
          </button>
          <button className="cv-tool" onClick={() => fit()} aria-label={t("Fit the map")} title={t("Fit the map")}>
            <Maximize size={17} />
          </button>
          <button className="cv-tool" onClick={() => zoomAt(1 / 1.3)} aria-label={t("Zoom out")} title={t("Zoom out")}>
            <Minus size={17} />
          </button>
        </div>
      </div>

      {mode === "pins" && (
      <aside className={`pin-list${listOpen ? "" : " closed"}`}>
        <button className="pin-list-toggle" onClick={() => setListOpen(!listOpen)} aria-label={listOpen ? t("Hide pin list") : t("Show pin list")} title={t("Pins")}>
          {listOpen ? <ChevronLeft size={16} /> : <ListIcon size={16} />}
          {!listOpen && (
            <span className="pin-list-label">
              {t("Pins")} <span className="lp-count">{data.pins.length}</span>
            </span>
          )}
        </button>
        {listOpen && (
          <>
            <div className="pin-list-head">
              {t("Pins")} <span className="lp-count">{data.pins.length}</span>
            </div>
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Find a pin…")} />
            <ul>
              {shown.map((p) => (
                <li key={p.id}>
                  <button className={selected === p.id ? "on" : ""} onClick={() => focusPin(p)}>
                    <i style={{ background: p.color }} />
                    <span>{p.title}</span>
                  </button>
                </li>
              ))}
              {data.pins.length === 0 && <li className="pin-list-empty">{t("No pins yet. Double-click the map to add one.")}</li>}
            </ul>
          </>
        )}
      </aside>
      )}

      {mode === "draw" && data.drawing && (
        <>
          <DrawRail editor={editor} />
          <DrawPanel editor={editor} />
        </>
      )}
      <DrawRing editor={editor} />

      {lightbox && (() => {
        const owner = data.pins.find((p) => p.id === lightbox.pin);
        const names = owner?.images ?? [];
        return names.length ? (
          <ImageLightbox paths={names.map((n) => joinPath(folder, n))} index={Math.min(lightbox.index, names.length - 1)} title={owner?.title} onIndex={(i) => setLightbox({ pin: lightbox.pin, index: i })} onClose={() => setLightbox(null)} />
        ) : null;
      })()}
    </div>
  );
}
