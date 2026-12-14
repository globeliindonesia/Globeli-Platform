"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/*
 * Motion layer shared by the website and the CMS (one character everywhere):
 * - <MotionRoot/>  smooth scrolling (Lenis), scroll reveal for [data-reveal] elements,
 *                  header "scrolled" state and the top scroll progress bar.
 * - <Tilt/>        3D tilt with a soft glare that follows the mouse.
 * - <Parallax/>    sets --px / --py (-1..1) from the pointer for layered 3D scenes.
 * Everything is skipped or reduced when the visitor prefers reduced motion.
 */

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function MotionRoot({ smooth = true }: { smooth?: boolean }) {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);

  // Smooth scroll + progress bar + scrolled flag.
  useEffect(() => {
    const root = document.documentElement;
    const reduce = prefersReducedMotion();
    let lenis: Lenis | null = null;
    let raf = 0;

    const onScroll = (y: number) => {
      const max = root.scrollHeight - window.innerHeight;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      root.toggleAttribute("data-scrolled", y > 12);
    };

    if (smooth && !reduce) {
      lenis = new Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), anchors: { offset: -80 } });
      lenis.on("scroll", (l: Lenis) => onScroll(l.scroll));
      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    const nativeScroll = () => onScroll(window.scrollY);
    window.addEventListener("scroll", nativeScroll, { passive: true });
    nativeScroll();

    return () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      window.removeEventListener("scroll", nativeScroll);
    };
  }, [smooth]);

  // Scroll reveal. Re-scans on navigation and when new elements appear.
  useEffect(() => {
    const root = document.documentElement;
    if (prefersReducedMotion()) {
      document.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-revealed"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    const scan = () =>
      document.querySelectorAll("[data-reveal]:not(.is-revealed)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    root.classList.add("motion-ready");
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600"
      style={{ transform: "scaleX(0)" }}
      ref={barRef}
    />
  );
}

export function Tilt({
  children,
  className = "",
  max = 7,
  glare = true,
  style,
}: {
  children: ReactNode;
  className?: string;
  /** Maximum rotation in degrees. */
  max?: number;
  glare?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let raf = 0;
    let rx = 0;
    let ry = 0;
    let tx = 0;
    let ty = 0;
    let gx = 50;
    let gy = 50;
    let active = false;

    const tick = () => {
      rx += (tx - rx) * 0.12;
      ry += (ty - ry) * 0.12;
      el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
      el.style.setProperty("--gx", `${gx}%`);
      el.style.setProperty("--gy", `${gy}%`);
      if (active || Math.abs(rx - tx) > 0.01 || Math.abs(ry - ty) > 0.01) raf = requestAnimationFrame(tick);
      else raf = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      ty = (x - 0.5) * 2 * max;
      tx = -(y - 0.5) * 2 * max;
      gx = Math.round(x * 100);
      gy = Math.round(y * 100);
      active = true;
      el.dataset.tilting = "";
      kick();
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      active = false;
      delete el.dataset.tilting;
      kick();
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [max]);

  return (
    <div ref={ref} className={`tilt ${className}`} style={style}>
      {children}
      {glare && <span aria-hidden className="tilt-glare" />}
    </div>
  );
}

export function Parallax({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    let tx = 0;
    let ty = 0;
    const tick = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      el.style.setProperty("--px", x.toFixed(3));
      el.style.setProperty("--py", y.toFixed(3));
      raf = Math.abs(tx - x) > 0.001 || Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ "--px": 0, "--py": 0 } as CSSProperties}>
      {children}
    </div>
  );
}
