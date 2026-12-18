"use client";

/* eslint-disable @next/next/no-img-element -- files come from Supabase Storage (signed URLs) and GIPHY */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { formatBytes, MAX_UPLOAD_BYTES, PORTAL_MEDIA_BUCKET } from "@/lib/portal/shared";
import { MediaCarousel } from "./carousel";
import { IChevronLeft, IChevronRight, IDownload, IFile, IPlay, IX } from "./icons";
import { usePortal } from "./portal-context";

/** One file in a post, comment, message or story (stored as JSON in the row). */
export type Attachment = {
  kind: "image" | "video" | "file" | "gif";
  path?: string;
  url?: string;
  name?: string;
  size?: number;
  mime?: string;
  w?: number;
  h?: number;
};

type Supabase = ReturnType<typeof usePortal>["supabase"];

export function parseAttachments(value: unknown): Attachment[] {
  return Array.isArray(value) ? (value.filter((a) => a && typeof a === "object" && "kind" in a) as Attachment[]) : [];
}

// Signed URLs ---------------------------------------------------------------------------------------------------
// Private bucket: every file is shown through a 1-hour signed URL, shared by every component on the page.

const urls = new Map<string, { url: string; at: number }>();
/** Paths the server would not sign (deleted, no access, network error): shown as "could not load" with a retry. */
const failed = new Set<string>();
const listeners = new Set<() => void>();
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
const inflight = new Set<string>();
const TTL = 3600;
const FAILED = "\u0000failed";

function notify() {
  for (const l of listeners) l();
}

function requestUrl(supabase: Supabase, path: string) {
  const cached = urls.get(path);
  if ((cached && Date.now() - cached.at < (TTL - 300) * 1000) || inflight.has(path) || failed.has(path)) return;
  queue.add(path);
  if (timer) return;
  timer = setTimeout(async () => {
    const batch = [...queue];
    queue = new Set();
    timer = null;
    batch.forEach((p) => inflight.add(p));
    const { data } = await supabase.storage.from(PORTAL_MEDIA_BUCKET).createSignedUrls(batch, TTL);
    const now = Date.now();
    const signed = new Set<string>();
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        urls.set(item.path, { url: item.signedUrl, at: now });
        signed.add(item.path);
      }
    }
    for (const p of batch) {
      inflight.delete(p);
      if (!signed.has(p) && !urls.has(p)) failed.add(p);
    }
    notify();
  }, 30);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets a path's URL (e.g. a local preview the browser can no longer read) and asks the server for a fresh one. */
export function refreshMediaUrl(supabase: Supabase, path: string) {
  urls.delete(path);
  failed.delete(path);
  notify();
  requestUrl(supabase, path);
}

/** Signed URL of a portal-media path, whether it could not be signed, and a retry. GIPHY attachments carry their own URL. */
export function useMediaState(item: { path?: string; url?: string } | null | undefined): {
  url: string | null;
  failed: boolean;
  retry: () => void;
} {
  const { supabase } = usePortal();
  const path = item?.path;
  useEffect(() => {
    if (path) requestUrl(supabase, path);
  }, [path, supabase]);
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (path ? (urls.get(path)?.url ?? (failed.has(path) ? FAILED : null)) : null),
    () => null,
  );
  const retry = useCallback(() => {
    if (path) refreshMediaUrl(supabase, path);
  }, [path, supabase]);
  if (item?.url) return { url: item.url, failed: false, retry };
  return { url: snapshot === FAILED ? null : snapshot, failed: snapshot === FAILED, retry };
}

/** Signed URL of a portal-media path (null while loading). GIPHY attachments carry their own URL. */
export function useMediaUrl(item: { path?: string; url?: string } | null | undefined): string | null {
  return useMediaState(item).url;
}

/** Puts a freshly uploaded file's local preview in the cache so it shows without a round trip. */
export function primeMediaUrl(path: string, url: string) {
  urls.set(path, { url, at: Date.now() - (TTL - 600) * 1000 });
  failed.delete(path);
  notify();
}

// Upload --------------------------------------------------------------------------------------------------------

type Prepared = { blob: Blob; mime: string; ext: string; w?: number; h?: number };

function extension(name: string, mime: string) {
  const fromName = name.split(".").pop()?.toLowerCase() ?? "";
  if (/^[a-z0-9]{1,8}$/.test(fromName) && fromName !== name.toLowerCase()) return fromName;
  return mime.split("/")[1]?.replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
}

/**
 * Size of an image as the browser shows it (EXIF rotation applied), or null when this browser can't read the file
 * (e.g. HEIC outside Safari). Waits for `load` rather than `decode()`: a full decode of a 50 MP photo can fail on phones.
 */
function readImage(src: string): Promise<{ w: number; h: number; img: HTMLImageElement } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth, h: img.naturalHeight, img } : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Width and height of a video (null if the browser can't read it within a few seconds). */
function readVideoSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (size: { w: number; h: number } | null) => {
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
      resolve(size);
    };
    const timer = setTimeout(() => done(null), 6000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => done(v.videoWidth && v.videoHeight ? { w: v.videoWidth, h: v.videoHeight } : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Redraws a photo at most `maxSide` px on its long side as WebP (JPEG where the browser can't write WebP). */
async function shrinkImage(file: File, maxSide: number): Promise<Prepared | null> {
  const local = URL.createObjectURL(file);
  let bitmap: ImageBitmap | null = null;
  try {
    const shown = await readImage(local);
    if (!shown) return null;
    let source: CanvasImageSource = shown.img;
    let sw = shown.w;
    let sh = shown.h;
    try {
      // Decoding straight to the target size keeps memory low on phones.
      const scale = Math.min(1, maxSide / Math.max(sw, sh));
      bitmap = await createImageBitmap(file, {
        resizeWidth: Math.max(1, Math.round(sw * scale)),
        resizeQuality: "high",
        imageOrientation: "from-image",
      });
      // Use it only if it is oriented like the <img> (some browsers ignore EXIF here).
      if (bitmap.width >= bitmap.height === sw >= sh) {
        source = bitmap;
        sw = bitmap.width;
        sh = bitmap.height;
      }
    } catch {
      // No createImageBitmap with options here: draw the <img> instead.
    }
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const size = { w: canvas.width, h: canvas.height };
    const webp = await canvasBlob(canvas, "image/webp", 0.85);
    // Browsers without a WebP encoder silently return PNG: only keep a real WebP.
    if (webp?.type === "image/webp") return { blob: webp, mime: "image/webp", ext: "webp", ...size };
    const jpeg = await canvasBlob(canvas, "image/jpeg", 0.86);
    return jpeg ? { blob: jpeg, mime: "image/jpeg", ext: "jpg", ...size } : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(local);
  }
}

/**
 * Photos larger than `maxSide` px or 1.5 MB are redrawn as WebP; small ones, GIFs, videos and documents go up as they
 * are. Returns null for a photo this browser can't read.
 */
async function prepare(file: File, maxSide: number): Promise<Prepared | null> {
  const mime = file.type || "application/octet-stream";
  if (/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(mime)) {
    if (!/^image\/hei[cf]$/.test(mime) && file.size < 1.5 * 1024 * 1024) {
      const local = URL.createObjectURL(file);
      const shown = await readImage(local);
      URL.revokeObjectURL(local);
      if (shown && Math.max(shown.w, shown.h) <= maxSide) {
        return { blob: file, mime, ext: extension(file.name, mime), w: shown.w, h: shown.h };
      }
    }
    return shrinkImage(file, maxSide);
  }
  if (mime === "image/gif") {
    const local = URL.createObjectURL(file);
    const shown = await readImage(local);
    URL.revokeObjectURL(local);
    return { blob: file, mime, ext: "gif", ...(shown ? { w: shown.w, h: shown.h } : {}) };
  }
  if (mime.startsWith("video/")) {
    // Kept as it is; the size lets posts show the video in its own shape before it loads.
    const size = await readVideoSize(file);
    return { blob: file, mime, ext: extension(file.name, mime), ...(size ?? {}) };
  }
  return { blob: file, mime, ext: extension(file.name, mime) };
}

export function kindOf(file: File): Attachment["kind"] {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  return "file";
}

export const UNREADABLE_PHOTO = "Foto ini tidak bisa dibaca di perangkat ini. Pilih foto lain (JPG atau PNG).";

/**
 * Uploads to portal-media under `prefix` (feed/<me>/, stories/<me>/, chat/<conversation>/<me>/). `maxSide` caps the
 * long side of photos (default 2048 px); with `imageRequired` a photo the browser can't read is refused instead of
 * being uploaded as it is (stories must always show a picture).
 */
export async function uploadMedia(
  supabase: Supabase,
  prefix: string,
  file: File,
  kind: Attachment["kind"] = kindOf(file),
  options: { maxSide?: number; imageRequired?: boolean } = {},
): Promise<Attachment> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} lebih dari ${formatBytes(MAX_UPLOAD_BYTES)}.`);
  const prepared = await prepare(file, options.maxSide ?? 2048);
  if (!prepared && options.imageRequired) throw new Error(UNREADABLE_PHOTO);
  const original = file.type || "application/octet-stream";
  const { blob, mime, ext, w, h } = prepared ?? { blob: file, mime: original, ext: extension(file.name, original) };
  const path = `${prefix}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await supabase.storage
    .from(PORTAL_MEDIA_BUCKET)
    .upload(path, blob, { contentType: mime, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`${file.name} gagal diunggah.`);
  if (kind === "image" || kind === "gif" || kind === "video") primeMediaUrl(path, URL.createObjectURL(blob));
  return {
    kind,
    path,
    name: file.name.slice(0, 200),
    size: blob.size,
    mime,
    ...(w && h ? { w, h } : {}),
  };
}

export async function removeMedia(supabase: Supabase, items: Attachment[]) {
  const paths = items.map((a) => a.path).filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from(PORTAL_MEDIA_BUCKET).remove(paths);
}

// Display -------------------------------------------------------------------------------------------------------

function MediaImage({
  item,
  className,
  onClick,
  ratio,
}: {
  item: Attachment;
  className?: string;
  onClick?: () => void;
  ratio?: number;
}) {
  const src = useMediaUrl(item);
  return (
    <button
      type="button"
      onClick={onClick}
      style={ratio ? { aspectRatio: ratio } : undefined}
      className={`relative block overflow-hidden bg-silver-100 ${className ?? ""}`}
    >
      {src ? (
        <img src={src} alt={item.name ?? "Foto"} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="absolute inset-0 animate-pulse bg-silver-200" />
      )}
      {item.kind === "gif" && (
        <span className="absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">GIF</span>
      )}
    </button>
  );
}

export function MediaVideo({ item, className = "" }: { item: Attachment; className?: string }) {
  const src = useMediaUrl(item);
  if (!src) return <div className={`aspect-video animate-pulse rounded-2xl bg-silver-200 ${className}`} />;
  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      className={`max-h-[560px] w-full rounded-2xl bg-ink-900 ${className}`}
    />
  );
}

export function FileChip({ item, dark = false }: { item: Attachment; dark?: boolean }) {
  const src = useMediaUrl(item);
  const ext = (item.name?.split(".").pop() ?? "file").slice(0, 4).toUpperCase();
  const download = src ? `${src}${src.includes("?") ? "&" : "?"}download=${encodeURIComponent(item.name ?? "file")}` : undefined;
  return (
    <div
      className={`flex max-w-full items-center gap-3 rounded-2xl px-3 py-2.5 ${
        dark ? "bg-white/10 ring-1 ring-white/15" : "bg-white ring-1 ring-silver-200"
      }`}
    >
      <span className="relative flex h-10 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
        <IFile className="h-5 w-5" />
        <span className="absolute -bottom-1 rounded bg-brand-600 px-1 text-[8px] font-bold text-white">{ext}</span>
      </span>
      <a href={src ?? undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-semibold ${dark ? "text-white" : "text-ink-900"}`}>{item.name ?? "Dokumen"}</span>
        <span className={`block text-xs ${dark ? "text-white/60" : "text-silver-500"}`}>{formatBytes(item.size)}</span>
      </a>
      <a
        href={download}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
          dark ? "text-white hover:bg-white/15" : "text-ink-800 hover:bg-silver-100"
        }`}
        aria-label="Unduh"
      >
        <IDownload className="h-4 w-4" />
      </a>
    </div>
  );
}

/**
 * Posts (default): photos, GIFs and videos in one swipeable carousel whose frame follows each item's shape.
 * `compact` (comments, chat): photos / GIFs in a grid, videos with controls. Documents are chips; click = lightbox.
 */
export function AttachmentGallery({ items, compact = false, dark = false }: { items: Attachment[]; compact?: boolean; dark?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const visual = items.filter((a) => a.kind === "image" || a.kind === "gif");
  const videos = items.filter((a) => a.kind === "video");
  const files = items.filter((a) => a.kind === "file");
  if (items.length === 0) return null;

  if (!compact) {
    const media = items.filter((a) => a.kind !== "file");
    return (
      <div className="space-y-2">
        {media.length > 0 && <MediaCarousel items={media} onOpen={setOpen} />}
        {files.length > 0 && (
          <div className="flex flex-col gap-2">
            {files.map((f, i) => (
              <FileChip key={f.path ?? i} item={f} dark={dark} />
            ))}
          </div>
        )}
        {open !== null && <Lightbox items={media} start={open} onClose={() => setOpen(null)} />}
      </div>
    );
  }

  const shown = visual.slice(0, 4);
  const extra = visual.length - shown.length;
  const single = visual.length === 1 ? visual[0] : null;
  const ratio = single?.w && single?.h ? Math.min(Math.max(single.w / single.h, 0.6), 2) : 4 / 3;

  return (
    <div className="space-y-2">
      {single && (
        <MediaImage
          item={single}
          onClick={() => setOpen(0)}
          ratio={ratio}
          className={`w-full rounded-2xl ${compact ? "max-h-64 max-w-xs" : "max-h-[560px]"}`}
        />
      )}
      {visual.length > 1 && (
        <div className={`grid gap-1 overflow-hidden rounded-2xl ${compact ? "max-w-sm" : ""} grid-cols-2`}>
          {shown.map((a, i) => (
            <div key={a.path ?? a.url ?? i} className={`relative ${visual.length === 3 && i === 0 ? "row-span-2" : ""}`}>
              <MediaImage item={a} onClick={() => setOpen(i)} className="aspect-square h-full w-full" />
              {i === shown.length - 1 && extra > 0 && (
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-bold text-white"
                >
                  +{extra}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {videos.map((v, i) => (
        <MediaVideo key={v.path ?? i} item={v} className={compact ? "max-w-sm" : ""} />
      ))}
      {files.length > 0 && (
        <div className="flex flex-col gap-2">
          {files.map((f, i) => (
            <FileChip key={f.path ?? i} item={f} dark={dark} />
          ))}
        </div>
      )}
      {open !== null && <Lightbox items={visual} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LightboxImage({ item }: { item: Attachment }) {
  const src = useMediaUrl(item);
  if (src && item.kind === "video") {
    return <video src={src} controls autoPlay playsInline className="max-h-[86vh] max-w-[92vw] rounded-lg bg-black shadow-2xl" />;
  }
  return src ? (
    <img src={src} alt={item.name ?? "Foto"} className="max-h-[86vh] max-w-[92vw] rounded-lg object-contain shadow-2xl" />
  ) : (
    <span className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
  );
}

export function Lightbox({ items, start, onClose }: { items: Attachment[]; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const go = useCallback((d: number) => setIndex((i) => (i + d + items.length) % items.length), [items.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [go, onClose]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const item = items[index];
  if (!item) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/95 backdrop-blur"
      onClick={onClose}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const t = e.changedTouches[0];
        touch.current = null;
        if (!start || !t || items.length < 2) return;
        const dx = t.clientX - start.x;
        // A clear sideways swipe changes the photo.
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.5) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="absolute top-4 right-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
        <LightboxDownload item={item} />
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          aria-label="Tutup"
        >
          <IX className="h-5 w-5" />
        </button>
      </div>
      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            className="absolute left-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Sebelumnya"
          >
            <IChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            className="absolute right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Berikutnya"
          >
            <IChevronRight className="h-6 w-6" />
          </button>
          <span className="absolute bottom-5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
            {index + 1} / {items.length}
          </span>
        </>
      )}
      <div onClick={(e) => e.stopPropagation()}>
        <LightboxImage key={item.path ?? item.url ?? index} item={item} />
      </div>
    </div>,
    document.body,
  );
}

function LightboxDownload({ item }: { item: Attachment }) {
  const src = useMediaUrl(item);
  if (!src || !item.path) return null;
  return (
    <a
      href={`${src}&download=${encodeURIComponent(item.name ?? "foto")}`}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
      aria-label="Unduh"
    >
      <IDownload className="h-5 w-5" />
    </a>
  );
}

/** Small preview tile for a file waiting to be sent (composer). */
export function PendingTile({
  file,
  preview,
  busy,
  error,
  onRemove,
}: {
  file: { name: string; kind: Attachment["kind"]; size: number };
  preview: string | null;
  busy: boolean;
  error?: string;
  onRemove: () => void;
}) {
  return (
    <div className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-silver-100 ring-1 ring-silver-200">
      {preview && (file.kind === "image" || file.kind === "gif") ? (
        <img src={preview} alt={file.name} className="h-full w-full object-cover" />
      ) : preview && file.kind === "video" ? (
        <>
          <video src={preview} muted className="h-full w-full object-cover" />
          <IPlay className="absolute inset-0 m-auto h-6 w-6 text-white drop-shadow" />
        </>
      ) : (
        <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
          <IFile className="h-5 w-5 text-brand-600" />
          <span className="line-clamp-2 text-[10px] leading-tight text-ink-800">{file.name}</span>
        </span>
      )}
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center bg-white/60">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-silver-300 border-t-brand-600" />
        </span>
      )}
      {error && <span className="absolute inset-x-0 bottom-0 bg-red-600 px-1 text-center text-[9px] font-semibold text-white">Gagal</span>}
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink-900/80 text-white opacity-90 transition hover:bg-ink-900"
        aria-label="Hapus lampiran"
      >
        <IX className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
