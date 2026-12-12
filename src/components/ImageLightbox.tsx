import { ChevronLeft, ChevronRight, Maximize, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useImageUrl } from "./useImageUrl";
import { t } from "../i18n";

interface Props {
  /** Project-relative paths of the pictures that can be flipped through. */
  paths: string[];
  index: number;
  title?: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 16;

/**
 * Shows a picture as large as the window allows (small pictures are scaled up), with zoom buttons,
 * mouse-wheel zoom, drag to look around, and arrows to flip through the other pictures.
 */
export function ImageLightbox({ paths, index, title, onIndex, onClose }: Props) {
  const url = useImageUrl(paths[index]);
  const stage = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  // null means "fit the window"; a number is a fixed zoom (1 = actual pixels).
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    setNatural(null);
    setZoom(null);
  }, [paths[index]]);

  const fitScale = () => {
    const box = stage.current?.getBoundingClientRect();
    if (!box || !natural) return 1;
    return Math.min((box.width - 48) / natural.w, (box.height - 48) / natural.h);
  };
  const scale = zoom ?? fitScale();
  const step = (factor: number) => setZoom(Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor)));

  const go = (delta: number) => paths.length > 1 && onIndex((index + delta + paths.length) % paths.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") step(1.25);
      else if (e.key === "-") step(0.8);
      else if (e.key === "0") setZoom(null);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  // Drag to move around a zoomed-in picture.
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  return createPortal(
    <div className="lightbox" role="dialog" aria-label={title ?? t("Picture")} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lightbox-bar">
        <span className="lightbox-title">
          {title}
          {paths.length > 1 && <small> {index + 1} / {paths.length}</small>}
        </span>
        <span className="lightbox-tools">
          <button onClick={() => step(0.8)} title={t("Zoom out (-)")} aria-label={t("Zoom out")}>
            <Minus size={16} />
          </button>
          <span className="lightbox-zoom">{Math.round(scale * 100)}%</span>
          <button onClick={() => step(1.25)} title={t("Zoom in (+)")} aria-label={t("Zoom in")}>
            <Plus size={16} />
          </button>
          <button onClick={() => setZoom(null)} title={t("Fit to window (0)")} aria-label={t("Fit to window")}>
            <Maximize size={16} />
          </button>
          <button onClick={() => setZoom(1)} title={t("Actual size")}>
            1:1
          </button>
          <button onClick={onClose} title={t("Close (Esc)")} aria-label={t("Close")}>
            <X size={17} />
          </button>
        </span>
      </div>

      <div
        ref={stage}
        className="lightbox-stage"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) return onClose();
          const el = stage.current!;
          drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
        }}
        onMouseMove={(e) => {
          if (!drag.current) return;
          const el = stage.current!;
          el.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
          el.scrollTop = drag.current.top - (e.clientY - drag.current.y);
        }}
        onMouseUp={() => (drag.current = null)}
        onMouseLeave={() => (drag.current = null)}
        onWheel={(e) => step(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        onDoubleClick={() => setZoom(zoom === null ? Math.max(1, fitScale() * 2) : null)}
      >
        {url ? (
          <img
            src={url}
            alt={title ?? ""}
            draggable={false}
            style={natural ? { width: natural.w * scale, height: natural.h * scale } : { visibility: "hidden" }}
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
        ) : (
          <span className="lightbox-loading">{t("Loading…")}</span>
        )}
      </div>

      {paths.length > 1 && (
        <>
          <button className="lightbox-nav prev" onClick={() => go(-1)} aria-label={t("Previous picture")}>
            <ChevronLeft size={26} />
          </button>
          <button className="lightbox-nav next" onClick={() => go(1)} aria-label={t("Next picture")}>
            <ChevronRight size={26} />
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
