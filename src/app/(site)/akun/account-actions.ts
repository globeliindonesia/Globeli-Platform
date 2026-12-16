"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCustomerId } from "@/lib/customer";
import { MAX_PHONES, isSupportedCountry, toE164 } from "@/lib/intl-formats";
import {
  checkPurposeCode,
  createEmailChangeRequest,
  createPhoneChangeRequest,
  sendPurposeCode,
  verificationConfig,
  type PhoneChannel,
  type Result,
} from "@/lib/verification";
import {
  LOCKED_MESSAGE,
  checkCustomerPassword,
  findCustomerByEmail,
  isPhoneTakenByOther,
  passwordProblem,
  setCustomerPassword,
} from "@/lib/customer-auth";

/*
 * Contact details after sign-up (owner's rules, 2026-12-16):
 * - Phones: adding a number needs its OTP (verify-card). With two numbers, either can be removed right
 *   away (remove_my_phone keeps at least one verified number). A single number can't be removed: it is
 *   replaced through a request (OTP to the new number first) that an admin approves.
 * - Email: one address, replaced through a request (OTP to the new address first) that an admin approves.
 * - Password accounts can change their password here (current password required).
 * The new email / number is held by the browser between "send code" and "confirm": the code is bound
 * to that exact value, so confirming proves the customer owns it.
 */

const SIGNED_OUT = { error: "Sesi Anda berakhir. Silakan masuk lagi." };
const NOT_READY = { error: "Fitur ini sedang disiapkan. Silakan coba lagi nanti." };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isCode = (v: unknown): v is string => typeof v === "string" && /^\d{6}$/.test(v);
const isVia = (v: unknown): v is PhoneChannel => v === "sms" || v === "whatsapp";

function cleanReason(v: unknown): string | null | false {
  if (v == null) return null;
  if (typeof v !== "string") return false;
  const r = v.trim();
  if (r.length > 500) return false;
  return r || null;
}

/* ------------------------------------------------------------------ Phones */

export async function addPhone(country: unknown, number: unknown): Promise<Result & { id?: string }> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const phone = isSupportedCountry(country) && typeof number === "string" ? toE164(country, number) : null;
  if (!phone) return { error: "Nomor HP belum sesuai format negara yang dipilih." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("customer_phones").select("phone").eq("customer_id", userId);
  if ((existing ?? []).some((p) => p.phone === phone)) return { error: "Nomor ini sudah ada di akun Anda." };
  if ((existing ?? []).length >= MAX_PHONES) return { error: `Maksimal ${MAX_PHONES} nomor HP.` };
  if (await isPhoneTakenByOther(phone, userId)) return { error: "Nomor ini sudah terverifikasi di akun lain." };
  const { count: pendingChange } = await supabase
    .from("phone_change_requests")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", userId)
    .eq("status", "pending");
  if (pendingChange) return { error: "Masih ada pengajuan ganti nomor. Batalkan dulu untuk menambah nomor." };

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

/** Only when the account has two numbers; the last verified number always stays (DB check). */
export async function removePhone(phoneId: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (typeof phoneId !== "string") return { error: "Nomor tidak ditemukan." };
  const supabase = await createClient();
  const { count } = await supabase.from("customer_phones").select("id", { count: "exact", head: true }).eq("customer_id", userId);
  if ((count ?? 0) < 2) return { error: "Nomor satu-satunya tidak bisa dihapus. Pakai \"Ganti nomor\" atau tambah nomor lain dulu." };

  const { error } = await supabase.rpc("remove_my_phone", { p_phone_id: phoneId });
  if (error) {
    if (error.message.includes("last_verified_phone")) {
      return { error: "Verifikasi nomor lain dulu sebelum menghapus nomor ini." };
    }
    if (error.message.includes("not_found")) return { error: "Nomor tidak ditemukan." };
    console.error("removePhone failed", error.message);
    return { error: "Nomor belum terhapus. Silakan coba lagi." };
  }
  revalidatePath("/akun");
  return { ok: true };
}

/** Single-number accounts: the number to replace, and the new one in E.164. */
async function phoneChangeInput(userId: string, country: unknown, number: unknown) {
  const newPhone = isSupportedCountry(country) && typeof number === "string" ? toE164(country, number) : null;
  if (!newPhone) return { error: "Nomor HP belum sesuai format negara yang dipilih." } as const;
  const supabase = await createClient();
  const { data: phones } = await supabase.from("customer_phones").select("id, phone").eq("customer_id", userId);
  if (!phones || phones.length !== 1) {
    return { error: "Ganti nomor lewat admin hanya untuk akun dengan satu nomor. Tambah atau hapus nomor langsung saja." } as const;
  }
  const current = phones[0];
  if (current.phone === newPhone) return { error: "Nomor baru sama dengan nomor saat ini." } as const;
  if (await isPhoneTakenByOther(newPhone, userId)) return { error: "Nomor ini sudah terverifikasi di akun lain." } as const;
  return { newPhone, current } as const;
}

export async function startPhoneChange(country: unknown, number: unknown, via: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!verificationConfig().phone) return NOT_READY;
  const input = await phoneChangeInput(userId, country, number);
  if ("error" in input) return { error: input.error };
  return sendPurposeCode(userId, "change", "phone", input.newPhone, isVia(via) ? via : "whatsapp");
}

export async function confirmPhoneChange(country: unknown, number: unknown, reason: unknown, code: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!verificationConfig().phone) return NOT_READY;
  if (!isCode(code)) return { error: "Kode terdiri dari 6 angka." };
  const why = cleanReason(reason);
  if (why === false) return { error: "Alasan maksimal 500 karakter." };
  const input = await phoneChangeInput(userId, country, number);
  if ("error" in input) return { error: input.error };

  const checked = await checkPurposeCode(userId, "change", "phone", input.newPhone, code);
  if (checked.error) return checked;
  const res = await createPhoneChangeRequest({
    userId,
    phoneId: input.current.id,
    oldPhone: input.current.phone,
    newPhone: input.newPhone,
    reason: why,
  });
  if (res.ok) {
    revalidatePath("/akun");
    revalidatePath("/admin/customers");
  }
  return res;
}

export async function cancelPhoneChange(): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const supabase = await createClient();
  await supabase.from("phone_change_requests").delete().eq("customer_id", userId).eq("status", "pending");
  revalidatePath("/akun");
  revalidatePath("/admin/customers");
  return { ok: true };
}

/* ------------------------------------------------------------------ Email change */

async function emailChangeInput(userId: string, newEmail: unknown) {
  const email = typeof newEmail === "string" ? newEmail.trim().toLowerCase() : "";
  if (!email || email.length > 200 || !EMAIL_RE.test(email)) return { error: "Isi email baru yang valid." } as const;
  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("email").eq("id", userId).maybeSingle();
  if (customer?.email === email) return { error: "Email baru sama dengan email saat ini." } as const;
  const other = await findCustomerByEmail(email);
  if (other && other.id !== userId) return { error: "Email ini sudah dipakai akun lain." } as const;
  return { email, oldEmail: customer?.email ?? null } as const;
}

export async function startEmailChange(newEmail: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!verificationConfig().email) return NOT_READY;
  const input = await emailChangeInput(userId, newEmail);
  if ("error" in input) return { error: input.error };
  return sendPurposeCode(userId, "change", "email", input.email);
}

export async function confirmEmailChange(newEmail: unknown, reason: unknown, code: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!verificationConfig().email) return NOT_READY;
  if (!isCode(code)) return { error: "Kode terdiri dari 6 angka." };
  const why = cleanReason(reason);
  if (why === false) return { error: "Alasan maksimal 500 karakter." };
  const input = await emailChangeInput(userId, newEmail);
  if ("error" in input) return { error: input.error };

  const checked = await checkPurposeCode(userId, "change", "email", input.email, code);
  if (checked.error) return checked;
  const res = await createEmailChangeRequest({ userId, oldEmail: input.oldEmail, newEmail: input.email, reason: why });
  if (res.ok) {
    revalidatePath("/akun");
    revalidatePath("/admin/customers");
  }
  return res;
}

export async function cancelEmailChange(): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const supabase = await createClient();
  await supabase.from("email_change_requests").delete().eq("customer_id", userId).eq("status", "pending");
  revalidatePath("/akun");
  revalidatePath("/admin/customers");
  return { ok: true };
}

/* ------------------------------------------------------------------ Password (email / phone accounts) */

export type PasswordState = Result & { fieldErrors?: Record<string, string> };

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("new_password_confirm") ?? "");

  const fieldErrors: Record<string, string> = {};
  if (!current) fieldErrors.current_password = "Isi password saat ini.";
  const problem = passwordProblem(next);
  if (problem) fieldErrors.new_password = problem;
  else if (next === current) fieldErrors.new_password = "Password baru harus berbeda dari yang lama.";
  if (!fieldErrors.new_password && next !== confirm) fieldErrors.new_password_confirm = "Konfirmasi password tidak sama.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const check = await checkCustomerPassword(userId, current);
  if (check === "none") return NOT_READY;
  if (check === "locked") return { error: LOCKED_MESSAGE };
  if (check === "wrong") return { fieldErrors: { current_password: "Password saat ini salah." } };

  const saved = await setCustomerPassword(userId, next);
  if (saved.error) return { error: saved.error };
  return { ok: true };
}
