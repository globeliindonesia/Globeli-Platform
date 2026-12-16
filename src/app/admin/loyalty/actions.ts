"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { loyaltyError, REWARD_CATEGORIES } from "@/lib/loyalty-labels";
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

/** Emails a customer about their redemption / withdrawal. Never throws. */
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

export async function saveLoyaltySettings(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const idrPerPoint = parseIDR(fd.get("idr_per_point"));
  const signup = parseIDR(fd.get("referral_signup_bonus_idr"));
  const purchase = parseIDR(fd.get("referral_purchase_bonus_idr"));
  const minWithdrawal = parseIDR(fd.get("min_withdrawal_idr"));
  if (!idrPerPoint || idrPerPoint < 100 || idrPerPoint > 10_000_000) return { error: "Nilai per poin Rp100–Rp10.000.000." };
  if (signup === null || purchase === null || signup > 1_000_000 || purchase > 1_000_000) {
    return { error: "Bonus referral Rp0–Rp1.000.000." };
  }
  if (!minWithdrawal || minWithdrawal < 1000 || minWithdrawal > 10_000_000) return { error: "Minimum pencairan Rp1.000–Rp10.000.000." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("loyalty_settings")
    .update({
      points_enabled: fd.get("points_enabled") === "on",
      idr_per_point: idrPerPoint,
      referral_enabled: fd.get("referral_enabled") === "on",
      referral_signup_bonus_idr: signup,
      referral_purchase_bonus_idr: purchase,
      min_withdrawal_idr: minWithdrawal,
    })
    .eq("id", 1);
  if (error) {
    console.error("saveLoyaltySettings failed", error.message);
    return { error: "Gagal menyimpan pengaturan." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Pengaturan tersimpan." };
}

/** Create (no id) or update a reward. */
export async function saveReward(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const id = text(fd, "id");
  const title = text(fd, "title");
  const description = text(fd, "description");
  const category = text(fd, "category");
  const points = Number(text(fd, "points_cost"));
  const stockRaw = text(fd, "stock");
  const stock = stockRaw === "" ? null : Number(stockRaw);
  const sortOrder = Number(text(fd, "sort_order") || "0");

  if (id && !UUID.test(id)) return { error: "Hadiah tidak valid." };
  if (title.length < 2 || title.length > 120) return { error: "Nama hadiah 2–120 karakter." };
  if (description.length > 600) return { error: "Deskripsi maksimal 600 karakter." };
  if (!(REWARD_CATEGORIES as readonly string[]).includes(category)) return { error: "Pilih kategori." };
  if (!Number.isInteger(points) || points < 1 || points > 1_000_000) return { error: "Harga poin 1–1.000.000." };
  if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 100_000)) return { error: "Stok 0–100.000, atau kosongkan." };
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 10_000) return { error: "Urutan tidak valid." };

  const row = {
    title,
    description: description || null,
    category,
    points_cost: points,
    needs_phone: fd.get("needs_phone") === "on",
    stock,
    is_active: fd.get("is_active") === "on",
    sort_order: sortOrder,
  };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("rewards").update(row).eq("id", id) : await supabase.from("rewards").insert(row);
  if (error) {
    console.error("saveReward failed", error.message);
    return { error: "Gagal menyimpan hadiah." };
  }
  revalidateLoyalty();
  return { ok: true, message: id ? "Hadiah diperbarui." : "Hadiah ditambahkan." };
}

export async function deleteReward(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Hadiah tidak valid." };
  const supabase = await createClient();
  // Past redemptions keep their title (reward_id is set to null on delete).
  const { error } = await supabase.from("rewards").delete().eq("id", id);
  if (error) {
    console.error("deleteReward failed", error.message);
    return { error: "Gagal menghapus hadiah." };
  }
  revalidateLoyalty();
  return { ok: true, message: "Hadiah dihapus." };
}

export async function reviewRedemption(_prev: LoyaltyFormState, fd: FormData): Promise<LoyaltyFormState> {
  await requirePermission("loyalty");
  const id = text(fd, "id");
  const decision = text(fd, "decision");
  const note = text(fd, "note");
  if (!UUID.test(id) || !["fulfill", "reject"].includes(decision)) return { error: "Permintaan tidak valid." };
  if (note.length > 600) return { error: "Catatan maksimal 600 karakter." };
  if (decision === "reject" && note.length < 3) return { error: "Tulis alasan penolakan untuk pelanggan." };

  const supabase = await createClient();
  const { data: rd } = await supabase.from("reward_redemptions").select("customer_id, reward_title, points").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("review_redemption", { p_id: id, p_fulfill: decision === "fulfill", p_note: note });
  if (error) return { error: loyaltyError(error.message) };

  if (rd) {
    await notifyCustomer(
      rd.customer_id,
      decision === "fulfill" ? `Hadiah terkirim: ${rd.reward_title}` : `Penukaran dibatalkan: ${rd.reward_title}`,
      decision === "fulfill"
        ? [`Penukaran ${rd.reward_title} sudah kami proses.`, ...(note ? [`Catatan: ${note}`] : [])]
        : [`Penukaran ${rd.reward_title} dibatalkan dan ${rd.points} poin sudah dikembalikan.`, `Alasan: ${note}`],
    );
  }
  revalidateLoyalty();
  return { ok: true, message: decision === "fulfill" ? "Ditandai terkirim." : "Dibatalkan, poin dikembalikan." };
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
