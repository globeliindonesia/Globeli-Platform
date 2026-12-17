"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Floating panel next to an anchor element, rendered in <body> so scroll containers never clip it. Opens above
 * the anchor when there is room (below otherwise) and closes on outside click or Escape.
 */
export function Popover({
  anchor,
  open,
  onClose,
  children,
  align = "start",
  prefer = "top",
  className = "",
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: "start" | "end" | "center";
  prefer?: "top" | "bottom";
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const p = panel.current;
      if (!a || !p) return;
      const w = p.offsetWidth;
      const h = p.offsetHeight;
      const gap = 8;
      const roomAbove = a.top - gap;
      const roomBelow = window.innerHeight - a.bottom - gap;
      const above = prefer === "top" ? roomAbove >= h || roomAbove > roomBelow : !(roomBelow >= h || roomBelow > roomAbove);
      let left = align === "end" ? a.right - w : align === "center" ? a.left + a.width / 2 - w / 2 : a.left;
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      const top = above ? Math.max(8, a.top - h - gap) : Math.min(a.bottom + gap, window.innerHeight - h - 8);
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, align, prefer]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, anchor]);

  if (!open) return null;
  return createPortal(
    <div
      ref={panel}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      className={`fixed z-[90] rounded-2xl bg-white shadow-[0_24px_60px_-20px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
