"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SOCIAL_KEYS, SOCIAL_META } from "@/lib/settings";

export type SettingsState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Accepts "https://…" or a bare "instagram.com/…" and returns a normalised https URL. */
function normaliseUrl(value: string, hosts: string[]): string | null {
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    if (!hosts.some((h) => host === h || host.endsWith(`.${h}`))) return null;
    url.protocol = "https:";
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export async function updateSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requirePermission("settings");

  const errors: Record<string, string> = {};
  const email = text(formData, "contact_email");
  const whatsappRaw = text(formData, "whatsapp");
  const whatsapp = whatsappRaw.replace(/[^0-9]/g, "").replace(/^0/, "62");

  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.contact_email = "Format email belum valid.";
  if (whatsappRaw && !/^[0-9]{8,15}$/.test(whatsapp)) errors.whatsapp = "Nomor belum valid. Contoh: 6281234567890";

  const socials: Record<string, string | null> = {};
  for (const key of SOCIAL_KEYS) {
    const raw = text(formData, key);
    if (!raw) {
      socials[key] = null;
      continue;
    }
    const url = raw.length <= 300 ? normaliseUrl(raw, SOCIAL_META[key].hosts) : null;
    if (!url) errors[key] = `Masukkan link ${SOCIAL_META[key].label} yang valid, mis. ${SOCIAL_META[key].placeholder}`;
    socials[key] = url;
  }

  const paymentInstructions = text(formData, "payment_instructions");
  if (paymentInstructions.length > 1500) errors.payment_instructions = "Maksimal 1500 karakter.";

  if (Object.keys(errors).length) return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };

  const supabase = await createClient();
  const { error } = await supabase
    .from("site_settings")
    .update({ contact_email: email || null, whatsapp: whatsapp || null, payment_instructions: paymentInstructions || null, ...socials })
    .eq("id", 1);
  if (error) {
    console.error("updateSettings failed", error.message);
    return { error: "Gagal menyimpan. Silakan coba lagi." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
