"use server";

import { getCustomerId } from "@/lib/customer";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { formatPhone, isSupportedCountry, toE164 } from "@/lib/intl-formats";
import { getSiteSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export type InquiryState = { ok?: boolean; name?: string; error?: string; fieldErrors?: Record<string, string> };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const text = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Public: a visitor's question from the customer-service widget. Lands in CMS > Pesan masuk. */
export async function sendInquiry(_prev: InquiryState, formData: FormData): Promise<InquiryState> {
  // Honeypot: bots fill every field.
  if (text(formData, "website")) return { ok: true, name: "" };

  const fullName = text(formData, "full_name");
  const channel = text(formData, "contact_channel") === "email" ? "email" : "whatsapp";
  const message = text(formData, "message");
  const pagePath = text(formData, "page_path").slice(0, 300);
  const errors: Record<string, string> = {};

  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Tulis nama lengkap Anda.";
  let contact: string | null = null;
  if (channel === "email") {
    const email = text(formData, "email").toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) errors.email = "Email belum benar.";
    else contact = email;
  } else {
    const country = text(formData, "whatsapp_country");
    contact = isSupportedCountry(country) ? toE164(country, text(formData, "whatsapp")) : null;
    if (!contact) errors.whatsapp = "Nomor WhatsApp belum sesuai format negara yang dipilih.";
  }
  if (message.length < 2 || message.length > 2000) errors.message = "Tulis pertanyaan Anda (maks. 2000 karakter).";
  if (Object.keys(errors).length) return { fieldErrors: errors };

  const userId = await getCustomerId();
  const supabase = await createClient();
  const { error } = await supabase.from("inquiries").insert({
    full_name: fullName,
    contact_channel: channel,
    contact: contact as string,
    message,
    page_path: pagePath.startsWith("/") ? pagePath : null,
    user_id: userId,
  });
  if (error) {
    if (error.code === "P0001") return { error: "Anda sudah mengirim beberapa pesan. Tim kami akan segera menghubungi Anda." };
    console.error("sendInquiry failed", error.message);
    return { error: "Pesan belum terkirim. Silakan coba lagi." };
  }

  const settings = await getSiteSettings();
  const shown = channel === "email" ? (contact as string) : formatPhone(contact);
  const jobs: Promise<boolean>[] = [];
  if (settings.contact_email) {
    jobs.push(
      sendEmail({
        to: settings.contact_email,
        subject: `[Pertanyaan] ${fullName}`,
        replyTo: channel === "email" ? (contact as string) : undefined,
        text: `${fullName} · ${shown}\n\n${message}\n\nBalas lewat CMS → Pesan masuk.`,
        html: emailLayout(
          "Pertanyaan baru dari website",
          `<p><b>${escapeHtml(fullName)}</b> · ${escapeHtml(shown)}</p><blockquote style="margin:12px 0;padding:12px 16px;background:#f4f4f5;border-radius:12px;white-space:pre-line">${escapeHtml(message)}</blockquote><p>Balas lewat CMS → Pesan masuk.</p>`,
        ),
      }),
    );
  }
  if (channel === "email") {
    jobs.push(
      sendEmail({
        to: contact as string,
        subject: `Pertanyaan Anda sudah kami terima`,
        replyTo: settings.contact_email ?? undefined,
        text: `Halo ${fullName},\n\nTerima kasih sudah menghubungi ${SITE.brand}. Tim kami akan membalas lewat email ini paling lama 1 hari kerja.\n\nPertanyaan Anda:\n${message}\n\nSalam,\nTim ${SITE.brand}`,
        html: emailLayout(
          "Pertanyaan Anda sudah kami terima",
          `<p>Halo ${escapeHtml(fullName)},</p><p>Terima kasih sudah menghubungi ${SITE.brand}. Tim kami akan membalas lewat email ini <b>paling lama 1 hari kerja</b>.</p><blockquote style="margin:12px 0;padding:12px 16px;background:#f4f4f5;border-radius:12px;white-space:pre-line">${escapeHtml(message)}</blockquote><p style="margin-top:24px">Salam,<br>Tim ${SITE.brand}</p>`,
        ),
      }),
    );
  }
  await Promise.all(jobs);
  return { ok: true, name: fullName.split(" ")[0] };
}
