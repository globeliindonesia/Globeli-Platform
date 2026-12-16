"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { handoverAirport } from "@/lib/airports";
import { HOME_COUNTRY } from "@/lib/countries";
import { getCustomerId } from "@/lib/customer";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { formatAddress, formatPhone, isSupportedCountry, toE164, usesPostalCode, validateAddress } from "@/lib/intl-formats";
import { getSiteSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { MAX_ITEMS, MAX_PHOTOS } from "./constants";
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
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function makeCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `BL-${s}`;
}

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function json(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const isEmail = (v: string) => v.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/**
 * Public endpoint: anyone can call it, so everything is validated here.
 * Two modes:
 * - guest: types name, email, WhatsApp and a structured address;
 * - account: picks a saved phone and address (read from their own rows, never trusted from the browser).
 */
export async function submitRequest(_prev: RequestFormState, formData: FormData): Promise<RequestFormState> {
  // Honeypot: real visitors never fill this hidden field.
  if (text(formData, "website")) redirect("/minta-beliin/terkirim");

  const errors: Record<string, string> = {};
  const supabase = await createClient();
  const userId = await getCustomerId();
  const accountMode = text(formData, "mode") === "account";
  if (accountMode && !userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const direction = text(formData, "direction");
  const country = text(formData, "country");
  const shipping = text(formData, "shipping_method") as ShippingMethod;
  const handover = text(formData, "handover_method") as HandoverMethod;
  const notes = text(formData, "notes");
  const agreed = formData.get("agreed_terms") === "on";
  const photoFolder = text(formData, "photo_folder");

  if (direction !== "import" && direction !== "export") errors.direction = "Pilih arah pengiriman.";
  if (!/^[A-Z]{2}$/.test(country) || country === HOME_COUNTRY) errors.country = "Pilih negara.";
  if (!SHIPPING_METHODS.includes(shipping)) errors.shipping_method = "Pilih metode pengiriman.";
  if (!HANDOVER_METHODS.includes(handover)) errors.handover_method = "Pilih cara terima barang.";
  else if (handover === "meetup" && shipping !== "handcarry")
    errors.handover_method = "Ambil di bandara hanya tersedia untuk layanan Handcarry.";
  // Pick-up happens only at the destination country's handover airport (set here, never typed by the customer).
  const airport = handoverAirport(direction === "export" ? country : HOME_COUNTRY);
  if (handover === "meetup" && !airport) errors.handover_method = "Ambil di bandara belum tersedia untuk negara ini.";
  const meetup = handover === "meetup" && airport ? airport.name : "";
  if (notes.length > 2000) errors.notes = "Catatan terlalu panjang (maks. 2000 karakter).";
  if (!agreed) errors.agreed_terms = "Anda perlu menyetujui syarat & ketentuan.";
  if (!UUID_V4.test(photoFolder)) return { error: "Form kedaluwarsa. Muat ulang halaman lalu coba lagi." };

  // ------------------------------------------------------------ Items
  const photoPath = new RegExp(`^${photoFolder}/[0-9]{1,2}-[0-9]{1,2}-[a-z0-9]{4,12}\\.webp$`);
  const rawItems = json(text(formData, "items_json"));
  const items: RequestItem[] = [];
  (Array.isArray(rawItems) ? rawItems : []).slice(0, MAX_ITEMS).forEach((raw: Record<string, unknown>, i) => {
    const name = str(raw?.name);
    const url = str(raw?.url);
    const variant = str(raw?.variant);
    const description = str(raw?.description);
    const budget = str(raw?.budget);
    const quantity = Number(str(raw?.quantity) || "1");
    const photos = (Array.isArray(raw?.photos) ? raw.photos : []).filter((p): p is string => typeof p === "string");
    const k = `items.${i}.`;

    if (name.length < 2 || name.length > 200) errors[k + "name"] = "Tulis nama barang.";
    if (url && (url.length > 1000 || !isHttpUrl(url))) errors[k + "url"] = "Link harus diawali http:// atau https://";
    if (variant.length > 200) errors[k + "variant"] = "Terlalu panjang.";
    if (!url && description.length < 5) errors[k + "description"] = "Tanpa link, jelaskan barangnya (merek, tipe, detail).";
    if (description.length > 1000) errors[k + "description"] = "Deskripsi terlalu panjang.";
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) errors[k + "quantity"] = "Jumlah 1–99.";
    if (budget.length > 60) errors[k + "budget"] = "Terlalu panjang.";
    if (photos.length < 1) errors[k + "photos"] = "Tambahkan minimal 1 foto barang.";
    else if (photos.length > MAX_PHOTOS) errors[k + "photos"] = `Maksimal ${MAX_PHOTOS} foto per barang.`;
    else if (!photos.every((p) => photoPath.test(p))) errors[k + "photos"] = "Foto tidak valid. Unggah ulang fotonya.";

    items.push({
      name,
      url: url || null,
      variant: variant || null,
      description: description || null,
      quantity: Number.isInteger(quantity) ? quantity : 1,
      budget: budget || null,
      photos,
    });
  });
  if (items.length === 0) errors.items = "Tambahkan minimal satu barang.";

  // ------------------------------------------------------------ Contact + address
  let fullName = "";
  let email = "";
  let whatsapp: string | null = null;
  let city = "";
  let address: string | null = null;

  if (accountMode) {
    const [customer, phoneRow, addressRow] = await Promise.all([
      supabase.from("customers").select("full_name, email, profile_completed_at").eq("id", userId!).maybeSingle(),
      supabase.from("customer_phones").select("phone").eq("id", text(formData, "phone_id")).eq("customer_id", userId!).maybeSingle(),
      handover === "delivery"
        ? supabase.from("customer_addresses").select("*").eq("id", text(formData, "address_id")).eq("customer_id", userId!).maybeSingle()
        : supabase.from("customer_addresses").select("*").eq("customer_id", userId!).order("is_default", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (!customer.data?.profile_completed_at) return { error: "Lengkapi akun Anda dulu." };
    fullName = customer.data.full_name ?? "";
    email = customer.data.email ?? "";
    whatsapp = phoneRow.data?.phone ?? null;
    if (!whatsapp) errors.phone_id = "Pilih nomor WhatsApp.";
    const a = addressRow.data;
    if (handover === "delivery") {
      if (!a) errors.address_id = "Pilih alamat pengiriman.";
      else address = `${a.recipient_name}, ${formatAddress(a.country_code, a)}`;
    }
    city = a?.city ?? a?.district ?? (a?.country_code === "SG" ? "Singapore" : "");
    if (city.length < 2) city = airport?.short ?? "Belum diisi";
  } else {
    fullName = text(formData, "full_name");
    email = text(formData, "email").toLowerCase();
    const waCountry = text(formData, "whatsapp_country");
    whatsapp = isSupportedCountry(waCountry) ? toE164(waCountry, text(formData, "whatsapp")) : null;

    if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap sesuai identitas.";
    if (!isEmail(email)) errors.email = "Isi email yang valid. Konfirmasi dikirim ke sini.";
    if (!whatsapp) errors.whatsapp = "Nomor WhatsApp belum sesuai format negara yang dipilih.";

    if (handover === "delivery") {
      const raw = (json(text(formData, "guest_address")) ?? {}) as Record<string, unknown>;
      const addrCountry = str(raw.country);
      if (!isSupportedCountry(addrCountry)) {
        errors["addr.address"] = "Pilih negara alamat.";
      } else {
        const keys = ["address", "address_line2", "district", "city", "province", "postal_code"] as const;
        const { errors: aErr, values } = validateAddress(addrCountry, Object.fromEntries(keys.map((k) => [k, str(raw[k])])));
        if (!values.address) aErr.address ??= "Isi alamat.";
        if (!values.postal_code && usesPostalCode(addrCountry)) aErr.postal_code ??= "Isi kode pos.";
        for (const [k, m] of Object.entries(aErr)) errors[`addr.${k}`] = m;
        address = `${fullName}, ${formatAddress(addrCountry, values)}`;
        city = values.city ?? values.district ?? "";
      }
    } else {
      city = text(formData, "domicile_city");
      if (city.length < 2 || city.length > 120) errors.domicile_city = "Isi kota domisili Anda.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };
  }

  // The country must be an open route.
  const { data: countryRow } = await supabase.from("countries").select("code, name, is_active").eq("code", country).maybeSingle();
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
      domicile_city: city.slice(0, 120),
      origin_country: origin,
      destination_country: destination,
      items,
      shipping_method: shipping,
      handover_method: handover,
      delivery_address: handover === "delivery" ? address : null,
      meetup_location: handover === "meetup" ? meetup : null,
      notes: notes || null,
      agreed_terms: true,
      user_id: accountMode ? userId : null,
      photo_folder: photoFolder,
    });
    if (!error) break;
    if (error.code === "23505" && attempt < 2) continue; // code collision, retry
    console.error("submitRequest insert failed", error.message);
    return { error: "Maaf, permintaan belum terkirim. Silakan coba lagi sebentar lagi." };
  }

  await notify({
    code,
    fullName,
    email,
    whatsapp: whatsapp as string,
    route: direction === "import" ? `${countryRow.name} → Indonesia` : `Indonesia → ${countryRow.name}`,
    items,
    account: accountMode,
  });

  redirect(`/minta-beliin/terkirim?kode=${code}${accountMode ? "&akun=1" : ""}`);
}

/** Confirmation to the customer and a heads-up to the team (CMS → Pengaturan → email). */
async function notify(r: {
  code: string;
  fullName: string;
  email: string;
  whatsapp: string;
  route: string;
  items: RequestItem[];
  account: boolean;
}) {
  const list = r.items.map((i) => `${i.quantity}× ${i.name}${i.variant ? ` (${i.variant})` : ""}`);
  const listHtml = `<ul style="padding-left:18px;margin:12px 0">${list.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`;
  const settings = await getSiteSettings();

  const jobs: Promise<boolean>[] = [];
  if (r.email) {
    const contact = r.account ? "WhatsApp, email, atau chat di halaman akun Anda" : "WhatsApp atau email";
    jobs.push(
      sendEmail({
        to: r.email,
        subject: `Permintaan ${r.code} kami terima`,
        replyTo: settings.contact_email ?? undefined,
        text: `Halo ${r.fullName},\n\nTerima kasih, permintaan Minta Beliin Anda (${r.code}, ${r.route}) sudah kami terima:\n${list.map((l) => `- ${l}`).join("\n")}\n\nTim ${SITE.brand} akan menghubungi Anda lewat ${contact} paling lama 1 hari kerja untuk berdiskusi tentang barang pesanan Anda. Setelah detailnya jelas, kami kirim penawaran harga all-in.\n\nSalam,\nTim ${SITE.brand}`,
        html: emailLayout(
          `Permintaan ${escapeHtml(r.code)} kami terima`,
          `<p>Halo ${escapeHtml(r.fullName)},</p><p>Terima kasih, permintaan Minta Beliin Anda (<b>${escapeHtml(r.route)}</b>) sudah kami terima:</p>${listHtml}<p>Tim ${SITE.brand} akan menghubungi Anda lewat ${contact} <b>paling lama 1 hari kerja</b> untuk berdiskusi tentang barang pesanan Anda. Setelah detailnya jelas, kami kirim penawaran harga all-in.</p><p style="margin-top:24px">Salam,<br>Tim ${SITE.brand}</p>`,
        ),
      }),
    );
  }
  if (settings.contact_email) {
    jobs.push(
      sendEmail({
        to: settings.contact_email,
        subject: `[Baru] ${r.code} · ${r.fullName}${r.account ? "" : " (tamu)"}`,
        replyTo: r.email || undefined,
        text: `${r.code} · ${r.route}\n${r.fullName} · ${formatPhone(r.whatsapp)} · ${r.email}\n${list.join("\n")}\n\nBuka CMS → Permintaan.`,
        html: emailLayout(
          `Permintaan baru ${escapeHtml(r.code)}`,
          `<p><b>${escapeHtml(r.fullName)}</b>${r.account ? "" : " (tamu)"} · ${escapeHtml(formatPhone(r.whatsapp))} · ${escapeHtml(r.email)}</p><p>${escapeHtml(r.route)}</p>${listHtml}<p>Buka CMS → Permintaan untuk menindaklanjuti.</p>`,
        ),
      }),
    );
  }
  await Promise.all(jobs);
}
