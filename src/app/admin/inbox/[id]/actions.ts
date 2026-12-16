"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { getSiteSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { INQUIRY_STATUSES } from "../labels";

export type ReplyState = { ok?: boolean; error?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const text = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/**
 * Staff reply. "email" sends the text to the visitor's email (Resend); "whatsapp" only logs it
 * (the browser opens WhatsApp with the text); "note" is an internal note.
 */
export async function replyInquiry(_prev: ReplyState, formData: FormData): Promise<ReplyState> {
  const profile = await requirePermission("inbox");
  const id = text(formData, "id");
  const channel = text(formData, "channel");
  const body = text(formData, "body");
  if (!UUID.test(id)) return { error: "Pesan tidak valid." };
  if (channel !== "email" && channel !== "whatsapp" && channel !== "note") return { error: "Pilih cara membalas." };
  if (!body || body.length > 4000) return { error: "Tulis balasan (maks. 4000 karakter)." };

  const supabase = await createClient();
  const { data: q } = await supabase.from("inquiries").select("*").eq("id", id).maybeSingle();
  if (!q) return { error: "Pesan tidak ditemukan." };
  if (channel !== "note" && channel !== q.contact_channel) return { error: "Balas lewat kontak yang diisi pengunjung." };

  if (channel === "email") {
    const settings = await getSiteSettings();
    const sent = await sendEmail({
      to: q.contact,
      subject: `Balasan dari ${SITE.brand}`,
      replyTo: settings.contact_email ?? undefined,
      text: `Halo ${q.full_name},\n\n${body}\n\n---\nPertanyaan Anda:\n${q.message}\n\nSalam,\nTim ${SITE.brand}`,
      html: emailLayout(
        `Balasan dari ${SITE.brand}`,
        `<p>Halo ${escapeHtml(q.full_name)},</p><p style="white-space:pre-line">${escapeHtml(body)}</p><p style="margin-top:20px;color:#8a8f98;font-size:13px">Pertanyaan Anda:</p><blockquote style="margin:8px 0;padding:12px 16px;background:#f4f4f5;border-radius:12px;white-space:pre-line;font-size:13px">${escapeHtml(q.message)}</blockquote><p style="margin-top:24px">Salam,<br>Tim ${SITE.brand}</p>`,
      ),
    });
    if (!sent) return { error: "Email belum bisa dikirim (pengiriman email belum disiapkan). Balas manual, lalu simpan sebagai catatan." };
  }

  const { error } = await supabase.from("inquiry_replies").insert({ inquiry_id: id, staff_id: profile.id, channel, body });
  if (error) return { error: "Balasan belum tersimpan. Coba lagi." };
  if (q.status === "new" && channel !== "note") await supabase.from("inquiries").update({ status: "in_progress" }).eq("id", id);

  revalidatePath("/admin/inbox", "layout");
  return { ok: true };
}

export async function updateInquiryStatus(_prev: ReplyState, formData: FormData): Promise<ReplyState> {
  await requirePermission("inbox");
  const id = text(formData, "id");
  const status = INQUIRY_STATUSES.find((s) => s === text(formData, "status"));
  const notes = text(formData, "staff_notes");
  if (!UUID.test(id) || !status) return { error: "Data tidak valid." };
  if (notes.length > 2000) return { error: "Catatan terlalu panjang." };

  const supabase = await createClient();
  const { error } = await supabase.from("inquiries").update({ status, staff_notes: notes || null }).eq("id", id);
  if (error) return { error: "Gagal menyimpan. Coba lagi." };
  revalidatePath("/admin/inbox", "layout");
  return { ok: true };
}
