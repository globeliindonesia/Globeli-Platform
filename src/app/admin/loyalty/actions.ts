"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { loyaltyError } from "@/lib/loyalty-labels";
import { formatIDR, parseIDR } from "@/lib/money";
import { getSiteSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export type LoyaltyFormState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function revalidateLoyalty() {
  revalidatePath("/admin/loyalty", "layout");
  revalidatePath("/admin/customers", "layout");
  revalidatePath("/akun", "layout");
}

/** Emails a customer about their top-up / withdrawal. Never throws. */
async function notifyCustomer(customerId: string, subject: string, lines: string[]) {
  const supabase = await createClient();
  const { data: c } = await supabase.from("customers").select("full_name, email").eq("id", customerId).maybeSingle();
  if (!c?.email) return;
  const settings = await getSiteSettings();
  const name = c.full_name || "Pelanggan";
  await sendEmail({
    to: c.email,
    subject,
    replyTo: settings.contact_email ?? undefined,
    text: [`Halo ${name},`, "", ...lines].join("\n"),
    html: emailLayout(subject, `<p>Halo ${escapeHtml(name)},</p>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("")}`),
  });
}

/** Whole number from a form field ("1.250" → 1250); null when empty or not a number. */
function wholeNumber(raw: FormDataEntryValue | null): number | null {
  const digits = String(raw ?? "").replace(/[^0-9]/g, "");
  if (!digits || digits.length > 10) return null;
  return Number(digits);
}

export async function saveLoyaltySettings(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const pointValue = parseIDR(fd.get("point_value_idr"));
  const idrPerPoint = parseIDR(fd.get("idr_per_point"));
  const signup = wholeNumber(fd.get("signup_bonus_points"));
  const referral = wholeNumber(fd.get("referral_purchase_bonus_points"));
  const minConvert = wholeNumber(fd.get("min_points_to_convert"));
  const minWithdrawal = parseIDR(fd.get("min_withdrawal_idr"));
  const topupMin = parseIDR(fd.get("topup_min_idr"));
  const topupMax = parseIDR(fd.get("topup_max_idr"));

  if (!pointValue || pointValue < 100 || pointValue > 1_000_000) return { error: "Nilai 1 poin Rp100–Rp1.000.000." };
  if (!idrPerPoint || idrPerPoint < 1000 || idrPerPoint > 10_000_000) return { error: "Belanja per 1 poin Rp1.000–Rp10.000.000." };
  if (signup === null || signup > 100_000) return { error: "Bonus daftar 0–100.000 poin." };
  if (referral === null || referral > 100_000) return { error: "Bonus ajak teman 0–100.000 poin." };
  if (!minConvert || minConvert > 1_000_000) return { error: "Minimal tukar 1–1.000.000 poin." };
  if (!minWithdrawal || minWithdrawal < 1000 || minWithdrawal > 10_000_000) return { error: "Minimum pencairan Rp1.000–Rp10.000.000." };
  if (!topupMin || topupMin < 1000 || !topupMax || topupMax > 100_000_000 || topupMax < topupMin) {
    return { error: "Batas top up: minimal Rp1.000, maksimal Rp100.000.000, dan maksimal ≥ minimal." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("loyalty_settings")
    .update({
      points_enabled: fd.get("points_enabled") === "on",
      referral_enabled: fd.get("referral_enabled") === "on",
      point_value_idr: pointValue,
      idr_per_point: idrPerPoint,
      signup_bonus_points: signup,
      referral_purchase_bonus_points: referral,
      min_points_to_convert: minConvert,
      min_withdrawal_idr: minWithdrawal,
      topup_min_idr: topupMin,
      topup_max_idr: topupMax,
    })
    .eq("id", 1);
  if (error) {
    console.error("saveLoyaltySettings failed", error.message);
    return { error: "Gagal menyimpan pengaturan." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Pengaturan tersimpan." };
}

/** Confirm a top-up (with the amount actually received) or reject it, then email the customer. */
export async function reviewTopup(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const id = text(fd, "id");
  const decision = text(fd, "decision");
  const note = text(fd, "note");
  if (!UUID.test(id) || !["confirm", "reject"].includes(decision)) return { error: "Permintaan tidak valid." };
  if (note.length > 600) return { error: "Catatan maksimal 600 karakter." };
  if (decision === "reject" && note.length < 3) return { error: "Tulis alasan penolakan untuk pelanggan." };
  const amount = decision === "confirm" ? parseIDR(fd.get("amount")) : null;
  if (decision === "confirm" && (!amount || amount > 1_000_000_000)) return { error: "Isi jumlah yang benar-benar masuk." };

  const supabase = await createClient();
  const { data: t } = await supabase.from("wallet_topups").select("customer_id, code, amount_idr").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("review_topup", {
    p_id: id,
    p_confirm: decision === "confirm",
    p_amount: amount ?? undefined,
    p_note: note || undefined,
  });
  if (error) return { error: loyaltyError(error.message) };

  if (t) {
    const received = formatIDR(amount ?? t.amount_idr);
    await notifyCustomer(
      t.customer_id,
      decision === "confirm" ? `Top up ${received} masuk ke saldo` : `Top up ${t.code} ditolak`,
      decision === "confirm"
        ? [`Top up ${t.code} sebesar ${received} sudah masuk ke Saldo Borderlink Anda.`, ...(note ? [`Catatan: ${note}`] : [])]
        : [`Top up ${t.code} (${formatIDR(t.amount_idr)}) belum bisa kami konfirmasi.`, `Alasan: ${note}`],
    );
  }
  revalidateLoyalty();
  return { ok: true, message: decision === "confirm" ? `${formatIDR(amount ?? 0)} masuk ke saldo pelanggan.` : "Top up ditolak." };
}

export async function reviewWithdrawal(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const id = text(fd, "id");
  const decision = text(fd, "decision");
  const note = text(fd, "note");
  if (!UUID.test(id) || !["paid", "reject"].includes(decision)) return { error: "Permintaan tidak valid." };
  if (note.length > 600) return { error: "Catatan maksimal 600 karakter." };
  if (decision === "reject" && note.length < 3) return { error: "Tulis alasan penolakan untuk pelanggan." };

  const supabase = await createClient();
  const { data: w } = await supabase.from("withdrawal_requests").select("customer_id, amount_idr").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("review_withdrawal", { p_id: id, p_paid: decision === "paid", p_note: note });
  if (error) return { error: loyaltyError(error.message) };

  if (w) {
    const amount = formatIDR(w.amount_idr);
    await notifyCustomer(
      w.customer_id,
      decision === "paid" ? `Pencairan ${amount} sudah ditransfer` : `Pencairan ${amount} ditolak`,
      decision === "paid"
        ? [`Pencairan saldo ${amount} sudah kami transfer.`, ...(note ? [`Catatan: ${note}`] : [])]
        : [`Pencairan saldo ${amount} ditolak dan saldonya sudah dikembalikan ke akun Anda.`, `Alasan: ${note}`],
    );
  }
  revalidateLoyalty();
  return { ok: true, message: decision === "paid" ? "Ditandai sudah ditransfer." : "Ditolak, saldo dikembalikan." };
}

/** Manual wallet or point correction for one customer (positive or negative). */
export async function adjustBalance(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const customer = text(fd, "customer_id");
  const kind = text(fd, "kind");
  const sign = text(fd, "sign") === "minus" ? -1 : 1;
  const amount = parseIDR(fd.get("amount"));
  const note = text(fd, "note");
  if (!UUID.test(customer) || !["wallet", "points"].includes(kind)) return { error: "Permintaan tidak valid." };
  if (!amount) return { error: "Isi jumlah." };
  if (kind === "points" && amount > 1_000_000) return { error: "Maksimal 1.000.000 poin." };
  if (kind === "wallet" && amount > 100_000_000) return { error: "Maksimal Rp100.000.000." };
  if (note.length < 3 || note.length > 300) return { error: "Catatan 3–300 karakter (terlihat oleh pelanggan)." };

  const supabase = await createClient();
  const { error } =
    kind === "wallet"
      ? await supabase.rpc("adjust_wallet", { p_customer: customer, p_amount: sign * amount, p_note: note })
      : await supabase.rpc("adjust_points", { p_customer: customer, p_points: sign * amount, p_note: note });
  if (error) return { error: loyaltyError(error.message) };
  revalidateLoyalty();
  return { ok: true, message: "Tersimpan." };
}
