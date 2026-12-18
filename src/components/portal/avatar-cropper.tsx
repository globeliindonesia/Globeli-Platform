"use client";

/* eslint-disable @next/next/no-img-element -- local preview of the picked photo (blob URL) */
import { useCallback, useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Modal } from "./modal";

const VIEW = 280; // crop circle, CSS px
const MAX_ZOOM = 5;
const OUT = 512; // stored avatar, px

type Pos = { zoom: number; x: number; y: number };

/**
 * Profile photo cropper: the photo fills a circle; drag to move, pinch / scroll / slider to zoom, then the visible
 * circle is drawn into a square WebP (≤ 512 px). EXIF rotation is applied by the browser when it draws the <img>.
 */
export function AvatarCropper({
  file,
  onCancel,
  onDone,
}: {
  file: File | null;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [pos, setPos] = useState<Pos>({ zoom: 1, x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // Reset for the new photo; the URL is created here because it must be revoked with it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSrc(url);
    setSize(null);
    setError(null);
    setPos({ zoom: 1, x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Smallest scale at which the photo still covers the whole circle.
  const base = size ? VIEW / Math.min(size.w, size.h) : 1;

  const clamp = useCallback(
    (p: Pos): Pos => {
      if (!size) return p;
      const zoom = Math.min(MAX_ZOOM, Math.max(1, p.zoom));
      const s = base * zoom;
      const maxX = (size.w * s - VIEW) / 2;
      const maxY = (size.h * s - VIEW) / 2;
      return { zoom, x: Math.min(maxX, Math.max(-maxX, p.x)), y: Math.min(maxY, Math.max(-maxY, p.y)) };
    },
    [size, base],
  );

  const zoomTo = (zoom: number) => setPos((p) => clamp({ ...p, zoom, x: (p.x * zoom) / p.zoom, y: (p.y * zoom) / p.zoom }));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: pos.zoom };
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo((pinch.current.zoom * dist) / Math.max(1, pinch.current.dist));
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    setPos((p) => clamp({ ...p, x: p.x + dx, y: p.y + dy }));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };
  const onWheel = (e: WheelEvent<HTMLDivElement>) => zoomTo(pos.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));

  async function save() {
    const el = img.current;
    if (!el || !size) return;
    setBusy(true);
    try {
      const s = base * pos.zoom;
      const side = VIEW / s; // source pixels inside the circle
      const sx = size.w / 2 - pos.x / s - side / 2;
      const sy = size.h / 2 - pos.y / s - side / 2;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.max(64, Math.min(OUT, Math.round(side)));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(el, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.88));
      const out =
        blob && blob.type === "image/webp"
          ? blob
          : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (!out) throw new Error("encode");
      onDone(out);
    } catch {
      setError("Foto gagal diproses. Coba foto lain.");
    } finally {
      setBusy(false);
    }
  }

  const s = base * pos.zoom;
  return (
    <Modal
      open={Boolean(file)}
      onClose={onCancel}
      title="Atur foto profil"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Batal
          </button>
          <button type="button" onClick={save} disabled={!size || busy} className="btn-primary">
            {busy ? "Memproses…" : "Pakai foto"}
          </button>
        </div>
      }
    >
      <div className="flex flex-col items-center gap-4 p-5">
        <div
          className="relative touch-none overflow-hidden rounded-[24px] bg-ink-900 select-none"
          style={{ width: VIEW + 40, height: VIEW + 40, cursor: size ? "grab" : "default" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          aria-label="Geser untuk mengatur posisi foto"
        >
          {src && (
            <img
              ref={img}
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setError("Foto ini tidak bisa dibaca di perangkat ini. Pilih foto lain (JPG atau PNG).")}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
              style={
                size
                  ? {
                      width: size.w * s,
                      height: size.h * s,
                      transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
                    }
                  : { opacity: 0 }
              }
            />
          )}
          {/* Darken everything outside the circle. */}
          <span
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white/90"
            style={{ width: VIEW, height: VIEW, boxShadow: "0 0 0 999px rgba(15,17,20,0.62)" }}
          />
          {!size && !error && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            </span>
          )}
        </div>
        <label className="flex w-full items-center gap-3 text-xs font-semibold text-silver-600">
          <span>Zoom</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={pos.zoom}
            onChange={(e) => zoomTo(Number(e.target.value))}
            disabled={!size}
            className="flex-1 accent-[#FF7401]"
            aria-label="Zoom foto"
          />
        </label>
        <p className="text-center text-xs text-silver-500">Geser foto dan atur zoom sampai wajah pas di dalam lingkaran.</p>
        {error && <p className="text-center text-sm font-medium text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
