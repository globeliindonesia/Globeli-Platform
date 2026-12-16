"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { supabaseEnv } from "@/lib/supabase/env";
import { getCustomerId, safeNextPath } from "@/lib/customer";
import { loyaltyError, REFERRAL_CODE_PATTERN } from "@/lib/loyalty-labels";
import {
  MAX_ADDRESSES,
  MAX_PHONES,
  isSupportedCountry,
  toE164,
  usesPostalCode,
  validateAddress,
  type AddressKey,
} from "@/lib/intl-formats";

export type ProfileState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

type PhoneInput = { country?: unknown; number?: unknown };
type AddressInput = Partial<Record<AddressKey | "id" | "label" | "recipient_name" | "country", unknown>>;

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function parseJson<T>(raw: string): T[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves the signed-in customer's profile, phones (max 2, first = primary) and
 * addresses (max 5, one default). Used by onboarding (/akun/lengkapi) and /akun.
 * RLS limits every write to the customer's own rows.
 */
export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const userId = await getCustomerId();
  if (!userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };

  const onboarding = text(formData, "mode") === "onboarding";
  const errors: Record<string, string> = {};

  // Personal details
  const fullName = text(formData, "full_name");
  const bio = text(formData, "bio");
  const email = text(formData, "email").toLowerCase();
  const birthDate = text(formData, "birth_date");
  const birthPlace = text(formData, "birth_place");
  const gender = text(formData, "gender");
  const referralCode = onboarding ? text(formData, "referral_code").replace(/\s/g, "").toUpperCase() : "";
  if (referralCode && !REFERRAL_CODE_PATTERN.test(referralCode)) {
    errors.referral_code = "Kode terdiri dari BL + 6 huruf/angka, mis. BL7KQ2XM.";
  }

  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap Anda.";
  if (bio.length > 160) errors.bio = "Bio maksimal 160 karakter.";
  if (gender !== "male" && gender !== "female") errors.gender = "Pilih jenis kelamin.";
  if (onboarding && (!email || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) errors.email = "Isi email yang valid.";
  if (!birthPlace) errors.birth_place = "Isi tempat lahir.";
  else if (birthPlace.length > 120) errors.birth_place = "Terlalu panjang.";
  const d = new Date(`${birthDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(d.getTime()) || d < new Date("1900-01-01") || d > new Date()) {
    errors.birth_date = "Isi tanggal lahir yang valid.";
  }

  // Phones
  // After onboarding, phones are managed one by one with OTP (account-actions.ts).
  const phoneInput = onboarding ? parseJson<PhoneInput>(text(formData, "phones_json")).slice(0, MAX_PHONES + 1) : [];
  if (onboarding && phoneInput.length === 0) errors["phones.0"] = "Isi minimal satu nomor HP.";
  if (phoneInput.length > MAX_PHONES) errors["phones.0"] = `Maksimal ${MAX_PHONES} nomor HP.`;
  const phones: string[] = [];
  phoneInput.slice(0, MAX_PHONES).forEach((p, i) => {
    const country = str(p.country);
    const e164 = isSupportedCountry(country) ? toE164(country, str(p.number)) : null;
    if (!e164) errors[`phones.${i}`] = "Nomor HP belum sesuai format negara yang dipilih.";
    else if (phones.includes(e164)) errors[`phones.${i}`] = "Nomor ini sudah ada.";
    else phones.push(e164);
  });

  // Addresses
  const addrInput = parseJson<AddressInput>(text(formData, "addresses_json")).slice(0, MAX_ADDRESSES + 1);
  if (addrInput.length === 0) errors["addresses"] = "Tambahkan minimal satu alamat.";
  if (addrInput.length > MAX_ADDRESSES) errors["addresses"] = `Maksimal ${MAX_ADDRESSES} alamat.`;
  let defaultIndex = Number(text(formData, "default_address"));
  if (!Number.isInteger(defaultIndex) || defaultIndex < 0 || defaultIndex >= addrInput.length) defaultIndex = 0;

  const keys: AddressKey[] = ["address", "address_line2", "district", "city", "province", "postal_code"];
  const addresses = addrInput.slice(0, MAX_ADDRESSES).map((a, i) => {
    const prefix = `addresses.${i}.`;
    const id = str(a.id);
    const label = str(a.label);
    const recipient = str(a.recipient_name);
    const country = str(a.country);
    if (!label || label.length > 40) errors[`${prefix}label`] = "Isi label, misalnya Rumah.";
    if (recipient.length < 2 || recipient.length > 120) errors[`${prefix}recipient_name`] = "Isi nama penerima.";
    if (!isSupportedCountry(country)) {
      errors[`${prefix}country`] = "Pilih negara.";
      return null;
    }
    const input = Object.fromEntries(keys.map((k) => [k, str(a[k])]));
    const { errors: addrErrors, values } = validateAddress(country, input);
    // Every saved address must be complete.
    for (const f of ["address", "postal_code"] as const) {
      if (!values[f] && (f === "address" || usesPostalCode(country))) addrErrors[f] ??= f === "address" ? "Isi alamat." : "Isi kode pos.";
    }
    if (values.address && values.address.length < 5) addrErrors.address ??= "Alamat terlalu pendek.";
    for (const [k, msg] of Object.entries(addrErrors)) errors[prefix + k] = msg;
    return {
      id: UUID.test(id) ? id : null,
      label,
      recipient_name: recipient,
      country_code: country,
      ...values,
      address: values.address ?? "",
      postal_code: values.postal_code ?? "",
    };
  });

  if (Object.keys(errors).length) {
    return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };
  }

  const supabase = await createClient();
  const fail = (where: string, message: string) => {
    console.error(`saveProfile: ${where} failed`, message);
    return { error: "Maaf, data belum tersimpan. Silakan coba lagi." };
  };

  // 0. Referral code typed during onboarding (an invite-link code was already applied at sign-in).
  if (referralCode) {
    const { error } = await supabase.rpc("apply_referral_code", { p_code: referralCode });
    if (error && !error.message.includes("already_referred")) {
      return {
        error: "Mohon periksa kembali isian yang ditandai.",
        fieldErrors: { referral_code: loyaltyError(error.message, "Kode referral belum bisa dipakai.") },
      };
    }
  }

  // 1. Customer row (the DB resets email_verified_at when the email changes).
  const { data: current } = await supabase.from("customers").select("profile_completed_at").eq("id", userId).maybeSingle();
  const { error: custErr } = await supabase
    .from("customers")
    .update({
      full_name: fullName,
      bio: bio || null,
      // Email is locked after onboarding (DB trigger too); changes go through admin approval.
      ...(onboarding ? { email } : {}),
      birth_date: birthDate,
      birth_place: birthPlace,
      gender: gender as "male" | "female",
      profile_completed_at: current?.profile_completed_at ?? new Date().toISOString(),
    })
    .eq("id", userId);
  if (custErr) return fail("customer", custErr.message);

  // 2. Phones (onboarding only): matched by number, so an unchanged number keeps its verification.
  if (onboarding) {
  const { data: oldPhones } = await supabase.from("customer_phones").select("id, phone").eq("customer_id", userId);
  const removePhones = (oldPhones ?? []).filter((p) => !phones.includes(p.phone)).map((p) => p.id);
  if (removePhones.length) {
    const { error } = await supabase.from("customer_phones").delete().in("id", removePhones);
    if (error) return fail("delete phones", error.message);
  }
  const { error: unsetPrimary } = await supabase.from("customer_phones").update({ is_primary: false }).eq("customer_id", userId);
  if (unsetPrimary) return fail("unset primary", unsetPrimary.message);
  const newPhones = phones.filter((p) => !(oldPhones ?? []).some((o) => o.phone === p));
  if (newPhones.length) {
    const { error } = await supabase.from("customer_phones").insert(newPhones.map((phone) => ({ customer_id: userId, phone })));
    if (error) return fail("insert phones", error.message);
  }
  const { error: setPrimary } = await supabase
    .from("customer_phones")
    .update({ is_primary: true })
    .eq("customer_id", userId)
    .eq("phone", phones[0]);
  if (setPrimary) return fail("set primary", setPrimary.message);
  }

  // 3. Addresses: matched by id.
  const { data: oldAddrs } = await supabase.from("customer_addresses").select("id").eq("customer_id", userId);
  const keepIds = addresses.map((a) => a?.id).filter(Boolean) as string[];
  const removeAddrs = (oldAddrs ?? []).map((a) => a.id).filter((id) => !keepIds.includes(id));
  if (removeAddrs.length) {
    const { error } = await supabase.from("customer_addresses").delete().in("id", removeAddrs);
    if (error) return fail("delete addresses", error.message);
  }
  const { error: unsetDefault } = await supabase.from("customer_addresses").update({ is_default: false }).eq("customer_id", userId);
  if (unsetDefault) return fail("unset default", unsetDefault.message);

  let defaultId: string | null = null;
  for (const [i, a] of addresses.entries()) {
    if (!a) continue;
    const { id, ...row } = a;
    const known = id && (oldAddrs ?? []).some((o) => o.id === id);
    const res = known
      ? await supabase.from("customer_addresses").update(row).eq("id", id).eq("customer_id", userId).select("id").single()
      : await supabase.from("customer_addresses").insert({ ...row, customer_id: userId }).select("id").single();
    if (res.error) return fail("save address", res.error.message);
    if (i === defaultIndex) defaultId = res.data.id;
  }
  if (defaultId) {
    const { error } = await supabase.from("customer_addresses").update({ is_default: true }).eq("id", defaultId);
    if (error) return fail("set default", error.message);
  }

  revalidatePath("/", "layout");
  if (onboarding) {
    const next = safeNextPath(text(formData, "next"));
    redirect(`/akun/verifikasi?auto=1&next=${encodeURIComponent(next)}`);
  }
  return { ok: true };
}

/** Saves the URL of a photo the user just uploaded to avatars/<user id>/, and removes older ones. */
export async function setAvatar(path: string | null): Promise<{ error?: string }> {
  const userId = await getCustomerId();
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
