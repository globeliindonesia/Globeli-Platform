"use client";

/* eslint-disable @next/next/no-img-element -- local previews (blob URLs) */
import { useEffect, useRef, useState } from "react";
import { PORTAL_AVATAR_BUCKET } from "@/lib/portal/shared";
import { Avatar } from "./avatar";
import { AvatarCropper } from "./avatar-cropper";
import { Feedback, type FormState } from "./form-ui";
import { ICamera, ITrash } from "./icons";
import { usePortal } from "./portal-context";

/**
 * Profile photo picker: the member positions and zooms the photo in a circle (AvatarCropper), upload to portal-avatars/<profileId>/, then hand the path to `onSave`
 * (pimpinan: applied right away; employees: added to their change request).
 */
export function AvatarPicker({
  person,
  onSave,
  saveLabel = "Simpan foto",
  allowRemove = true,
  note,
}: {
  person: { id: string; name: string; avatar: string | null };
  onSave: (path: string | null) => Promise<FormState>;
  saveLabel?: string;
  allowRemove?: boolean;
  note?: string;
}) {
  const { supabase } = usePortal();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<FormState>({});

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview.url) : undefined), [preview]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setState({});
    if (!file.type.startsWith("image/")) return setState({ error: "Pilih file gambar (JPG, PNG atau WebP)." });
    if (file.size > 20 * 1024 * 1024) return setState({ error: "Gambar maksimal 20 MB." });
    setCropping(file);
  }

  async function save() {
    if (!preview) return;
    setBusy(true);
    const ext = preview.blob.type === "image/webp" ? "webp" : "jpg";
    const path = `${person.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from(PORTAL_AVATAR_BUCKET)
      .upload(path, preview.blob, { contentType: preview.blob.type, cacheControl: "31536000", upsert: false });
    if (error) {
      setBusy(false);
      return setState({ error: "Upload gagal. Periksa koneksi lalu coba lagi." });
    }
    const result = await onSave(path);
    setBusy(false);
    setState(result);
    if (!result.error) setPreview(null);
  }

  async function remove() {
    if (!confirm("Hapus foto profil?")) return;
    setBusy(true);
    const result = await onSave(null);
    setBusy(false);
    setState(result);
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <AvatarCropper
        file={cropping}
        onCancel={() => setCropping(null)}
        onDone={(blob) => {
          setCropping(null);
          setPreview({ url: URL.createObjectURL(blob), blob });
        }}
      />
      <div className="relative">
        {preview ? (
          <img src={preview.url} alt="Pratinjau" className="h-20 w-20 rounded-full object-cover ring-4 ring-brand-100" />
        ) : (
          <Avatar person={person} size="xl" />
        )}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 text-white shadow-lg ring-4 ring-white transition hover:bg-ink-700"
          aria-label="Pilih foto"
        >
          <ICamera className="h-4 w-4" />
        </button>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {preview ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={busy} className="btn-primary">
              {busy ? "Mengunggah…" : saveLabel}
            </button>
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn-secondary">
              Atur ulang
            </button>
            <button type="button" onClick={() => setPreview(null)} disabled={busy} className="btn-secondary">
              Batal
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => input.current?.click()} className="btn-secondary">
              <ICamera className="h-4 w-4" />
              {person.avatar ? "Ganti foto" : "Pilih foto"}
            </button>
            {allowRemove && person.avatar && (
              <button
                type="button"
                onClick={remove}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
              >
                <ITrash className="h-4 w-4" />
                Hapus
              </button>
            )}
          </div>
        )}
        <p className="text-xs text-silver-500">{note ?? "JPG, PNG atau WebP. Geser dan zoom agar wajah pas di lingkaran."}</p>
        <Feedback state={state} />
      </div>
    </div>
  );
}
