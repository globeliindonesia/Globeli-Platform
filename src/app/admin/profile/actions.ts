"use server";

import { revalidatePath } from "next/cache";
import { requireLeader, requireStaff } from "@/lib/auth";
import { isGender, normalizePhone, portalError } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function done(isOwner: boolean, requestId: string | null): FormState {
  revalidatePath("/admin", "layout");
  return isOwner || !requestId
    ? { ok: true, message: "Profil diperbarui." }
    : { ok: true, message: "Pengajuan terkirim. Perubahan tampil setelah disetujui Managing Director atau kepala departemen." };
}

/** Employees file a change request (merged into their pending one); founder / co-founders save directly. */
export async function requestProfileChange(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireStaff();
  const fullName = text(fd, "full_name").replace(/\s+/g, " ");
  const genderRaw = text(fd, "gender");
  const email = text(fd, "email").toLowerCase();
  const birthPlace = text(fd, "birth_place");
  const birthDate = text(fd, "birth_date");
  const phoneRaw = text(fd, "phone");
  const bio = text(fd, "bio");
  const note = text(fd, "note");

  if (fullName.length < 2 || fullName.length > 120) return { error: "Nama lengkap 2–120 karakter." };
  if (genderRaw && !isGender(genderRaw)) return { error: "Pilih jenis kelamin." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Format email tidak valid." };
  if (birthPlace.length > 80) return { error: "Tempat lahir maksimal 80 karakter." };
  if (birthDate && !DATE.test(birthDate)) return { error: "Tanggal lahir tidak valid." };
  if (bio.length > 300) return { error: "Bio maksimal 300 karakter." };
  if (note.length > 300) return { error: "Catatan maksimal 300 karakter." };
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Nomor HP tidak valid. Contoh: 0812 3456 7890." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_request_profile_change", {
    p_changes: { full_name: fullName, gender: genderRaw, email, birth_place: birthPlace, birth_date: birthDate, phone: phone ?? "", bio },
    p_note: note,
  });
  if (error) return { error: error.message === "no_changes" ? "Belum ada yang diubah." : portalError(error) };
  return done(me.isOwner, data);
}

/** New photo (already uploaded to portal-avatars/<my id>/) or removal, through the same approval flow. */
export async function requestAvatarChange(path: string | null): Promise<FormState> {
  const me = await requireStaff();
  if (path !== null && !new RegExp(`^${me.id}/[A-Za-z0-9_-]{1,80}\\.(webp|jpg|jpeg|png)$`).test(path)) {
    return { error: "Foto tidak valid." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_request_profile_change", {
    p_changes: { avatar_path: path ?? "" },
    p_note: "",
  });
  if (error) return { error: error.message === "no_changes" ? "Foto masih sama." : portalError(error) };
  if (me.isOwner || !data) {
    revalidatePath("/admin", "layout");
    return { ok: true, message: path ? "Foto profil diganti." : "Foto profil dihapus." };
  }
  return done(false, data);
}

export async function cancelProfileChange(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Pengajuan tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_cancel_profile_change", { p_request: id });
  if (error) return { error: portalError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Pengajuan dibatalkan." };
}

export async function changeMyPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!current) return { error: "Isi password saat ini." };
  if (next.length < 8 || next.length > 72) return { error: "Password baru 8–72 karakter." };
  if (next !== confirm) return { error: "Konfirmasi password tidak sama." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_change_my_password", { p_current: current, p_new: next });
  if (error) return { error: portalError(error, "Gagal mengganti password.") };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Password diganti. Pakai password baru saat masuk berikutnya." };
}

/** Managing Director or the head of the employee's department: approve or reject a request. */
export async function reviewProfileChange(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireLeader();
  const id = text(fd, "id");
  const approve = text(fd, "decision") === "approve";
  const note = text(fd, "note");
  if (!UUID.test(id)) return { error: "Pengajuan tidak valid." };
  if (note.length > 300) return { error: "Catatan maksimal 300 karakter." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_review_profile_change", { p_request: id, p_approve: approve, p_note: note });
  if (error) return { error: portalError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: approve ? "Disetujui. Profil sudah diperbarui." : "Ditolak." };
}
