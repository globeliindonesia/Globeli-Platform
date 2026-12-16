"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { siteBaseUrl } from "@/lib/loyalty";
import { formatIDR, parseIDR } from "@/lib/money";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { getSiteSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import type { RequestMessage } from "@/types/database";

/** Staff reply in a request chat. Emails the customer when this starts a new reply round. */
export async function sendStaffMessage(requestId: string, body: string): Promise<{ error?: string; message?: RequestMessage }> {
  const profile = await requirePermission("requests");
  const text = typeof body === "string" ? body.trim() : "";
  if (!text || text.length > 2000) return { error: "Pesan 1–2000 karakter." };
  if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) return { error: "Permintaan tidak valid." };

  const supabase = await createClient();
  const { data: last } = await supabase
    .from("request_messages")
    .select("sender_role")
    .eq("request_id", requestId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("request_messages")
    .insert({ request_id: requestId, sender_role: "staff", sender_id: profile.id, body: text })
    .select("*")
    .single();
  if (error) {
    console.error("sendStaffMessage failed", error.message);
    return { error: "Pesan belum terkirim. Silakan coba lagi." };
  }

  // One email per reply round, not per message.
  if (last?.sender_role !== "staff") {
    const { data: r } = await supabase.from("shopping_requests").select("code, full_name, email, user_id").eq("id", requestId).maybeSingle();
    if (r?.email && r.user_id) {
      const base =
        process.env.NEXT_PUBLIC_SITE_URL ??
        (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
      const link = `${base}/akun/permintaan/${r.code}`;
      const settings = await getSiteSettings();
      await sendEmail({
        to: r.email,
        subject: `Balasan baru untuk ${r.code}`,
        replyTo: settings.contact_email ?? undefined,
        text: `Halo ${r.full_name},\n\nTim ${SITE.brand} membalas permintaan ${r.code}:\n\n${text}\n\nBalas lewat chat: ${link}`,
        html: emailLayout(
          `Balasan baru untuk ${escapeHtml(r.code)}`,
          `<p>Halo ${escapeHtml(r.full_name)},</p><p>Tim ${SITE.brand} membalas permintaan Anda:</p><blockquote style="margin:12px 0;padding:12px 16px;background:#f4f4f5;border-radius:12px;white-space:pre-line">${escapeHtml(text)}</blockquote><p><a href="${escapeHtml(link)}">Buka chat</a></p>`,
        ),
      });
    }
  }
  return { message: data };
}

export type QuoteState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f-]{36}$/i;

/** Staff sends (or updates) the all-in quote. Status becomes "Penawaran dikirim"; the customer is emailed. */
export async function saveQuote(_prev: QuoteState, fd: FormData): Promise<QuoteState> {
  await requirePermission("requests");
  const id = String(fd.get("id") ?? "");
  const total = parseIDR(fd.get("total"));
  const days = Number(fd.get("valid_days") ?? 0);
  const notify = fd.get("notify") === "on";
  if (!UUID.test(id)) return { error: "Permintaan tidak valid." };
  if (!total || total < 1000) return { error: "Isi total penawaran dalam rupiah." };
  if (!Number.isInteger(days) || days < 0 || days > 60) return { error: "Masa berlaku 0–60 hari." };

  const supabase = await createClient();
  const { data: r } = await supabase.from("shopping_requests").select("code, full_name, email, user_id, status").eq("id", id).maybeSingle();
  if (!r) return { error: "Permintaan tidak ditemukan." };
  if (!["new", "discussing", "quoted"].includes(r.status)) {
    return { error: "Penawaran hanya bisa diubah sebelum pelanggan menyetujuinya." };
  }
  const validUntil = days > 0 ? new Date(Date.now() + days * 24 * 3600 * 1000).toISOString() : null;
  const { error } = await supabase
    .from("shopping_requests")
    .update({ quoted_total_idr: total, quote_valid_until: validUntil, status: "quoted" })
    .eq("id", id);
  if (error) {
    console.error("saveQuote failed", error.message);
    return { error: "Gagal menyimpan penawaran." };
  }

  let emailed = false;
  if (notify && r.email) {
    const settings = await getSiteSettings();
    const base = siteBaseUrl();
    const link = `${base}/akun/permintaan/${r.code}`;
    const action = r.user_id
      ? `Setujui penawaran di akun Anda: ${link}`
      : `Balas WhatsApp atau email ini untuk menyetujui.${base ? ` Buat akun dengan email ini agar pesanan tercatat di riwayat Anda: ${base}/masuk` : ""}`;
    const res = await sendEmail({
      to: r.email,
      subject: `Penawaran ${r.code}: ${formatIDR(total)}`,
      replyTo: settings.contact_email ?? undefined,
      text: `Halo ${r.full_name},\n\nPenawaran all-in untuk ${r.code}: ${formatIDR(total)} (barang, jasa, dan ongkir).${validUntil ? ` Berlaku ${days} hari.` : ""}\n\n${action}`,
      html: emailLayout(
        `Penawaran ${escapeHtml(r.code)}`,
        `<p>Halo ${escapeHtml(r.full_name)},</p><p>Penawaran all-in untuk pesanan Anda (barang, jasa, dan ongkir):</p><p style="font-size:26px;font-weight:700;margin:12px 0">${formatIDR(total)}</p>${validUntil ? `<p>Berlaku ${days} hari.</p>` : ""}<p>${r.user_id ? `<a href="${escapeHtml(link)}">Lihat dan setujui penawaran</a>` : "Balas WhatsApp atau email ini untuk menyetujui."}</p>`,
      ),
    });
    emailed = res;
  }

  revalidatePath("/admin/requests", "layout");
  revalidatePath("/akun", "layout");
  return { ok: true, message: emailed ? "Penawaran tersimpan dan email terkirim." : "Penawaran tersimpan." };
}

/** Staff records the transfer they received; status becomes "Lunas". */
export async function recordPayment(_prev: QuoteState, fd: FormData): Promise<QuoteState> {
  await requirePermission("requests");
  const id = String(fd.get("id") ?? "");
  const amount = parseIDR(fd.get("amount"));
  if (!UUID.test(id)) return { error: "Permintaan tidak valid." };
  if (amount === null) return { error: "Isi jumlah yang diterima." };

  const supabase = await createClient();
  const { data: r } = await supabase.from("shopping_requests").select("status, quoted_total_idr").eq("id", id).maybeSingle();
  if (!r) return { error: "Permintaan tidak ditemukan." };
  if (!["quoted", "accepted"].includes(r.status)) return { error: "Pembayaran dicatat setelah penawaran dikirim / disetujui." };
  const { error } = await supabase.from("shopping_requests").update({ paid_amount_idr: amount, status: "paid" }).eq("id", id);
  if (error) {
    console.error("recordPayment failed", error.message);
    return { error: "Gagal menyimpan pembayaran." };
  }
  revalidatePath("/admin/requests", "layout");
  revalidatePath("/akun", "layout");
  return { ok: true, message: "Pembayaran tercatat. Status: Lunas." };
}
