import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { t } from "../i18n";

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-label={title}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="plain" onClick={onClose}>
            {t("Close")}</button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/** A text field that edits locally and commits on blur or Enter (single-line only). */
export function CommitField({
  label,
  value,
  onCommit,
  multiline,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea key={value} defaultValue={value} rows={rows} placeholder={placeholder} onBlur={(e) => e.target.value !== value && onCommit(e.target.value)} />
      ) : (
        <input
          key={value}
          defaultValue={value}
          placeholder={placeholder}
          onBlur={(e) => e.target.value !== value && onCommit(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      )}
    </label>
  );
}
