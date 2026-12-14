"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { supabaseEnv } from "@/lib/supabase/env";
import { getUserId } from "@/lib/customer";
import { isSupportedCountry, toE164, validateAddress, type AddressKey } from "@/lib/intl-formats";

export type AccountState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Updates the signed-in customer's own account. RLS also limits it to their row. */
export async function updateAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const errors: Record<string, string> = {};
  const fullName = text(formData, "full_name");
  const email = text(formData, "email");
  const birthDate = text(formData, "birth_date");
  const birthPlace = text(formData, "birth_place");
  const phoneCountry = text(formData, "phone_country");
  const phoneRaw = text(formData, "phone");
  const country = text(formData, "country_code");

  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap Anda.";
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.email = "Format email belum valid.";
  if (birthDate) {
    const d = new Date(`${birthDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(d.getTime()) || d < new Date("1900-01-01") || d > new Date())
      errors.birth_date = "Tanggal lahir belum valid.";
  }
  if (birthPlace.length > 120) errors.birth_place = "Terlalu panjang.";

  let phone: string | null = null;
  if (phoneRaw) {
    phone = isSupportedCountry(phoneCountry) ? toE164(phoneCountry, phoneRaw) : null;
    if (!phone) errors.phone = "Nomor HP belum sesuai format negara yang dipilih.";
  }

  if (!isSupportedCountry(country)) errors.country_code = "Pilih negara.";
  const keys: AddressKey[] = ["address", "address_line2", "district", "city", "province", "postal_code"];
  const address = isSupportedCountry(country)
    ? validateAddress(country, Object.fromEntries(keys.map((k) => [k, text(formData, k)])))
    : { errors: {}, values: null };
  Object.assign(errors, address.errors);

  if (Object.keys(errors).length || !address.values) {
    return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({
      full_name: fullName,
      email: email || null,
      birth_date: birthDate || null,
      birth_place: birthPlace || null,
      phone,
      country_code: country,
      ...address.values,
    })
    .eq("id", userId);
  if (error) {
    console.error("updateAccount failed", error.message);
    return { error: "Maaf, data belum tersimpan. Silakan coba lagi." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Saves the URL of a photo the user just uploaded to avatars/<user id>/, and removes older ones. */
export async function setAvatar(path: string | null): Promise<{ error?: string }> {
  const userId = await getUserId();
  if (!userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };
  if (path !== null && !new RegExp(`^${userId}/[A-Za-z0-9_-]{1,64}\\.(webp|jpe?g|png)$`).test(path)) {
    return { error: "File foto tidak valid." };
  }

  const supabase = await createClient();
  const url = path ? `${supabaseEnv().url}/storage/v1/object/public/avatars/${path}` : null;
  const { error } = await supabase.from("customers").update({ avatar_url: url }).eq("id", userId);
  if (error) {
    console.error("setAvatar failed", error.message);
    return { error: "Foto belum tersimpan. Silakan coba lagi." };
  }

  // Clean up previous uploads (RLS limits this to the user's own folder).
  const { data: files } = await supabase.storage.from("avatars").list(userId, { limit: 100 });
  const old = (files ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
  if (old.length) await supabase.storage.from("avatars").remove(old);

  revalidatePath("/", "layout");
  return {};
}
