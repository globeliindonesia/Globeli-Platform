"use server";

import { revalidatePath } from "next/cache";
import { emailMatchesDomain, getStaffEmailDomain, requireLeader, requireOwner } from "@/lib/auth";
import { isPermission } from "@/lib/permissions";
import { isGender, normalizePhone, portalError } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/*
 * Departments (owner's design, 2026-12-18). The Managing Director creates departments, picks their heads and sets
 * each department's business access. A head asks for new staff in their own department; the Managing Director
 * approves (the account is created) or rejects. Every rule is checked again in the portal_* database functions.
 */

export type FormState = { ok?: boolean; error?: string; message?: string; profileId?: string };
type Fns = Database["public"]["Functions"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function touched() {
  revalidatePath("/admin", "layout");
}

/** Create or update a department: name, description, head and business access of its members. */
export async function saveDepartment(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id") || null;
  const name = text(fd, "name").replace(/\s+/g, " ");
  const description = text(fd, "description");
  const head = text(fd, "head_id") || null;
  const permissions = [...new Set(fd.getAll("permissions").map(String))];
  if (id && !UUID.test(id)) return { error: "Departemen tidak valid." };
  if (head && !UUID.test(head)) return { error: "Kepala departemen tidak valid." };
  if (name.length < 2 || name.length > 60) return { error: "Nama departemen 2–60 karakter." };
  if (description.length > 300) return { error: "Deskripsi maksimal 300 karakter." };
  if (!permissions.every(isPermission)) return { error: "Izin tidak dikenal." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_save_department", {
    p_id: id,
    p_name: name,
    p_description: description,
    p_head: head,
    p_permissions: permissions,
    p_sort_order: null,
  } as unknown as Fns["portal_save_department"]["Args"]);
  if (error) return { error: portalError(error, "Gagal menyimpan departemen.") };
  touched();
  return { ok: true, message: id ? "Departemen diperbarui. Akses anggotanya ikut berubah." : "Departemen dibuat." };
}

export async function deleteDepartment(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Departemen tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_delete_department", { p_id: id });
  if (error) return { error: portalError(error, "Gagal menghapus departemen.") };
  touched();
  return { ok: true, message: "Departemen dihapus. Anggotanya kini tanpa departemen." };
}

/** A department head asks for a new member; the Managing Director approves it in Persetujuan. */
export async function requestAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const staff = await requireLeader();
  if (!staff.headOf) return { error: "Hanya kepala departemen yang mengajukan pegawai baru. Managing Director bisa langsung membuat akun." };
  const fullName = text(fd, "full_name").replace(/\s+/g, " ");
  const email = text(fd, "email").toLowerCase();
  const gender = text(fd, "gender");
  const position = text(fd, "position_name").replace(/\s+/g, " ");
  const joinDate = text(fd, "join_date") || null;
  const birthPlace = text(fd, "birth_place") || null;
  const birthDate = text(fd, "birth_date") || null;
  const phoneRaw = text(fd, "phone");
  const note = text(fd, "note");

  if (fullName.length < 2 || fullName.length > 120) return { error: "Nama lengkap 2–120 karakter." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Format email tidak valid." };
  if (gender && !isGender(gender)) return { error: "Pilih jenis kelamin." };
  if (position.length < 2 || position.length > 60) return { error: "Isi jabatan (2–60 karakter), mis. Marketing Manager." };
  for (const d of [joinDate, birthDate]) if (d && !DATE.test(d)) return { error: "Tanggal tidak valid." };
  if (birthPlace && birthPlace.length > 80) return { error: "Tempat lahir maksimal 80 karakter." };
  if (note.length > 500) return { error: "Catatan maksimal 500 karakter." };
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Nomor HP tidak valid. Contoh: 0812 3456 7890." };
  const domain = await getStaffEmailDomain();
  if (!emailMatchesDomain(email, domain)) return { error: `Gunakan email perusahaan (@${domain}).` };

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_request_account", {
    p_full_name: fullName,
    p_email: email,
    p_gender: gender || null,
    p_position_name: position,
    p_join_date: joinDate,
    p_birth_place: birthPlace,
    p_birth_date: birthDate,
    p_phone: phone,
    p_note: note,
  } as unknown as Fns["portal_request_account"]["Args"]);
  if (error) return { error: portalError(error, "Gagal mengirim pengajuan.") };
  touched();
  return { ok: true, message: "Pengajuan terkirim ke Managing Director. Anda mendapat notifikasi saat diproses." };
}

export async function cancelAccountRequest(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireLeader();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Pengajuan tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_cancel_account_request", { p_id: id });
  if (error) return { error: portalError(error) };
  touched();
  return { ok: true, message: "Pengajuan dibatalkan." };
}

/** Managing Director: approve (creates the account with a generated password) or reject a request for new staff. */
export async function reviewAccountRequest(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  const approve = text(fd, "decision") === "approve";
  const note = text(fd, "note");
  if (!UUID.test(id)) return { error: "Pengajuan tidak valid." };
  if (note.length > 300) return { error: "Catatan maksimal 300 karakter." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_review_account_request", {
    p_id: id,
    p_approve: approve,
    p_note: note,
    p_password: null,
  } as unknown as Fns["portal_review_account_request"]["Args"]);
  if (error) return { error: portalError(error, "Gagal memproses pengajuan.") };
  touched();
  return approve
    ? {
        ok: true,
        message: "Akun dibuat dengan password awal acak. Anda dan kepala departemen bisa melihatnya di halaman akun.",
        profileId: data ?? undefined,
      }
    : { ok: true, message: "Pengajuan ditolak." };
}
