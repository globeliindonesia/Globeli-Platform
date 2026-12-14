"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCountries } from "@/lib/countries";
import { getUserId } from "@/lib/customer";

export type AccountState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Updates the signed-in customer's own account. RLS also limits it to their row. */
export async function updateAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const fullName = text(formData, "full_name");
  const email = text(formData, "email");
  const phone = text(formData, "phone");
  const country = text(formData, "country_code");
  const address = text(formData, "address");
  const city = text(formData, "city");
  const postal = text(formData, "postal_code");

  const errors: Record<string, string> = {};
  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap Anda.";
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.email = "Format email belum valid.";
  if (phone && !/^\+?[0-9][0-9\s-]{5,23}$/.test(phone)) errors.phone = "Nomor HP belum valid. Contoh: +62 812 3456 7890";
  if (address.length > 1000) errors.address = "Alamat terlalu panjang.";
  if (city.length > 120) errors.city = "Nama kota terlalu panjang.";
  if (postal && !/^[0-9A-Za-z\s-]{3,12}$/.test(postal)) errors.postal_code = "Kode pos belum valid.";
  if (country) {
    const countries = await getCountries();
    if (!countries.some((c) => c.code === country)) errors.country_code = "Pilih negara.";
  }
  if (Object.keys(errors).length) return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };

  const supabase = await createClient();
  const { error } = await supabase.from("customers").upsert({
    id: userId,
    full_name: fullName,
    email: email || null,
    phone: phone || null,
    country_code: country || null,
    address: address || null,
    city: city || null,
    postal_code: postal || null,
  });
  if (error) {
    console.error("updateAccount failed", error.message);
    return { error: "Maaf, data belum tersimpan. Silakan coba lagi." };
  }

  revalidatePath("/akun");
  return { ok: true };
}
