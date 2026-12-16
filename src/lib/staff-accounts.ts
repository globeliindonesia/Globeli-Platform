import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Creating, re-keying and deleting CMS login accounts. Supabase Auth has no RLS-based API for this,
 * so these use the service-role client. Callers MUST run requireOwner() first.
 */

export const staffAccountsEnabled = () => createAdminClient() !== null;

export async function createStaffLogin(input: { email: string; password: string; fullName: string }) {
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SECRET_KEY belum diisi di Vercel." };
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || /already been registered/i.test(error?.message ?? "")) {
      return { error: "Email ini sudah dipakai akun lain (bisa jadi akun pembeli). Pakai email lain." };
    }
    console.error("createStaffLogin failed", error?.message);
    return { error: "Gagal membuat akun." };
  }
  return { id: data.user.id };
}

export async function setStaffPassword(userId: string, password: string) {
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SECRET_KEY belum diisi di Vercel." };
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) {
    console.error("setStaffPassword failed", error.message);
    return { error: "Gagal mengganti password." };
  }
  return {};
}

export async function deleteStaffLogin(userId: string) {
  const admin = createAdminClient();
  if (!admin) return { error: "SUPABASE_SECRET_KEY belum diisi di Vercel." };
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    // The database refuses to delete the last master account (trigger keep_one_owner).
    if (/last_owner/.test(error.message)) return { error: "Harus ada minimal satu akun master." };
    console.error("deleteStaffLogin failed", error.message);
    return { error: "Gagal menghapus akun." };
  }
  return {};
}
