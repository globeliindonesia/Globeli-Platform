"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HOME_COUNTRY } from "@/lib/countries";
import { getUserId } from "@/lib/customer";
import { isSupportedCountry, toE164 } from "@/lib/intl-formats";
import { MAX_ITEMS } from "./constants";
import {
  HANDOVER_METHODS,
  SHIPPING_METHODS,
  type HandoverMethod,
  type RequestItem,
  type ShippingMethod,
} from "@/types/database";

export type RequestFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

function makeCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `BL-${s}`;
}

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Public endpoint: anyone can call it, so everything is validated here. */
export async function submitRequest(
  _prev: RequestFormState,
  formData: FormData,
): Promise<RequestFormState> {
  // Honeypot: real visitors never fill this hidden field.
  if (text(formData, "website")) redirect("/titip-beli/terkirim");

  const errors: Record<string, string> = {};

  const fullName = text(formData, "full_name");
  const whatsappCountry = text(formData, "whatsapp_country");
  const whatsapp = isSupportedCountry(whatsappCountry) ? toE164(whatsappCountry, text(formData, "whatsapp")) : null;
  const email = text(formData, "email");
  const city = text(formData, "domicile_city");
  const direction = text(formData, "direction");
  const country = text(formData, "country");
  const shipping = text(formData, "shipping_method") as ShippingMethod;
  const handover = text(formData, "handover_method") as HandoverMethod;
  const address = text(formData, "delivery_address");
  const meetup = text(formData, "meetup_location");
  const notes = text(formData, "notes");
  const agreed = formData.get("agreed_terms") === "on";

  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap Anda.";
  if (!whatsapp) errors.whatsapp = "Nomor WhatsApp belum sesuai format negara yang dipilih.";
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.email = "Format email belum valid.";
  if (city.length < 2 || city.length > 120) errors.domicile_city = "Isi kota domisili Anda.";
  if (direction !== "import" && direction !== "export") errors.direction = "Pilih arah pengiriman.";
  if (!/^[A-Z]{2}$/.test(country) || country === HOME_COUNTRY) errors.country = "Pilih negara.";
  if (!SHIPPING_METHODS.includes(shipping)) errors.shipping_method = "Pilih metode pengiriman.";
  if (!HANDOVER_METHODS.includes(handover)) errors.handover_method = "Pilih cara terima barang.";
  else if (handover === "meetup" && shipping !== "handcarry")
    errors.handover_method = "Ketemuan (COD) hanya tersedia untuk layanan Handcarry.";
  if (handover === "delivery" && (address.length < 10 || address.length > 1000))
    errors.delivery_address = "Tulis alamat lengkap pengiriman.";
  if (handover === "meetup" && (meetup.length < 2 || meetup.length > 300))
    errors.meetup_location = "Tulis kota atau lokasi ketemuan.";
  if (notes.length > 2000) errors.notes = "Catatan terlalu panjang (maks. 2000 karakter).";
  if (!agreed) errors.agreed_terms = "Anda perlu menyetujui syarat & ketentuan.";

  // Items
  const items: RequestItem[] = [];
  const count = Math.min(Number(text(formData, "item_count")) || 0, MAX_ITEMS);
  for (let i = 0; i < count; i++) {
    const name = text(formData, `items.${i}.name`);
    const url = text(formData, `items.${i}.url`);
    const description = text(formData, `items.${i}.description`);
    const budget = text(formData, `items.${i}.budget`);
    const quantity = Number(text(formData, `items.${i}.quantity`) || "1");
    if (!name && !url && !description) continue;

    if (name.length < 2 || name.length > 200) errors[`items.${i}.name`] = "Tulis nama barang.";
    if (url && (url.length > 1000 || !isHttpUrl(url))) errors[`items.${i}.url`] = "Link harus diawali http:// atau https://";
    if (!url && description.length < 5) errors[`items.${i}.description`] = "Tanpa link, jelaskan barangnya (merek, tipe, warna, ukuran).";
    if (description.length > 1000) errors[`items.${i}.description`] = "Deskripsi terlalu panjang.";
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) errors[`items.${i}.quantity`] = "Jumlah 1–99.";
    if (budget.length > 60) errors[`items.${i}.budget`] = "Terlalu panjang.";

    items.push({
      name,
      url: url || null,
      description: description || null,
      quantity: Number.isInteger(quantity) ? quantity : 1,
      budget: budget || null,
    });
  }
  if (items.length === 0) errors["items.0.name"] = "Tambahkan minimal satu barang.";

  if (Object.keys(errors).length > 0) {
    return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };
  }

  const supabase = await createClient();
  const userId = await getUserId();

  // The country must be an open route.
  const { data: countryRow } = await supabase
    .from("countries")
    .select("code, is_active")
    .eq("code", country)
    .maybeSingle();
  if (!countryRow?.is_active) {
    return { error: "Rute negara ini belum dibuka.", fieldErrors: { country: "Pilih negara yang tersedia." } };
  }

  const origin = direction === "import" ? country : HOME_COUNTRY;
  const destination = direction === "import" ? HOME_COUNTRY : country;

  let code = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    code = makeCode();
    const { error } = await supabase.from("shopping_requests").insert({
      code,
      full_name: fullName,
      whatsapp: whatsapp as string,
      email: email || null,
      domicile_city: city,
      origin_country: origin,
      destination_country: destination,
      items,
      shipping_method: shipping,
      handover_method: handover,
      delivery_address: handover === "delivery" ? address : null,
      meetup_location: handover === "meetup" ? meetup : null,
      notes: notes || null,
      agreed_terms: true,
      user_id: userId,
    });
    if (!error) break;
    if (error.code === "23505" && attempt < 2) continue; // code collision, retry
    console.error("submitRequest insert failed", error.message);
    return { error: "Maaf, permintaan belum terkirim. Silakan coba lagi sebentar lagi." };
  }

  redirect(`/titip-beli/terkirim?kode=${code}`);
}
