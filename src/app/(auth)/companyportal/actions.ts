"use server";

import { redirect } from "next/navigation";
import { emailMatchesDomain } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; login?: string };

function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  // Only allow internal portal paths, never an external URL.
  return next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
}

/**
 * Company Portal sign-in with the worker ID (BL-0001) or the email + password. portal_login_email()
 * checks the password (with a 5-tries lockout) and returns the account email; Supabase Auth then starts the session
 * with that email.
 */
export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const typed = String(formData.get("login") ?? "").trim().slice(0, 200);
  const login = typed.toLowerCase();
  const password = String(formData.get("password") ?? "");
  const wrong = "ID pegawai / email atau password salah.";

  if (!login || !password) return { error: "ID pegawai / email dan password wajib diisi.", login: typed };

  const supabase = await createClient();
  const { data: email, error: lookupError } = await supabase.rpc("portal_login_email", { p_login: login, p_password: password });
  if (lookupError?.message === "locked") {
    return { error: "Terlalu banyak percobaan. Coba lagi 15 menit lagi.", login: typed };
  }
  if (lookupError) {
    console.error("portal_login_email failed", lookupError.message);
    return { error: "Gagal masuk. Coba lagi sebentar lagi.", login: typed };
  }
  if (!email) return { error: wrong, login: typed };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return {
      error: error?.code === "user_banned" ? "Akun ini dinonaktifkan. Hubungi Managing Director atau kepala departemen." : wrong,
      login: typed,
    };
  }

  // Only portal accounts, and (when pimpinan set one) only company emails; founder / co-founders are exempt.
  const [{ data: profile }, { data: access }] = await Promise.all([
    supabase.from("profiles").select("email, is_owner, is_active").eq("id", data.user.id).maybeSingle(),
    supabase.from("access_settings").select("staff_email_domain").eq("id", 1).maybeSingle(),
  ]);
  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: profile ? "Akun ini dinonaktifkan." : "Akun ini bukan akun pegawai.", login: typed };
  }
  const domain = access?.staff_email_domain ?? null;
  if (!profile.is_owner && !emailMatchesDomain(profile.email, domain)) {
    await supabase.auth.signOut();
    return { error: `Gunakan email perusahaan (@${domain}).`, login: typed };
  }

  redirect(safeNext(formData.get("next")));
}
