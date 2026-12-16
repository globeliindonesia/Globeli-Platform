"use server";

import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type PasswordState = { ok?: boolean; error?: string };

/** Staff change their own password (current password required). */
export async function changeOwnPassword(_prev: PasswordState, fd: FormData): Promise<PasswordState> {
  const staff = await requireStaff();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const repeat = String(fd.get("repeat") ?? "");
  if (next.length < 10 || next.length > 72) return { error: "Password baru 10–72 karakter." };
  if (!/[a-zA-Z]/.test(next) || !/[0-9]/.test(next)) return { error: "Password baru harus berisi huruf dan angka." };
  if (next !== repeat) return { error: "Ulangi password baru dengan sama persis." };
  if (next === current) return { error: "Password baru harus berbeda." };
  if (!staff.email) return { error: "Akun tanpa email." };

  const supabase = await createClient();
  const { error: authError } = await supabase.auth.signInWithPassword({ email: staff.email, password: current });
  if (authError) return { error: "Password saat ini salah." };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    console.error("changeOwnPassword failed", error.message);
    return { error: "Gagal mengganti password." };
  }
  return { ok: true };
}
