"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { LAND_DOTS } from "./land-dots";

/** A country on the globe. `href` makes its label a link (open routes); the home country has none. */
export type GlobePlace = { code: string; name: string; href?: string };

type Coord = { lat: number; lon: number; side: "left" | "right" };

/**
 * Marker positions near each country's centre (routes serve the whole country) and which side of
 * the marker the label sits on, so neighbours (Hong Kong / Taiwan) don't overlap.
 */
const COORDS: Record<string, Coord> = {
  ID: { lat: -2.5, lon: 117.5, side: "right" },
  SG: { lat: 1.35, lon: 103.82, side: "left" },
  TW: { lat: 23.7, lon: 121.0, side: "right" },
  AU: { lat: -25.3, lon: 133.8, side: "right" },
  HK: { lat: 22.32, lon: 114.17, side: "left" },
  JP: { lat: 36.2, lon: 138.3, side: "right" },
  KR: { lat: 36.5, lon: 127.9, side: "left" },
  MY: { lat: 4.2, lon: 102.0, side: "left" },
  TH: { lat: 15.9, lon: 100.9, side: "left" },
  CN: { lat: 35.9, lon: 104.2, side: "left" },
  NZ: { lat: -41.3, lon: 174.0, side: "right" },
};

const D2R = Math.PI / 180;

function toVec(lat: number, lon: number): [number, number, number] {
  const la = lat * D2R;
  const lo = lon * D2R;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

function decodeLand(): Float32Array {
  const n = LAND_DOTS.length / 4;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const lat = parseInt(LAND_DOTS.slice(i * 4, i * 4 + 2), 36) / 4 - 90;
    const lon = parseInt(LAND_DOTS.slice(i * 4 + 2, i * 4 + 4), 36) / 3 - 180;
    out.set(toVec(lat, lon), i * 3);
  }
  return out;
}

/** Great-circle points from a to b, lifted off the surface in the middle. */
function arcPoints(a: Coord, b: Coord, steps = 64): [number, number, number][] {
  const va = toVec(a.lat, a.lon);
  const vb = toVec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  const lift = 0.06 + omega * 0.2;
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

// Light from the upper left, slightly in front (view space, unit length).
const LIGHT = (() => {
  const v = [-0.55, 0.5, 0.67];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((x) => x / l) as [number, number, number];
})();
const SHADES = 10;

/**
 * Dotted 3D globe on a canvas: shaded land dots, open routes as arcs to Indonesia with a travelling
 * light, and HTML labels (flag + country name) that follow their country and link to the Minta Beliin
 * form. Drag to spin it all the way round (with inertia); it drifts back to Asia-Pacific when left
 * alone. Pauses off-screen; no automatic motion when reduced motion is on.
 */
export function Globe({ places, home, className = "" }: { places: GlobePlace[]; home: GlobePlace; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const all = [...places, home];

  const placeKey = all.map((p) => p.code).join(",");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const land = decodeLand();
    const codes = placeKey.split(",");
    const homeCode = codes[codes.length - 1];
    const homeCoord = COORDS[homeCode];
    const coords = codes.map((c) => COORDS[c] ?? null);
    const arcs = codes.slice(0, -1).map((c) => (COORDS[c] && homeCoord ? arcPoints(COORDS[c], homeCoord) : null));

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
      kick();
    };

    // View: centred on Asia-Pacific so every open route faces the visitor.
    const baseLon = 122;
    const baseLat = 6;
    let rotLon = baseLon;
    let rotLat = baseLat;
    let velLon = 0;
    let velLat = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lastMove = 0;
    let idleSince = performance.now();

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      lastMove = performance.now();
      velLon = velLat = 0;
      canvas.setPointerCapture(e.pointerId);
      kick();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastMove);
      // Degrees per pixel scale with the globe size so the land follows the finger.
      const k = 180 / Math.max(200, Math.min(width, height) * 1.4);
      const dLon = -(e.clientX - lastX) * k;
      const dLat = (e.clientY - lastY) * k;
      rotLon += dLon;
      rotLat = Math.max(-60, Math.min(60, rotLat + dLat));
      velLon = (dLon / dt) * 16;
      velLat = (dLat / dt) * 16;
      lastX = e.clientX;
      lastY = e.clientY;
      lastMove = now;
      kick();
    };
    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      if (performance.now() - lastMove > 80) velLon = velLat = 0;
      idleSince = performance.now();
      kick();
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    let visible = true;
    let raf = 0;
    const start = performance.now();
    function kick() {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      kick();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    function frame(now: number) {
      raf = 0;
      const t = (now - start) / 1000;
      let moving = dragging;
      if (!dragging) {
        // Inertia, then a slow return to the home view after a few idle seconds.
        if (Math.abs(velLon) > 0.01 || Math.abs(velLat) > 0.01) {
          rotLon += velLon;
          rotLat = Math.max(-60, Math.min(60, rotLat + velLat));
          velLon *= 0.94;
          velLat *= 0.94;
          idleSince = now;
          moving = true;
        } else if (now - idleSince > 3500) {
          // Shortest way back round the globe.
          const dLon = ((((baseLon - rotLon) % 360) + 540) % 360) - 180;
          rotLon += dLon * 0.03;
          rotLat += (baseLat - rotLat) * 0.03;
          if (Math.abs(dLon) > 0.05 || Math.abs(baseLat - rotLat) > 0.05) moving = true;
        }
      }
      draw(t);
      if (visible && (!reduce || moving)) raf = requestAnimationFrame(frame);
    }

    function draw(t: number) {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const r = Math.min(width, height) * 0.42;
      const cx = width / 2;
      const cy = height / 2;
      const drift = reduce ? 0 : Math.sin(t * 0.15) * 4;

      const lo = -(rotLon + drift) * D2R;
      const la = rotLat * D2R;
      const cosLo = Math.cos(lo);
      const sinLo = Math.sin(lo);
      const cosLa = Math.cos(la);
      const sinLa = Math.sin(la);
      // Rotate around Y (longitude), then X (latitude). Returns view-space x, y, z (z toward the viewer).
      const rotate = (x: number, y: number, z: number) => {
        const x1 = x * cosLo + z * sinLo;
        const z1 = -x * sinLo + z * cosLo;
        return [x1, y * cosLa - z1 * sinLa, y * sinLa + z1 * cosLa] as const;
      };

      // Soft elliptical shadow under the globe.
      ctx.save();
      ctx.translate(cx, cy + r * 1.1);
      ctx.scale(1, 0.16);
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.85);
      shadow.addColorStop(0, "rgba(22,22,23,0.22)");
      shadow.addColorStop(1, "rgba(22,22,23,0)");
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ocean: lit from the upper left, darker towards the edge (limb).
      const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.42, r * 0.05, cx, cy, r);
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.5, "#eef0f3");
      body.addColorStop(0.85, "#dcdfe5");
      body.addColorStop(1, "#c9cdd5");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Faint graticule every 30°.
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(22,22,23,0.06)";
      for (let lat = -60; lat <= 60; lat += 30) drawLine((s) => toVec(lat, s * 360 - 180));
      for (let lon = -180; lon < 180; lon += 30) drawLine((s) => toVec(s * 180 - 90, lon));
      function drawLine(at: (s: number) => [number, number, number]) {
        if (!ctx) return;
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i <= 72; i++) {
          const [x, y, z] = rotate(...at(i / 72));
          if (z < 0) {
            pen = false;
            continue;
          }
          const px = cx + x * r;
          const py = cy - y * r;
          if (pen) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
          pen = true;
        }
        ctx.stroke();
      }

      // Land dots, bucketed by shade so each bucket is one fill.
      const buckets: Path2D[] = Array.from({ length: SHADES }, () => new Path2D());
      const base = Math.max(0.9, r / 205);
      for (let i = 0; i < land.length; i += 3) {
        const [x, y, z] = rotate(land[i], land[i + 1], land[i + 2]);
        if (z <= 0.01) continue;
        const light = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
        const shade = Math.min(SHADES - 1, Math.floor((0.35 * z + 0.65 * light) * SHADES));
        const s = base * (0.55 + 0.45 * Math.sqrt(z));
        const px = cx + x * r;
        const py = cy - y * r;
        buckets[shade].moveTo(px + s, py);
        buckets[shade].arc(px, py, s, 0, Math.PI * 2);
      }
      buckets.forEach((path, i) => {
        ctx.globalAlpha = 0.22 + (i / (SHADES - 1)) * 0.68;
        ctx.fillStyle = "#1f2023";
        ctx.fill(path);
      });
      ctx.globalAlpha = 1;

      // Atmosphere: thin orange rim (logo colour) and a white inner glow.
      const rim = ctx.createRadialGradient(cx, cy, r * 0.97, cx, cy, r * 1.06);
      rim.addColorStop(0, "rgba(255,116,1,0)");
      rim.addColorStop(0.3, "rgba(255,116,1,0.1)");
      rim.addColorStop(1, "rgba(255,116,1,0)");
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.06, 0, Math.PI * 2);
      ctx.fill();

      // Route arcs with a travelling light (alternating direction: routes are two-way).
      arcs.forEach((pts, idx) => {
        if (!pts) return;
        const proj = pts.map((p) => {
          const [x, y, z] = rotate(p[0], p[1], p[2]);
          return [cx + x * r, cy - y * r, z] as const;
        });
        ctx.lineWidth = Math.max(1.3, r / 150);
        ctx.lineCap = "round";
        for (let i = 1; i < proj.length; i++) {
          const a = proj[i - 1];
          const b = proj[i];
          if (a[2] < -0.05 && b[2] < -0.05) continue;
          ctx.strokeStyle = `rgba(240,90,0,${0.3 + Math.max(0, b[2]) * 0.55})`;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        if (reduce) return;
        const cycle = t * 0.26 + idx * 0.29;
        const phase = cycle - Math.floor(cycle);
        const forward = Math.floor(cycle) % 2 === 0;
        const p = proj[Math.floor((forward ? phase : 1 - phase) * (proj.length - 1))];
        if (p[2] > -0.05) {
          const glow = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r / 20);
          glow.addColorStop(0, "rgba(255,157,1,0.95)");
          glow.addColorStop(1, "rgba(255,116,1,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p[0], p[1], r / 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(p[0], p[1], Math.max(1.5, r / 115), 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Markers on the canvas, labels as HTML that follows them.
      const pulse = reduce ? 0.5 : (Math.sin(t * 2.4) + 1) / 2;
      coords.forEach((c, i) => {
        const el = labelRefs.current[i];
        if (!c) return;
        const [x, y, z] = rotate(...toVec(c.lat, c.lon));
        const px = cx + x * r;
        const py = cy - y * r;
        if (el) {
          const shown = z > 0.12;
          el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
          el.style.opacity = shown ? String(Math.min(1, (z - 0.12) * 5)) : "0";
          el.style.pointerEvents = shown ? "auto" : "none";
          el.style.visibility = shown ? "visible" : "hidden";
        }
        if (z <= 0) return;
        const isHome = i === coords.length - 1;
        ctx.fillStyle = `rgba(255,116,1,${0.2 * (1 - pulse)})`;
        ctx.beginPath();
        ctx.arc(px, py, (isHome ? 8 : 6) + pulse * 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isHome ? "#161617" : "#f05a00";
        ctx.beginPath();
        ctx.arc(px, py, isHome ? 4.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // Specular highlight for a glassy finish.
      const spec = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, 0, cx - r * 0.45, cy - r * 0.5, r * 0.85);
      spec.addColorStop(0, "rgba(255,255,255,0.45)");
      spec.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
    };
  }, [placeKey]);

  return (
    <div className={`relative h-full w-full ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Globe dengan rute aktif ke Indonesia. Geser untuk memutar."
        className="block h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      />
      {all.map((p, i) => {
        const side = COORDS[p.code]?.side ?? "right";
        const inner = (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG flags */}
            <img src={`/flags/${p.code.toLowerCase()}.svg`} alt="" width={20} height={15} className="h-3 w-4 rounded-[3px] object-cover ring-1 ring-black/10 sm:h-[15px] sm:w-5" />
            <span>{p.name}</span>
          </>
        );
        const chip = `flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-1.5 pr-2.5 text-[11px] font-semibold sm:gap-2 sm:py-1.5 sm:pl-2 sm:pr-3 sm:text-[13px] shadow-[0_10px_24px_-12px_rgba(22,22,23,0.55)] ring-1 backdrop-blur ${
          side === "left" ? "-translate-x-full -ml-2 sm:-ml-3" : "ml-2 sm:ml-3"
        } -translate-y-1/2`;
        return (
          <div
            key={p.code}
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
            className="invisible absolute left-0 top-0 opacity-0 will-change-transform"
          >
            {p.href ? (
              <Link
                href={p.href}
                aria-label={`Minta beliin dari atau ke ${p.name}`}
                className={`${chip} group bg-white/95 text-ink-900 ring-silver-200 transition-colors duration-300 hover:bg-ink-900 hover:text-white hover:ring-ink-900`}
              >
                {inner}
                <span aria-hidden className="text-brand-600 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-brand-300">
                  →
                </span>
              </Link>
            ) : (
              <span className={`${chip} bg-ink-900 text-white ring-ink-900`}>{inner}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
