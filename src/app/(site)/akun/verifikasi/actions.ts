"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCustomerId } from "@/lib/customer";
import {
  checkEmailCode,
  checkPhoneCode,
  sendEmailCode,
  sendPhoneCode,
  type PhoneChannel,
  type Result,
} from "@/lib/verification";

/*
 * The target (email / phone number) always comes from the customer's own rows,
 * read with their session (RLS), never from the browser.
 */

const SIGNED_OUT: Result = { error: "Sesi Anda berakhir. Silakan masuk lagi." };
const isCode = (v: unknown): v is string => typeof v === "string" && /^\d{6}$/.test(v);

async function ownEmail(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("email, email_verified_at").eq("id", userId).maybeSingle();
  return data;
}

async function ownPhone(userId: string, phoneId: unknown) {
  if (typeof phoneId !== "string") return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("customer_phones")
    .select("id, phone, verified_at")
    .eq("id", phoneId)
    .eq("customer_id", userId)
    .maybeSingle();
  return data;
}

export async function requestEmailCode(): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const row = await ownEmail(userId);
  if (!row?.email) return { error: "Isi email Anda dulu di halaman akun." };
  if (row.email_verified_at) return { ok: true };
  return sendEmailCode(userId, row.email);
}

export async function confirmEmailCode(code: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!isCode(code)) return { error: "Kode terdiri dari 6 angka." };
  const row = await ownEmail(userId);
  if (!row?.email) return { error: "Isi email Anda dulu di halaman akun." };
  const res = await checkEmailCode(userId, row.email, code);
  if (res.ok) {
    // Guest orders made with this email now show up in the account.
    const supabase = await createClient();
    await supabase.rpc("claim_guest_requests");
    revalidatePath("/akun", "layout");
  }
  return res;
}

export async function requestPhoneCode(phoneId: unknown, channel: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  const row = await ownPhone(userId, phoneId);
  if (!row) return { error: "Nomor tidak ditemukan." };
  if (row.verified_at) return { ok: true };
  const ch: PhoneChannel = channel === "whatsapp" ? "whatsapp" : "sms";
  return sendPhoneCode(userId, row.phone, ch);
}

export async function confirmPhoneCode(phoneId: unknown, code: unknown): Promise<Result> {
  const userId = await getCustomerId();
  if (!userId) return SIGNED_OUT;
  if (!isCode(code)) return { error: "Kode terdiri dari 6 angka." };
  const row = await ownPhone(userId, phoneId);
  if (!row) return { error: "Nomor tidak ditemukan." };
  const res = await checkPhoneCode(userId, row.id, row.phone, code);
  if (res.ok) {
    // Guest orders made with this (primary) number now show up in the account.
    const supabase = await createClient();
    await supabase.rpc("claim_guest_requests");
    revalidatePath("/akun", "layout");
  }
  return res;
}
