import "server-only";
import { SITE } from "@/lib/site";

/**
 * Transactional email via Resend (RESEND_API_KEY + EMAIL_FROM, server-only).
 * Never throws: email is a courtesy, the request is already saved.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string; html: string; replyTo?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
    });
    if (!res.ok) console.error("Resend failed", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("Resend failed", e);
    return false;
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded wrapper: orange hairline, title, body paragraphs (already escaped HTML), footer. */
export function emailLayout(title: string, bodyHtml: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#161617">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="height:6px;background:linear-gradient(90deg,#ff9d01,#ff7401,#fe4b01)"></td></tr>
<tr><td style="padding:36px">
<p style="margin:0;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#ff7401;font-weight:700">${SITE.brand}</p>
<h1 style="margin:16px 0 16px;font-size:22px;line-height:1.3">${title}</h1>
<div style="font-size:15px;line-height:1.65;color:#3a3a3d">${bodyHtml}</div>
</td></tr></table>
<p style="margin:20px 0 0;font-size:12px;color:#8a8a93">${SITE.brand} · ${SITE.tagline}</p>
</td></tr></table></body></html>`;
}
