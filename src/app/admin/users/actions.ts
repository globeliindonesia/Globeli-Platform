"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emailMatchesDomain, getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { isPermission, type Permission } from "@/lib/permissions";
import { isGender, normalizePhone, portalError } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import type { Database, Gender } from "@/types/database";

/*
 * Akun & akses (founder and co-founders). Every write goes through the portal_* database functions, which check
 * again who may manage whom (a co-founder can't touch the founder; only the founder sets ranks).
 */

export type FormState = { ok?: boolean; error?: string; message?: string };
type Fns = Database["public"]["Functions"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function revalidatePortal() {
  revalidatePath("/admin", "layout");
}

type AccountFields = {
  email: string;
  username: string;
  fullName: string;
  employeeCode: string | null;
  positionId: string | null;
  roleId: string | null;
  permissions: Permission[] | null;
  joinDate: string | null;
  birthPlace: string | null;
  birthDate: string | null;
  phone: string | null;
  bio: string | null;
  gender: Gender | null;
};

/** Reads and checks the fields shared by "Tambah akun" and "Simpan". */
function readAccount(fd: FormData): AccountFields | { error: string } {
  const email = text(fd, "email").toLowerCase();
  const username = text(fd, "username").toLowerCase().replace(/^@/, "");
  const fullName = text(fd, "full_name").replace(/\s+/g, " ");
  const employeeCode = text(fd, "employee_code").toUpperCase() || null;
  const positionId = text(fd, "position_id") || null;
  const access = text(fd, "access");
  const roleId = text(fd, "role_id") || null;
  const permissions = [...new Set(fd.getAll("permissions").map(String))];
  const joinDate = text(fd, "join_date") || null;
  const birthPlace = text(fd, "birth_place") || null;
  const birthDate = text(fd, "birth_date") || null;
  const phoneRaw = text(fd, "phone");
  const bio = text(fd, "bio") || null;
  const gender = text(fd, "gender");

  if (fullName.length < 2 || fullName.length > 120) return { error: "Nama lengkap 2–120 karakter." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Format email tidak valid." };
  // Optional: the worker ID is the main sign-in; "" = no username (stored as null).
  if (username && !/^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/.test(username)) {
    return { error: "Username 3–30 karakter: huruf kecil, angka, titik atau garis bawah (tidak di awal/akhir)." };
  }
  if (employeeCode && !/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(employeeCode)) {
    return { error: "ID pegawai: huruf besar, angka dan tanda minus (2–20 karakter)." };
  }
  if (gender && !isGender(gender)) return { error: "Pilih jenis kelamin." };
  if (positionId && !UUID.test(positionId)) return { error: "Jabatan tidak valid." };
  if (roleId && !UUID.test(roleId)) return { error: "Role tidak valid." };
  if (access === "custom" && !permissions.every(isPermission)) return { error: "Izin tidak dikenal." };
  for (const d of [joinDate, birthDate]) if (d && !DATE.test(d)) return { error: "Tanggal tidak valid." };
  if (birthPlace && birthPlace.length > 80) return { error: "Tempat lahir maksimal 80 karakter." };
  if (bio && bio.length > 300) return { error: "Bio maksimal 300 karakter." };
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Nomor HP tidak valid. Contoh: 0812 3456 7890." };

  return {
    email,
    username,
    fullName,
    employeeCode,
    positionId,
    roleId: access === "custom" ? null : roleId,
    permissions: access === "custom" ? (permissions as Permission[]) : null,
    joinDate,
    birthPlace,
    birthDate,
    phone,
    bio,
    gender: isGender(gender) ? gender : null,
  };
}

async function checkDomain(email: string, isPimpinan: boolean): Promise<string | null> {
  if (isPimpinan) return null;
  const domain = await getStaffEmailDomain();
  return emailMatchesDomain(email, domain) ? null : `Gunakan email perusahaan (@${domain}).`;
}

/** Tambah akun: sign-in details, profile, position and access. Opens the new account's page. */
export async function createAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  const fields = readAccount(fd);
  if ("error" in fields) return fields;
  const rank = text(fd, "rank") === "cofounder" ? "cofounder" : "staff";
  if (rank === "cofounder" && !me.isFounder) return { error: "Hanya Founder yang bisa membuat akun Co-Founder." };
  const password = String(fd.get("password") ?? "");
  if (password.length < 6 || password.length > 72) return { error: "Password 6–72 karakter." };
  const domainError = await checkDomain(fields.email, rank !== "staff");
  if (domainError) return { error: domainError };

  const supabase = await createClient();
  const args = {
    p_email: fields.email,
    p_username: fields.username,
    p_password: password,
    p_full_name: fields.fullName,
    p_rank: rank,
    p_position_id: fields.positionId,
    p_staff_role_id: rank === "staff" ? fields.roleId : null,
    p_permissions_override: rank === "staff" ? fields.permissions : null,
    p_employee_code: fields.employeeCode,
    p_join_date: fields.joinDate,
    p_birth_place: fields.birthPlace,
    p_birth_date: fields.birthDate,
    p_phone: fields.phone,
    p_gender: fields.gender,
  } as Fns["portal_create_account"]["Args"];
  const { data: id, error } = await supabase.rpc("portal_create_account", args);
  if (error || !id) {
    if (!error?.message || !/^[a-z_]+$/.test(error.message)) console.error("portal_create_account failed", error?.message);
    return { error: portalError(error, "Gagal membuat akun. Coba lagi.") };
  }
  revalidatePortal();
  redirect(`/admin/users/${id}?baru=1`);
}

/** Simpan: every field of an account (rank, password, photo and status have their own actions). */
export async function saveAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  const fields = readAccount(fd);
  if ("error" in fields) return fields;

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("rank, staff_role_id, permissions_override")
    .eq("id", id)
    .maybeSingle();
  if (!target) return { error: "Akun tidak ditemukan." };
  const pimpinan = target.rank !== "staff";
  const domainError = await checkDomain(fields.email, pimpinan);
  if (domainError) return { error: domainError };

  const args = {
    p_id: id,
    p_email: fields.email,
    p_username: fields.username,
    p_full_name: fields.fullName,
    p_employee_code: fields.employeeCode,
    p_position_id: fields.positionId,
    // Pimpinan have every permission; keep their stored role for the day they become staff again.
    p_staff_role_id: pimpinan ? target.staff_role_id : fields.roleId,
    p_permissions_override: pimpinan ? target.permissions_override : fields.permissions,
    p_join_date: fields.joinDate,
    p_birth_place: fields.birthPlace,
    p_birth_date: fields.birthDate,
    p_phone: fields.phone,
    p_bio: fields.bio,
    p_gender: fields.gender,
  } as Fns["portal_save_account"]["Args"];
  const { error } = await supabase.rpc("portal_save_account", args);
  if (error) return { error: portalError(error) };
  revalidatePortal();
  return { ok: true, message: "Tersimpan." };
}

/** Founder only: Co-Founder ⇄ Pegawai. */
export async function setRank(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  if (!me.isFounder) return { error: "Hanya Founder yang bisa mengatur pangkat." };
  const id = text(fd, "id");
  const rank = text(fd, "rank");
  if (!UUID.test(id) || (rank !== "cofounder" && rank !== "staff")) return { error: "Pilihan tidak valid." };
  if (id === me.id) return { error: "Anda tidak bisa mengubah pangkat sendiri." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_rank", { p_id: id, p_rank: rank });
  if (error) return { error: portalError(error) };
  revalidatePortal();
  return {
    ok: true,
    message: rank === "cofounder" ? "Sekarang Co-Founder: semua akses dan bisa mengelola akun." : "Sekarang pegawai. Atur aksesnya.",
  };
}

/** New password from pimpinan; the account is signed out everywhere. */
export async function resetAccountPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  const id = text(fd, "id");
  const password = String(fd.get("password") ?? "");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (id === me.id) return { error: "Ganti password Anda sendiri di Profil saya." };
  if (password.length < 6 || password.length > 72) return { error: "Password 6–72 karakter." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_password", { p_id: id, p_password: password });
  if (error) return { error: portalError(error) };
  revalidatePortal();
  return { ok: true, message: "Password diganti dan akun ini dikeluarkan dari semua perangkat." };
}

/** The password pimpinan assigned (null once the employee picked their own). */
export async function revealPassword(id: string): Promise<{ password?: string | null; error?: string }> {
  await requireOwner();
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_assigned_password", { p_id: id });
  if (error) return { error: portalError(error, "Gagal membuka password.") };
  return { password: data ?? null };
}

export async function setActive(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  const id = text(fd, "id");
  const active = text(fd, "active") === "1";
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (id === me.id) return { error: "Anda tidak bisa menonaktifkan akun sendiri." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_active", { p_id: id, p_active: active });
  if (error) return { error: portalError(error) };
  revalidatePortal();
  return { ok: true, message: active ? "Akun aktif lagi." : "Akun dinonaktifkan dan dikeluarkan dari semua perangkat." };
}

export async function deleteAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (id === me.id) return { error: "Anda tidak bisa menghapus akun sendiri." };
  if (text(fd, "confirm").toLowerCase() !== "hapus") return { error: 'Ketik "hapus" untuk konfirmasi.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_delete_account", { p_id: id });
  if (error) return { error: portalError(error, "Gagal menghapus akun.") };
  revalidatePortal();
  redirect("/admin/users?dihapus=1");
}

/** Pimpinan set (or remove) someone's photo; the file is already uploaded to portal-avatars/<id>/. */
export async function setAccountAvatar(id: string, path: string | null): Promise<FormState> {
  await requireOwner();
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (path !== null && !new RegExp(`^${id}/[A-Za-z0-9_-]{1,80}\\.(webp|jpg|jpeg|png)$`).test(path)) {
    return { error: "Foto tidak valid." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_avatar", { p_id: id, p_path: path as string });
  if (error) return { error: portalError(error) };
  revalidatePortal();
  return { ok: true, message: path ? "Foto profil diganti." : "Foto profil dihapus." };
}

// Positions (jabatan) ------------------------------------------------------------------------------------------

export async function savePosition(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  const name = text(fd, "name").replace(/\s+/g, " ");
  const description = text(fd, "description");
  if (id && !UUID.test(id)) return { error: "Jabatan tidak valid." };
  if (name.length < 2 || name.length > 60) return { error: "Nama jabatan 2–60 karakter." };
  if (description.length > 300) return { error: "Deskripsi maksimal 300 karakter." };

  const supabase = await createClient();
  let error;
  if (id) {
    ({ error } = await supabase.from("positions").update({ name, description: description || null }).eq("id", id));
  } else {
    const { data: last } = await supabase
      .from("positions")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    ({ error } = await supabase
      .from("positions")
      .insert({ name, description: description || null, sort_order: (last?.sort_order ?? 0) + 10 }));
  }
  if (error) {
    if (error.code === "23505") return { error: "Nama jabatan sudah ada." };
    console.error("savePosition failed", error.message);
    return { error: "Gagal menyimpan jabatan." };
  }
  revalidatePortal();
  return { ok: true, message: id ? "Jabatan diperbarui." : "Jabatan ditambahkan." };
}

export async function movePosition(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  const dir = text(fd, "dir") === "up" ? -1 : 1;
  if (!UUID.test(id)) return { error: "Jabatan tidak valid." };
  const supabase = await createClient();
  const { data: list } = await supabase.from("positions").select("id, sort_order").order("sort_order").order("name");
  const rows = list ?? [];
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return {};
  // Renumber in steps of 10 so equal sort orders can't get stuck.
  [rows[i], rows[j]] = [rows[j], rows[i]];
  const updates = rows
    .map((r, n) => ({ id: r.id, sort_order: (n + 1) * 10, before: r.sort_order }))
    .filter((r) => r.sort_order !== r.before);
  for (const u of updates) {
    const { error } = await supabase.from("positions").update({ sort_order: u.sort_order }).eq("id", u.id);
    if (error) return { error: "Gagal mengubah urutan." };
  }
  revalidatePortal();
  return { ok: true };
}

export async function deletePosition(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Jabatan tidak valid." };
  const supabase = await createClient();
  const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("position_id", id);
  if (count) return { error: `Masih dipakai ${count} akun. Pindahkan mereka ke jabatan lain dulu.` };
  const { error } = await supabase.from("positions").delete().eq("id", id);
  if (error) {
    console.error("deletePosition failed", error.message);
    return { error: "Gagal menghapus jabatan." };
  }
  revalidatePortal();
  return { ok: true, message: "Jabatan dihapus." };
}

// Roles (sets of business permissions) --------------------------------------------------------------------------

export async function saveRole(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  const name = text(fd, "name");
  const description = text(fd, "description");
  const permissions = [...new Set(fd.getAll("permissions").map(String))];
  if (id && !UUID.test(id)) return { error: "Role tidak valid." };
  if (name.length < 2 || name.length > 60) return { error: "Nama role 2–60 karakter." };
  if (description.length > 300) return { error: "Deskripsi maksimal 300 karakter." };
  if (!permissions.every(isPermission)) return { error: "Izin tidak dikenal." };

  const supabase = await createClient();
  const row = { name, description: description || null, permissions };
  const { error } = id
    ? await supabase.from("staff_roles").update(row).eq("id", id)
    : await supabase.from("staff_roles").insert(row);
  if (error) {
    if (error.code === "23505") return { error: "Nama role sudah dipakai." };
    console.error("saveRole failed", error.message);
    return { error: "Gagal menyimpan role." };
  }
  revalidatePortal();
  return { ok: true, message: id ? "Role diperbarui. Berlaku langsung untuk semua pegawai dengan role ini." : "Role dibuat." };
}

export async function deleteRole(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Role tidak valid." };
  const supabase = await createClient();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("staff_role_id", id)
    .eq("rank", "staff");
  if (count) return { error: `Masih dipakai ${count} pegawai. Pindahkan mereka ke role lain dulu.` };
  // Pimpinan may still point at it (kept for a later demotion): the foreign key clears that.
  const { error } = await supabase.from("staff_roles").delete().eq("id", id);
  if (error) {
    console.error("deleteRole failed", error.message);
    return { error: "Gagal menghapus role." };
  }
  revalidatePortal();
  return { ok: true, message: "Role dihapus." };
}

/** Company email domain for employee accounts; empty = any email. Founder and co-founders are exempt. */
export async function saveEmailDomain(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const domain = text(fd, "domain").toLowerCase().replace(/^@/, "");
  if (domain && (!DOMAIN.test(domain) || domain.length > 100)) return { error: "Contoh domain: borderlink.id" };

  const supabase = await createClient();
  if (domain) {
    const { data: staff } = await supabase.from("profiles").select("email, rank, is_active").eq("rank", "staff");
    const outside = (staff ?? []).filter((s) => s.is_active && !emailMatchesDomain(s.email, domain));
    if (outside.length > 0 && fd.get("confirm") !== "1") {
      return {
        error: `${outside.length} pegawai memakai email di luar @${domain} dan tidak akan bisa masuk: ${outside
          .map((s) => s.email)
          .join(", ")}. Centang konfirmasi untuk tetap menyimpan.`,
      };
    }
  }
  const { error } = await supabase.from("access_settings").update({ staff_email_domain: domain || null }).eq("id", 1);
  if (error) {
    console.error("saveEmailDomain failed", error.message);
    return { error: "Gagal menyimpan." };
  }
  revalidatePortal();
  return {
    ok: true,
    message: domain ? `Hanya email @${domain} yang bisa masuk (Founder dan Co-Founder dikecualikan).` : "Semua email boleh.",
  };
}
