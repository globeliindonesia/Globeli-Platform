"use server";

import { requireStaff } from "@/lib/auth";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { getSiteSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import type { RequestMessage } from "@/types/database";

/** Staff reply in a request chat. Emails the customer when this starts a new reply round. */
export async function sendStaffMessage(requestId: string, body: string): Promise<{ error?: string; message?: RequestMessage }> {
  const profile = await requireStaff();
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
