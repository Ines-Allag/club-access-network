"use client";

import { useEffect, useId, useRef } from "react";
import Icon from "./Icon";

export function Modal({ open, onClose, title, icon, children, actions }) {
  const titleId = useId();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal__close" onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
        {icon && <span className="modal__icon"><Icon name={icon} size={28} /></span>}
        <h2 id={titleId}>{title}</h2>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

const TOAST_ICON = { success: "check", error: "alert", info: "info" };

export function Toast({ tone = "success", children, onClose }) {
  return (
    <div className={`toast toast--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={TOAST_ICON[tone]} />
      <span>{children}</span>
      {onClose && (
        <button type="button" className="toast__close" onClick={onClose} aria-label="Fermer le message">
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}