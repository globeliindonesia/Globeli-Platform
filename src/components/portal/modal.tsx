"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IX } from "./icons";

/** Centered dialog (sheet on phones). Closes on Escape and backdrop click. */
export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  const width = size === "sm" ? "sm:max-w-sm" : size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg";
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-ink-900/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px] ${width}`}
      >
        {title !== undefined && (
          <div className="flex items-center justify-between gap-3 border-b border-silver-100 px-5 py-4">
            <h2 className="font-semibold text-ink-900">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100 hover:text-ink-900"
              aria-label="Tutup"
            >
              <IX className="h-5 w-5" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto" data-lenis-prevent>
          {children}
        </div>
        {footer && <div className="border-t border-silver-100 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
