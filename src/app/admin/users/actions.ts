"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_ROLES, type AppRole } from "@/types/database";

export type RoleState = { error?: string; ok?: boolean };

export async function updateUserRole(
  _prev: RoleState,
  formData: FormData,
): Promise<RoleState> {
  const admin = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "") as AppRole;

  if (!userId || !APP_ROLES.includes(role)) {
    return { error: "Data tidak valid." };
  }
  if (userId === admin.id) {
    return { error: "Kamu tidak bisa mengubah role akunmu sendiri." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);

  if (error) return { error: "Gagal menyimpan. Coba lagi." };

  revalidatePath("/admin/users");
  return { ok: true };
}
