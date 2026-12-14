"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { setAvatar } from "./actions";

const SIZE = 512;

/** Center-crops to a square and re-encodes as WebP, so uploads stay small (~30–80 KB). */
async function toSquareWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/webp", 0.86),
  );
}

export function AvatarUploader({
  userId,
  avatarUrl,
  initial,
}: {
  userId: string;
  avatarUrl: string | null;
  initial: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const shown = preview ?? avatarUrl;

  async function onFile(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Pilih file gambar (JPG, PNG, atau WebP).");
    if (file.size > 15 * 1024 * 1024) return setError("Ukuran foto maksimal 15 MB.");
    setBusy(true);
    try {
      const blob = await toSquareWebp(file);
      setPreview(URL.createObjectURL(blob));
      const path = `${userId}/${Date.now().toString(36)}.webp`;
      const { error: upErr } = await createClient()
        .storage.from("avatars")
        .upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (upErr) throw upErr;
      const res = await setAvatar(path);
      if (res.error) throw new Error(res.error);
      startTransition(() => router.refresh());
    } catch (e) {
      console.error(e);
      setPreview(null);
      setError("Foto belum berhasil diunggah. Silakan coba lagi.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function onRemove() {
    setBusy(true);
    const res = await setAvatar(null);
    setBusy(false);
    if (res.error) return setError(res.error);
    setPreview(null);
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-full ring-4 ring-white shadow-[0_20px_40px_-18px_rgba(22,22,23,0.55)]"
        aria-label="Ganti foto profil"
      >
        {shown ? (
          <Image src={shown} alt="" fill unoptimized sizes="96px" className="object-cover" />
        ) : (
          <span className="bg-brand-gradient font-display flex h-full w-full items-center justify-center text-4xl font-bold text-white">
            {initial}
          </span>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-ink-900/55 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
          {busy ? "Mengunggah…" : "Ganti"}
        </span>
        {busy && <span className="absolute inset-0 animate-pulse bg-white/40" />}
      </button>
      <div>
        <p className="font-semibold text-ink-900">Foto profil</p>
        <p className="text-sm text-silver-600">JPG, PNG, atau WebP. Otomatis dipotong persegi.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn-secondary">
            {busy ? "Mengunggah…" : "Unggah foto"}
          </button>
          {shown && (
            <button type="button" disabled={busy} onClick={onRemove} className="rounded-full px-4 py-2 text-sm font-semibold text-silver-600 transition hover:bg-silver-100 hover:text-ink-900">
              Hapus
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
    </div>
  );
}
