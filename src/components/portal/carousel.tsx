"use client";

/* eslint-disable @next/next/no-img-element -- files come from Supabase Storage (signed URLs) and GIPHY */
import { useCallback, useEffect, useRef, useState } from "react";
import { IChevronLeft, IChevronRight } from "./icons";
import { useMediaUrl, type Attachment } from "./media";

// Frames never get taller than 9:16 or wider than 2:1; the photo inside is shown whole (contain).
const MIN_RATIO = 9 / 16;
const MAX_RATIO = 2;
const clampRatio = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

function knownRatio(item: Attachment): number | null {
  return item.w && item.h ? item.w / item.h : null;
}

function Slide({
  item,
  active,
  onRatio,
  onOpen,
}: {
  item: Attachment;
  active: boolean;
  onRatio: (r: number) => void;
  onOpen: () => void;
}) {
  const src = useMediaUrl(item);
  const video = useRef<HTMLVideoElement>(null);
  const image = useRef<HTMLImageElement>(null);

  // A video that slides out of view stops playing.
  useEffect(() => {
    if (!active) video.current?.pause();
  }, [active]);

  // Media that finished loading before the page was interactive never fires its load event: read its size now.
  useEffect(() => {
    const img = image.current;
    if (img?.complete && img.naturalWidth && img.naturalHeight) onRatio(img.naturalWidth / img.naturalHeight);
    const v = video.current;
    if (v && v.readyState >= 1 && v.videoWidth && v.videoHeight) onRatio(v.videoWidth / v.videoHeight);
  }, [src, onRatio]);

  if (!src) return <span className="absolute inset-0 animate-pulse bg-silver-200" />;

  if (item.kind === "video") {
    return (
      <video
        ref={video}
        src={src}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) onRatio(v.videoWidth / v.videoHeight);
        }}
        className="h-full w-full bg-ink-900 object-contain"
      />
    );
  }

  return (
    <button type="button" onClick={onOpen} className="relative block h-full w-full overflow-hidden" aria-label="Lihat foto">
      {/* Soft blurred copy fills the frame when the photo is narrower or wider than it. */}
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      <img
        ref={image}
        src={src}
        alt={item.name ?? "Foto"}
        loading="lazy"
        draggable={false}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth && img.naturalHeight) onRatio(img.naturalWidth / img.naturalHeight);
        }}
        className="relative h-full w-full object-contain"
      />
      {item.kind === "gif" && (
        <span className="absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">GIF</span>
      )}
    </button>
  );
}

/**
 * Photos, GIFs and videos of a post, one at a time: swipe (touch / trackpad) or use the arrows. The frame takes the
 * shape of the item on screen (portrait, square or landscape, within 9:16 to 2:1) and never grows past 75% of the
 * screen height.
 */
export function MediaCarousel({ items, onOpen }: { items: Attachment[]; onOpen: (index: number) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const [maxHeight, setMaxHeight] = useState(640);
  const [measured, setMeasured] = useState<Record<number, number>>({});

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const update = () => {
      setWidth(el.clientWidth);
      setMaxHeight(Math.round(Math.min(window.innerHeight * 0.75, 760)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const report = useCallback(
    (i: number, r: number) => setMeasured((m) => (m[i] && Math.abs(m[i] - r) < 0.001 ? m : { ...m, [i]: r })),
    [],
  );

  const ratioOf = (i: number) => clampRatio(measured[i] ?? (items[i] ? knownRatio(items[i]) : null) ?? 1);
  const ratio = ratioOf(Math.min(index, items.length - 1));
  const height = width ? Math.min(width / ratio, maxHeight) : undefined;

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(Math.max(0, Math.min(items.length - 1, i)));
  };
  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el) return;
      const target = Math.max(0, Math.min(items.length - 1, i));
      el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" });
    },
    [items.length],
  );

  if (!items.length) return null;
  const many = items.length > 1;

  return (
    <div className="space-y-2">
      <div
        ref={frame}
        className="group/carousel relative overflow-hidden rounded-2xl bg-silver-100 transition-[height] duration-300 ease-out"
        style={height ? { height } : { aspectRatio: ratio }}
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowRight") go(index + 1);
          if (e.key === "ArrowLeft") go(index - 1);
        }}
      >
        <div
          ref={track}
          onScroll={onScroll}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, i) => (
            <div key={item.path ?? item.url ?? i} className="relative h-full w-full shrink-0 snap-center snap-always">
              <Slide
                item={item}
                active={i === index}
                onRatio={(r) => report(i, r)}
                onOpen={() => onOpen(i)}
              />
            </div>
          ))}
        </div>

        {many && (
          <>
            <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
              {index + 1}/{items.length}
            </span>
            {index > 0 && (
              <button
                type="button"
                onClick={() => go(index - 1)}
                className="absolute top-1/2 left-3 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-900 shadow-md opacity-0 transition group-hover/carousel:opacity-100 focus:opacity-100 sm:flex"
                aria-label="Sebelumnya"
              >
                <IChevronLeft className="h-5 w-5" />
              </button>
            )}
            {index < items.length - 1 && (
              <button
                type="button"
                onClick={() => go(index + 1)}
                className="absolute top-1/2 right-3 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-900 shadow-md opacity-0 transition group-hover/carousel:opacity-100 focus:opacity-100 sm:flex"
                aria-label="Berikutnya"
              >
                <IChevronRight className="h-5 w-5" />
              </button>
            )}
          </>
        )}
      </div>

      {many && (
        <div className="flex justify-center gap-1.5" role="tablist" aria-label="Pilih foto atau video">
          {items.map((item, i) => (
            <button
              key={item.path ?? item.url ?? i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`${item.kind === "video" ? "Video" : "Foto"} ${i + 1}`}
              onClick={() => go(i)}
              className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-brand-500" : "w-1.5 bg-silver-300 hover:bg-silver-400"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
