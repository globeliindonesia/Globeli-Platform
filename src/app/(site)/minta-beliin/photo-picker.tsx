"use client";

import { useEffect, useRef, useState } from "react";
import { IconClose, IconPlus } from "@/components/site/icons";
import { createClient } from "@/lib/supabase/client";
import { MAX_PHOTOS } from "./constants";

export type Photo = { path: string; preview: string };

const MAX_SIDE = 1600;

/** Downscale to max 1600px and re-encode as WebP, so a phone photo becomes ~150–400 KB. */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/webp", 0.82),
  );
}

const rand = () => Math.random().toString(36).slice(2, 10).padEnd(4, "0");

/**
 * Uploads item photos straight to the private bucket "request-photos" under
 * `<folder>/<item>-<n>-<random>.webp`. Works for guests too (insert-only policy).
 */
export function PhotoPicker({
  folder,
  itemKey,
  photos,
  onChange,
  invalid = false,
}: {
  folder: string;
  itemKey: number;
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  invalid?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(photos.length);
  const room = MAX_PHOTOS - photos.length - busy;

  async function onFiles(files: FileList) {
    setError(null);
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) return setError("Pilih file gambar (JPG, PNG, atau WebP).");
    const take = list.slice(0, Math.max(0, room));
    if (list.length > take.length) setError(`Maksimal ${MAX_PHOTOS} foto per barang.`);
    setBusy((b) => b + take.length);

    const supabase = createClient();
    const added: Photo[] = [];
    for (const file of take) {
      try {
        if (file.size > 25 * 1024 * 1024) throw new Error("too big");
        const blob = await compress(file);
        const n = (seq.current = (seq.current + 1) % 100);
        const path = `${folder}/${itemKey % 100}-${n}-${rand()}.webp`;
        const { error: upErr } = await supabase.storage
          .from("request-photos")
          .upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (upErr) throw upErr;
        added.push({ path, preview: URL.createObjectURL(blob) });
      } catch (e) {
        console.error(e);
        setError("Sebagian foto gagal diunggah. Coba lagi.");
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (added.length) onChange([...photosRef.current, ...added]);
  }

  // Latest photos for the async callback above.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  return (
    <div>
      <div className={`grid grid-cols-3 gap-2.5 sm:grid-cols-5 ${invalid ? "rounded-2xl ring-2 ring-red-300 ring-offset-2" : ""}`}>
        {photos.map((p, i) => (
          <div key={p.path} className="group relative aspect-square overflow-hidden rounded-2xl bg-silver-100 ring-1 ring-silver-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-ink-900/80 px-2 py-0.5 text-[10px] font-bold text-white">Utama</span>
            )}
            <button
              type="button"
              onClick={() => onChange(photos.filter((x) => x.path !== p.path))}
              aria-label={`Hapus foto ${i + 1}`}
              className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-ink-800 shadow transition hover:bg-white"
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`busy-${i}`} className="aspect-square animate-pulse rounded-2xl bg-silver-200" />
        ))}
        {room > 0 && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-silver-300 bg-white text-silver-600 transition duration-500 ease-premium hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700"
          >
            <IconPlus className="h-5 w-5" />
            <span className="text-[11px] font-semibold">{photos.length === 0 ? "Tambah foto" : `${photos.length}/${MAX_PHOTOS}`}</span>
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
