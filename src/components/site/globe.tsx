"use client";

import { useEffect, useRef } from "react";
import { LAND_DOTS } from "./land-dots";

type Place = { code: string; lat: number; lon: number };

/** Country markers sit near each country's centre: routes serve the whole country. */
const HOME: Place = { code: "IDN", lat: -2.5, lon: 117.5 };

/** Open-route countries, keyed by ISO alpha-3 code. */
const HUBS: Record<string, Place> = {
  SGP: { code: "SGP", lat: 1.35, lon: 103.82 },
  TWN: { code: "TWN", lat: 23.7, lon: 121.0 },
  AUS: { code: "AUS", lat: -25.3, lon: 133.8 },
  JPN: { code: "JPN", lat: 36.2, lon: 138.3 },
  KOR: { code: "KOR", lat: 36.5, lon: 127.9 },
  HKG: { code: "HKG", lat: 22.32, lon: 114.17 },
  MYS: { code: "MYS", lat: 4.2, lon: 102.0 },
  THA: { code: "THA", lat: 15.9, lon: 100.9 },
};

const D2R = Math.PI / 180;

function decodeLand(): Float32Array {
  const n = LAND_DOTS.length / 4;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const lat = parseInt(LAND_DOTS.slice(i * 4, i * 4 + 2), 36) * 2 - 90;
    const lon = parseInt(LAND_DOTS.slice(i * 4 + 2, i * 4 + 4), 36) / 2 - 180;
    const v = toVec(lat, lon);
    out[i * 3] = v[0];
    out[i * 3 + 1] = v[1];
    out[i * 3 + 2] = v[2];
  }
  return out;
}

function toVec(lat: number, lon: number): [number, number, number] {
  const la = lat * D2R;
  const lo = lon * D2R;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

/** Great-circle points from a to b, lifted off the surface in the middle. */
function arcPoints(a: Place, b: Place, steps = 64): [number, number, number][] {
  const va = toVec(a.lat, a.lon);
  const vb = toVec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  const lift = 0.08 + omega * 0.22;
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(omega) || 1;
    const k1 = Math.sin((1 - t) * omega) / s;
    const k2 = Math.sin(t * omega) / s;
    const h = 1 + lift * Math.sin(Math.PI * t);
    pts.push([(va[0] * k1 + vb[0] * k2) * h, (va[1] * k1 + vb[1] * k2) * h, (va[2] * k1 + vb[2] * k2) * h]);
  }
  return pts;
}

/**
 * Dotted 3D globe drawn on a canvas: land dots, open routes as glowing arcs to
 * Indonesia with a travelling light, gentle auto-rotation, drag to rotate and a
 * pointer parallax. Pauses when off-screen; static when reduced motion is on.
 */
export function Globe({ hubs, className = "" }: { hubs: string[]; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const land = decodeLand();
    const places = hubs.map((h) => HUBS[h]).filter(Boolean);
    const arcs = places.map((p) => arcPoints(p, HOME));

    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // View: centred near Indonesia so every route stays in front.
    const baseLon = 118;
    const baseLat = -4;
    let rotLon = baseLon;
    let rotLat = baseLat;
    let targetLon = baseLon;
    let targetLat = baseLat;
    let drift = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragLon = 0;
    let dragLat = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (dragging) {
        dragLon -= (e.clientX - lastX) * 0.35;
        dragLat += (e.clientY - lastY) * 0.25;
        dragLat = Math.max(-35, Math.min(35, dragLat));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWindowMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetLon = baseLon - nx * 14;
      targetLat = baseLat + ny * 10;
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("pointermove", onWindowMove, { passive: true });

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);

    let raf = 0;
    let start = performance.now();

    function frame(now: number) {
      raf = 0;
      if (!ctx) return;
      const t = (now - start) / 1000;
      if (!reduce) drift = Math.sin(t * 0.12) * 16;
      if (!dragging) {
        dragLon *= 0.96;
        dragLat *= 0.96;
      }
      rotLon += (targetLon + drift + dragLon - rotLon) * 0.05;
      rotLat += (targetLat + dragLat - rotLat) * 0.05;
      draw(t);
      if (visible && !reduce) raf = requestAnimationFrame(frame);
    }

    function draw(t: number) {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const r = Math.min(width, height) * 0.44;
      const cx = width / 2;
      const cy = height / 2;

      const lo = -rotLon * D2R;
      const la = rotLat * D2R;
      const cosLo = Math.cos(lo);
      const sinLo = Math.sin(lo);
      const cosLa = Math.cos(la);
      const sinLa = Math.sin(la);
      const project = (x: number, y: number, z: number) => {
        // rotate around Y (longitude), then X (latitude)
        const x1 = x * cosLo + z * sinLo;
        const z1 = -x * sinLo + z * cosLo;
        const y2 = y * cosLa - z1 * sinLa;
        const z2 = y * sinLa + z1 * cosLa;
        return [cx + x1 * r, cy - y2 * r, z2] as const;
      };

      // Sphere body: silver with a soft light from the top left.
      const body = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.55, "#f1f2f5");
      body.addColorStop(1, "#d9dce2");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Orange atmosphere rim.
      const rim = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.12);
      rim.addColorStop(0, "rgba(255,116,1,0)");
      rim.addColorStop(0.45, "rgba(255,116,1,0.16)");
      rim.addColorStop(1, "rgba(255,116,1,0)");
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
      ctx.fill();

      // Land dots.
      const dot = Math.max(1, r / 150);
      for (let i = 0; i < land.length; i += 3) {
        const [px, py, pz] = project(land[i], land[i + 1], land[i + 2]);
        if (pz <= 0.02) continue;
        ctx.globalAlpha = 0.18 + pz * 0.62;
        ctx.fillStyle = "#262626";
        ctx.beginPath();
        ctx.arc(px, py, dot * (0.6 + pz * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Route arcs.
      arcs.forEach((pts, idx) => {
        const proj = pts.map((p) => project(p[0], p[1], p[2]));
        ctx.lineWidth = Math.max(1.4, r / 140);
        ctx.lineCap = "round";
        for (let i = 1; i < proj.length; i++) {
          const a = proj[i - 1];
          const b = proj[i];
          if (a[2] < -0.05 && b[2] < -0.05) continue;
          ctx.strokeStyle = `rgba(240,90,0,${0.35 + Math.max(0, b[2]) * 0.55})`;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        // Travelling light, both directions alternate (two-way routes).
        const phase = ((t * 0.28 + idx * 0.33) % 1 + 1) % 1;
        const forward = Math.floor(t * 0.28 + idx * 0.33) % 2 === 0;
        const k = Math.floor((forward ? phase : 1 - phase) * (proj.length - 1));
        const p = proj[k];
        if (p[2] > -0.05) {
          const glow = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r / 18);
          glow.addColorStop(0, "rgba(255,157,1,0.95)");
          glow.addColorStop(1, "rgba(255,116,1,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p[0], p[1], r / 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(p[0], p[1], Math.max(1.6, r / 110), 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Markers and labels.
      const pulse = (Math.sin(t * 2.4) + 1) / 2;
      [...places, HOME].forEach((pl) => {
        const v = toVec(pl.lat, pl.lon);
        const [px, py, pz] = project(v[0], v[1], v[2]);
        if (pz <= 0) return;
        const home = pl === HOME;
        ctx.fillStyle = `rgba(255,116,1,${0.18 * (1 - pulse)})`;
        ctx.beginPath();
        ctx.arc(px, py, (home ? 9 : 7) + pulse * 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = home ? "#161617" : "#f05a00";
        ctx.beginPath();
        ctx.arc(px, py, home ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = `700 ${Math.max(10, r / 22)}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
        const label = pl.code;
        const tw = ctx.measureText(label).width;
        const lx = px + 10;
        const ly = py - 10;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        roundRect(ctx, lx - 6, ly - 12, tw + 12, 20, 10);
        ctx.fill();
        ctx.fillStyle = "#161617";
        ctx.fillText(label, lx, ly + 3);
      });

      // Specular highlight for a glassy finish.
      const spec = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, 0, cx - r * 0.45, cy - r * 0.5, r * 0.9);
      spec.addColorStop(0, "rgba(255,255,255,0.55)");
      spec.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    start = performance.now();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("pointermove", onWindowMove);
    };
  }, [hubs]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Globe dengan rute aktif ke Indonesia"
      className={`block h-full w-full cursor-grab touch-pan-y active:cursor-grabbing ${className}`}
    />
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
