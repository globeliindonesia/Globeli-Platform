"use server";

import { revalidatePath } from "next/cache";
import { getCustomerId } from "@/lib/customer";
import { toE164 } from "@/lib/intl-formats";
import { loyaltyError, REFERRAL_CODE_PATTERN, WITHDRAWAL_METHODS } from "@/lib/loyalty-labels";
import { parseIDR } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string; message?: string };

const SIGNED_OUT: FormState = { error: "Sesi Anda berakhir. Silakan masuk lagi." };
const UUID = /^[0-9a-f-]{36}$/i;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Redeem points for a reward. Pulsa / paket data need a target number. */
export async function redeemReward(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const rewardId = str(fd, "reward_id");
  if (!UUID.test(rewardId)) return { error: "Hadiah tidak ditemukan." };
  const phoneRaw = str(fd, "target_phone");
  const phone = phoneRaw ? toE164("ID", phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Nomor HP Indonesia belum valid. Contoh: 0812 3456 7890" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("redeem_reward", { p_reward_id: rewardId, p_target_phone: phone ?? undefined });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true, message: "Berhasil ditukar. Tim kami memproses hadiah Anda, biasanya dalam 1×24 jam kerja." };
}

/** A new customer enters a friend's referral code. */
export async function applyReferralCode(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const code = str(fd, "code").replace(/\s/g, "").toUpperCase();
  if (!REFERRAL_CODE_PATTERN.test(code)) return { error: "Kode terdiri dari BL + 6 huruf/angka, mis. BL7KQ2XM." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_referral_code", { p_code: code });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true, message: "Kode tersimpan. Bonus masuk setelah profil lengkap dan nomor HP terverifikasi." };
}

/** Cash out wallet balance (only after a completed order; checked again in the database). */
export async function requestWithdrawal(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const amount = parseIDR(str(fd, "amount"));
  const method = str(fd, "method");
  const provider = str(fd, "provider");
  const accountNumber = str(fd, "account_number").replace(/[\s-]/g, "");
  const accountName = str(fd, "account_name");
  if (!amount) return { error: "Isi jumlah pencairan." };
  if (!(method in WITHDRAWAL_METHODS)) return { error: "Pilih rekening bank atau e-wallet." };
  if (provider.length < 2 || provider.length > 60) return { error: "Isi nama bank atau e-wallet." };
  if (!/^[0-9]{5,30}$/.test(accountNumber)) return { error: "Nomor rekening / akun hanya angka (5–30 digit)." };
  if (accountName.length < 2 || accountName.length > 120) return { error: "Isi nama pemilik rekening." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_withdrawal", {
    p_amount: amount,
    p_method: method,
    p_provider: provider,
    p_account_number: accountNumber,
    p_account_name: accountName,
  });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true, message: "Pengajuan pencairan terkirim. Kami transfer dalam 1–3 hari kerja." };
}

/** Accept a quote, optionally paying part of it with wallet balance. */
export async function acceptQuote(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const id = str(fd, "request_id");
  if (!UUID.test(id)) return { error: "Pesanan tidak ditemukan." };
  const useWallet = fd.get("use_wallet") === "on" ? (parseIDR(str(fd, "wallet_amount")) ?? 0) : 0;
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_quote", { p_request_id: id, p_use_wallet: useWallet });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true };
}

export async function declineQuote(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const id = str(fd, "request_id");
  if (!UUID.test(id)) return { error: "Pesanan tidak ditemukan." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_quote", { p_request_id: id });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true };
}
