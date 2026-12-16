"use server";

import { revalidatePath } from "next/cache";
import { emailMatchesDomain, getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { isPermission } from "@/lib/permissions";
import { createStaffLogin, deleteStaffLogin, setStaffPassword } from "@/lib/staff-accounts";
import { createClient } from "@/lib/supabase/server";

export type StaffFormState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function checkPassword(password: string): string | null {
  if (password.length < 10 || password.length > 72) return "Password 10–72 karakter.";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return "Password harus berisi huruf dan angka.";
  return null;
}

async function roleExists(roleId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_roles").select("id").eq("id", roleId).maybeSingle();
  return Boolean(data);
}

function revalidateStaff() {
  revalidatePath("/admin", "layout");
}

/** Creates a CMS login (email + temporary password) with a role. */
export async function createStaff(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  await requireOwner();
  const email = text(fd, "email").toLowerCase();
  const fullName = text(fd, "full_name");
  const password = String(fd.get("password") ?? "");
  const roleId = text(fd, "role_id");
  if (!EMAIL.test(email) || email.length > 200) return { error: "Email tidak valid." };
  if (fullName.length < 2 || fullName.length > 120) return { error: "Nama 2–120 karakter." };
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };
  if (!UUID.test(roleId) || !(await roleExists(roleId))) return { error: "Pilih role." };
  const domain = await getStaffEmailDomain();
  if (!emailMatchesDomain(email, domain)) return { error: `Gunakan email perusahaan (@${domain}).` };

  const created = await createStaffLogin({ email, password, fullName });
  if ("error" in created) return { error: created.error };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ staff_role_id: roleId, full_name: fullName }).eq("id", created.id);
  if (error) {
    console.error("createStaff role update failed", error.message);
    return { error: "Akun dibuat, tetapi role gagal disimpan. Atur role-nya di daftar staf." };
  }
  revalidateStaff();
  return { ok: true, message: `Akun ${email} dibuat. Kirim email dan password sementara ke orangnya.` };
}

/** Role (or no access) and display name of a staff member. */
export async function updateStaff(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  await requireOwner();
  const id = text(fd, "id");
  const roleId = text(fd, "role_id");
  const fullName = text(fd, "full_name");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (roleId && (!UUID.test(roleId) || !(await roleExists(roleId)))) return { error: "Role tidak ditemukan." };
  if (fullName.length < 2 || fullName.length > 120) return { error: "Nama 2–120 karakter." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ staff_role_id: roleId || null, full_name: fullName })
    .eq("id", id);
  if (error) {
    console.error("updateStaff failed", error.message);
    return { error: "Gagal menyimpan." };
  }
  revalidateStaff();
  return { ok: true, message: roleId ? "Tersimpan." : "Tersimpan. Akun ini tidak bisa membuka CMS sampai diberi role." };
}

/** Grant or remove master status. The database keeps at least one master. */
export async function setOwner(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  await requireOwner();
  const id = text(fd, "id");
  const makeOwner = text(fd, "owner") === "1";
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ is_owner: makeOwner }).eq("id", id);
  if (error) {
    if (error.message.includes("last_owner")) return { error: "Harus ada minimal satu akun master." };
    console.error("setOwner failed", error.message);
    return { error: "Gagal menyimpan." };
  }
  revalidateStaff();
  return { ok: true, message: makeOwner ? "Sekarang akun master." : "Status master dicabut." };
}

export async function resetPassword(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  const owner = await requireOwner();
  const id = text(fd, "id");
  const password = String(fd.get("password") ?? "");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (id === owner.id) return { error: "Ganti password Anda sendiri lewat menu Akun saya." };
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };
  const res = await setStaffPassword(id, password);
  if (res.error) return { error: res.error };
  return { ok: true, message: "Password diganti. Kirim password baru ke orangnya." };
}

export async function deleteStaff(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  const owner = await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Akun tidak valid." };
  if (id === owner.id) return { error: "Anda tidak bisa menghapus akun sendiri." };
  const res = await deleteStaffLogin(id);
  if (res.error) return { error: res.error };
  revalidateStaff();
  return { ok: true, message: "Akun dihapus." };
}

/** Create (no id) or update a role and its permissions. */
export async function saveRole(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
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
  const { error } = id ? await supabase.from("staff_roles").update(row).eq("id", id) : await supabase.from("staff_roles").insert(row);
  if (error) {
    if (error.code === "23505") return { error: "Nama role sudah dipakai." };
    console.error("saveRole failed", error.message);
    return { error: "Gagal menyimpan role." };
  }
  revalidateStaff();
  return { ok: true, message: id ? "Role diperbarui. Berlaku langsung untuk semua staf dengan role ini." : "Role dibuat." };
}

export async function deleteRole(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  await requireOwner();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Role tidak valid." };
  const supabase = await createClient();
  const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("staff_role_id", id);
  if (count) return { error: `Masih dipakai ${count} staf. Pindahkan mereka ke role lain dulu.` };
  const { error } = await supabase.from("staff_roles").delete().eq("id", id);
  if (error) {
    console.error("deleteRole failed", error.message);
    return { error: "Gagal menghapus role." };
  }
  revalidateStaff();
  return { ok: true, message: "Role dihapus." };
}

/** Company email domain for CMS accounts; empty = any email. */
export async function saveEmailDomain(_prev: StaffFormState, fd: FormData): Promise<StaffFormState> {
  await requireOwner();
  const domain = text(fd, "domain").toLowerCase().replace(/^@/, "");
  if (domain && (!DOMAIN.test(domain) || domain.length > 100)) return { error: "Contoh domain: borderlink.id" };

  const supabase = await createClient();
  if (domain) {
    // Warn about staff who would lose access (masters are exempt).
    const { data: staff } = await supabase.from("profiles").select("email, is_owner, staff_role_id");
    const outside = (staff ?? []).filter((s) => !s.is_owner && s.staff_role_id && !emailMatchesDomain(s.email, domain));
    if (outside.length > 0 && fd.get("confirm") !== "1") {
      return {
        error: `${outside.length} staf memakai email di luar @${domain} dan akan kehilangan akses: ${outside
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
  revalidateStaff();
  return { ok: true, message: domain ? `Hanya email @${domain} yang bisa masuk CMS (akun master dikecualikan).` : "Semua email boleh." };
}
