"use server";

import { redirect } from "next/navigation";
import { emailMatchesDomain } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  // Only allow internal admin paths, never an external URL.
  return next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
}

export async function signIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email dan password wajib diisi.", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    return { error: "Email atau password salah.", email };
  }

  // Only CMS accounts, and (when the owner set one) only company emails; master accounts are exempt.
  const [{ data: profile }, { data: access }] = await Promise.all([
    supabase.from("profiles").select("email, is_owner").eq("id", data.user.id).maybeSingle(),
    supabase.from("access_settings").select("staff_email_domain").eq("id", 1).maybeSingle(),
  ]);
  if (!profile) {
    await supabase.auth.signOut();
    return { error: "Akun ini bukan akun tim.", email };
  }
  const domain = access?.staff_email_domain ?? null;
  if (!profile.is_owner && !emailMatchesDomain(profile.email, domain)) {
    await supabase.auth.signOut();
    return { error: `Gunakan email perusahaan (@${domain}).`, email };
  }

  redirect(safeNext(formData.get("next")));
}
