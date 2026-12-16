"use server";

import { revalidatePath } from "next/cache";
import { getCustomerId } from "@/lib/customer";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { loyaltyError, REFERRAL_CODE_PATTERN, WITHDRAWAL_METHODS } from "@/lib/loyalty-labels";
import { formatIDR, parseIDR } from "@/lib/money";
import { getSiteSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string; message?: string };

const SIGNED_OUT: FormState = { error: "Sesi Anda berakhir. Silakan masuk lagi." };
const UUID = /^[0-9a-f-]{36}$/i;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
/** Whole number of points from a form field ("1.250" → 1250). */
const pointsFrom = (fd: FormData, k: string) => Number(str(fd, k).replace(/[^\d]/g, "") || "0");

/** A new customer enters a friend's referral code (if they did not during sign-up). */
export async function applyReferralCode(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const code = str(fd, "code").replace(/\s/g, "").toUpperCase();
  if (!REFERRAL_CODE_PATTERN.test(code)) return { error: "Kode terdiri dari BL + 6 huruf/angka, mis. BL7KQ2XM." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_referral_code", { p_code: code });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true, message: "Kode tersimpan. Teman Anda dapat bonus poin saat pesanan pertama Anda selesai." };
}

/** Points → Saldo Borderlink (minimum and value from CMS → Loyalty, checked again in the database). */
export async function convertPoints(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const points = pointsFrom(fd, "points");
  if (!Number.isInteger(points) || points < 1 || points > 10_000_000) return { error: "Isi jumlah poin." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_points", { p_points: points });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true, message: `${points.toLocaleString("id-ID")} poin ditukar. ${formatIDR(data ?? 0)} masuk ke Saldo Borderlink.` };
}

/** Customer asks to top up saldo by manual transfer; staff confirm it in CMS → Loyalty → Top up. */
export async function requestTopup(_prev: FormState, fd: FormData): Promise<FormState> {
  const customerId = await getCustomerId();
  if (!customerId) return SIGNED_OUT;
  const amount = parseIDR(str(fd, "amount"));
  if (!amount) return { error: "Isi jumlah top up." };
  const supabase = await createClient();
  const { data: code, error } = await supabase.rpc("request_topup", { p_amount: amount });
  if (error || !code) return { error: loyaltyError(error?.message) };

  // Heads-up for the team (CMS → Pengaturan → email). Never blocks the customer.
  const [settings, { data: c }] = await Promise.all([
    getSiteSettings(),
    supabase.from("customers").select("full_name, email").eq("id", customerId).maybeSingle(),
  ]);
  if (settings.contact_email) {
    const who = c?.full_name || c?.email || "Pelanggan";
    await sendEmail({
      to: settings.contact_email,
      subject: `[Top up] ${code} · ${formatIDR(amount)} · ${who}`,
      replyTo: c?.email ?? undefined,
      text: `${who} mengajukan top up saldo ${formatIDR(amount)} dengan kode ${code}.\n\nCek mutasi rekening, lalu konfirmasi di CMS → Loyalty → Top up.`,
      html: emailLayout(
        `Top up ${escapeHtml(code)}`,
        `<p><b>${escapeHtml(who)}</b> mengajukan top up saldo <b>${escapeHtml(formatIDR(amount))}</b> dengan kode <b>${escapeHtml(code)}</b>.</p><p>Cek mutasi rekening, lalu konfirmasi di CMS → Loyalty → Top up.</p>`,
      ),
    });
  }
  revalidatePath("/akun", "layout");
  return { ok: true, message: `Top up ${code} dibuat. Transfer ${formatIDR(amount)} dan tulis ${code} di berita transfer.` };
}

export async function cancelTopup(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const id = str(fd, "id");
  if (!UUID.test(id)) return { error: "Top up tidak ditemukan." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_topup", { p_id: id });
  if (error) return { error: loyaltyError(error.message) };
  revalidatePath("/akun", "layout");
  return { ok: true };
}

/** Cash out saldo to a bank account or e-wallet (minimum from CMS → Loyalty). */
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

/** Accept a quote, optionally using points (discount) and saldo. The database caps both. */
export async function acceptQuote(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getCustomerId())) return SIGNED_OUT;
  const id = str(fd, "request_id");
  if (!UUID.test(id)) return { error: "Pesanan tidak ditemukan." };
  const usePoints = fd.get("use_points") === "on" ? pointsFrom(fd, "points_amount") : 0;
  const useWallet = fd.get("use_wallet") === "on" ? (parseIDR(str(fd, "wallet_amount")) ?? 0) : 0;
  if (!Number.isInteger(usePoints) || usePoints < 0 || usePoints > 10_000_000) return { error: "Jumlah poin tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_quote", { p_request_id: id, p_use_wallet: useWallet, p_use_points: usePoints });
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
