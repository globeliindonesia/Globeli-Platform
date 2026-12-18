"use client";

import { useState } from "react";
import { AvatarPicker } from "@/components/portal/avatar-picker";
import { Feedback, Field, useFormAction } from "@/components/portal/form-ui";
import { IEye, IEyeOff } from "@/components/portal/icons";
import { formatPhone } from "@/lib/portal/shared";
import { cancelProfileChange, changeMyPassword, requestAvatarChange, requestProfileChange } from "./actions";

export type ProfileValues = {
  full_name: string;
  gender: string;
  email: string;
  birth_place: string;
  birth_date: string;
  phone: string;
  bio: string;
};

export function ProfileForm({ values, isOwner }: { values: ProfileValues; isOwner: boolean }) {
  const { state, pending, onSubmit } = useFormAction(requestProfileChange);
  const [bio, setBio] = useState(values.bio);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama lengkap" hint="Nama asli sesuai KTP." className="sm:col-span-2">
          <input name="full_name" defaultValue={values.full_name} maxLength={120} className="input" required />
        </Field>
        <Field label="Jenis kelamin">
          <select name="gender" defaultValue={values.gender} className="input">
            <option value="">Belum diisi</option>
            <option value="male">Laki-laki</option>
            <option value="female">Perempuan</option>
          </select>
        </Field>
        <Field label="Email perusahaan" hint={isOwner ? "Dipakai untuk login." : "Dipakai untuk login. Diganti setelah disetujui."}>
          <input name="email" type="email" defaultValue={values.email} maxLength={200} className="input" required />
        </Field>
        <Field label="Tempat lahir" optional>
          <input name="birth_place" defaultValue={values.birth_place} maxLength={80} className="input" placeholder="Jakarta" />
        </Field>
        <Field label="Tanggal lahir" optional>
          <input name="birth_date" type="date" defaultValue={values.birth_date} className="input" />
        </Field>
        <Field label="No. HP" optional className="sm:col-span-2">
          <input
            name="phone"
            type="tel"
            defaultValue={values.phone ? formatPhone(values.phone) : ""}
            maxLength={20}
            className="input"
            placeholder="0812 3456 7890"
          />
        </Field>
        <Field label="Bio" optional hint={`${bio.length}/300`} className="sm:col-span-2">
          <textarea
            name="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={300}
            rows={3}
            className="input resize-none"
            placeholder="Ceritakan sedikit tentang Anda dan pekerjaan Anda."
          />
        </Field>
        {!isOwner && (
          <Field label="Catatan untuk pimpinan" optional className="sm:col-span-2">
            <input name="note" maxLength={300} className="input" placeholder="mis. Salah ketik nama belakang" />
          </Field>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Mengirim…" : isOwner ? "Simpan profil" : "Ajukan perubahan"}
        </button>
        {!state.ok && !state.error && !isOwner && (
          <span className="text-xs text-silver-500">Perubahan tampil setelah disetujui Managing Director atau kepala departemen.</span>
        )}
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function MyAvatar({ person, isOwner }: { person: { id: string; name: string; avatar: string | null }; isOwner: boolean }) {
  return (
    <AvatarPicker
      person={person}
      onSave={requestAvatarChange}
      saveLabel={isOwner ? "Simpan foto" : "Ajukan foto"}
      note={isOwner ? "JPG, PNG atau WebP. Dipotong persegi otomatis." : "Foto baru tampil setelah disetujui Managing Director atau kepala departemen."}
    />
  );
}

export function CancelRequestButton({ id }: { id: string }) {
  const { state, pending, run } = useFormAction(cancelProfileChange);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Batalkan pengajuan ini?")) return;
          const fd = new FormData();
          fd.set("id", id);
          run(fd);
        }}
        className="btn-secondary"
      >
        {pending ? "…" : "Batalkan pengajuan"}
      </button>
      <Feedback state={state} />
    </span>
  );
}

function SecretInput({ name, label, autoComplete }: { name: string; label: string; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label}>
      <div className="relative">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          maxLength={72}
          className="input pr-11"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-silver-500 hover:text-ink-900"
          aria-label={visible ? "Sembunyikan" : "Tampilkan"}
        >
          {visible ? <IEyeOff className="h-4 w-4" /> : <IEye className="h-4 w-4" />}
        </button>
      </div>
    </Field>
  );
}

export function PasswordForm() {
  const [key, setKey] = useState(0);
  const { state, pending, onSubmit } = useFormAction(async (prev, fd) => {
    const r = await changeMyPassword(prev, fd);
    if (r.ok) setKey((k) => k + 1);
    return r;
  });
  return (
    <form key={key} onSubmit={onSubmit} className="space-y-3">
      <SecretInput name="current" label="Password saat ini" autoComplete="current-password" />
      <SecretInput name="password" label="Password baru" autoComplete="new-password" />
      <SecretInput name="confirm" label="Ulangi password baru" autoComplete="new-password" />
      <p className="hint">Minimal 8 karakter. Setelah diganti, pimpinan tidak bisa melihat password Anda lagi.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "…" : "Ganti password"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
