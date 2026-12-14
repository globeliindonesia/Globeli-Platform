"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCustomerId } from "@/lib/customer";
import { MAX_PHONES, isSupportedCountry, toE164 } from "@/lib/intl-formats";
import { removeVerifiedPhone, sendPhoneRemovalCode, type Result } from "@/lib/verification";

/*
 * Phone numbers after onboarding:
 * - add: saved unverified, then verified with an SMS/WhatsApp code (verify-card);
 * - remove: unverified numbers right away; verified numbers only with a code sent to the account email;
 * - the primary number can't be removed (pick another primary first).
 * Email: a single address, changed only through a request that an admin approves.
 */

const SIGNED_OUT = { error: "Sesi Anda berakhir. Silakan masuk lagi." };

export async function addPhone(country: unknown, number: unknown): Promise<Result & { id?: string }> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const phone = isSupportedCountry(country) && typeof number === "string" ? toE164(country, number) : null;
  if (!phone) return { error: "Nomor HP belum sesuai format negara yang dipilih." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("customer_phones").select("phone").eq("customer_id", userId);
  if ((existing ?? []).some((p) => p.phone === phone)) return { error: "Nomor ini sudah ada di akun Anda." };
  if ((existing ?? []).length >= MAX_PHONES) return { error: `Maksimal ${MAX_PHONES} nomor HP.` };

  const { data, error } = await supabase
    .from("customer_phones")
    .insert({ customer_id: userId, phone, is_primary: (existing ?? []).length === 0 })
    .select("id")
    .single();
  if (error) {
    console.error("addPhone failed", error.message);
    return { error: "Nomor belum tersimpan. Silakan coba lagi." };
  }
  revalidatePath("/akun");
  return { ok: true, id: data.id };
}

export async function setPrimaryPhone(phoneId: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (typeof phoneId !== "string") return { error: "Nomor tidak ditemukan." };
  const supabase = await createClient();
  const { data: row } = await supabase.from("customer_phones").select("id").eq("id", phoneId).eq("customer_id", userId).maybeSingle();
  if (!row) return { error: "Nomor tidak ditemukan." };

  await supabase.from("customer_phones").update({ is_primary: false }).eq("customer_id", userId);
  const { error } = await supabase.from("customer_phones").update({ is_primary: true }).eq("id", phoneId);
  if (error) return { error: "Maaf, terjadi kendala. Silakan coba lagi." };
  // A verified primary number pulls in guest orders made with it.
  await supabase.rpc("claim_guest_requests");
  revalidatePath("/akun");
  return { ok: true };
}

/** Unverified numbers: removed directly. Verified ones: returns needsCode and emails a code. */
export async function removePhone(phoneId: unknown): Promise<Result & { needsCode?: boolean }> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (typeof phoneId !== "string") return { error: "Nomor tidak ditemukan." };
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("customer_phones")
    .select("id, is_primary, verified_at")
    .eq("id", phoneId)
    .eq("customer_id", userId)
    .maybeSingle();
  if (!row) return { error: "Nomor tidak ditemukan." };
  if (row.is_primary) return { error: "Nomor utama tidak bisa dihapus. Jadikan nomor lain sebagai utama dulu." };

  if (!row.verified_at) {
    const { error } = await supabase.from("customer_phones").delete().eq("id", phoneId);
    if (error) return { error: "Nomor belum terhapus. Silakan coba lagi." };
    revalidatePath("/akun");
    return { ok: true };
  }

  const { data: customer } = await supabase.from("customers").select("email, email_verified_at").eq("id", userId).maybeSingle();
  if (!customer?.email || !customer.email_verified_at) {
    return { error: "Verifikasi email Anda dulu. Kode untuk menghapus nomor terverifikasi dikirim ke email." };
  }
  const sent = await sendPhoneRemovalCode(userId, customer.email, phoneId);
  return sent.ok ? { ok: true, needsCode: true } : sent;
}

export async function confirmRemovePhone(phoneId: unknown, code: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (typeof phoneId !== "string" || typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return { error: "Kode terdiri dari 6 angka." };
  }
  const res = await removeVerifiedPhone(userId, phoneId, code);
  if (res.ok) revalidatePath("/akun");
  return res;
}

/* ------------------------------------------------------------------ Email change */

export async function requestEmailChange(_prev: Result, formData: FormData): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const newEmail = String(formData.get("new_email") ?? "").trim().toLowerCase();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!newEmail || newEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { error: "Isi email baru yang valid." };
  if (reason.length > 500) return { error: "Alasan maksimal 500 karakter." };

  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("email").eq("id", userId).maybeSingle();
  if (customer?.email === newEmail) return { error: "Email baru sama dengan email saat ini." };

  const { error } = await supabase.from("email_change_requests").insert({
    customer_id: userId,
    old_email: customer?.email ?? null,
    new_email: newEmail,
    reason: reason || null,
  });
  if (error) {
    if (error.code === "23505") return { error: "Masih ada pengajuan yang menunggu persetujuan." };
    console.error("requestEmailChange failed", error.message);
    return { error: "Pengajuan belum terkirim. Silakan coba lagi." };
  }
  revalidatePath("/akun");
  revalidatePath("/admin/customers");
  return { ok: true };
}

export async function cancelEmailChange(): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const supabase = await createClient();
  await supabase.from("email_change_requests").delete().eq("customer_id", userId).eq("status", "pending");
  revalidatePath("/akun");
  return { ok: true };
}
