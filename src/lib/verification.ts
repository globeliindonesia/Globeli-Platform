import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE } from "@/lib/site";

/**
 * One-time codes for verifying a customer's email and phone numbers.
 *
 * - Email: we generate a 6-digit code, store an HMAC of it in public.verification_codes
 *   (server-only table) and send it with Resend.
 * - Phone: Twilio Verify generates, sends (SMS or WhatsApp) and checks the code; we only
 *   log the send for rate limiting.
 * Only the service-role client may set customers.email_verified_at and
 * customer_phones.verified_at (a DB trigger resets them for everyone else). The same codes sign
 * customers in (password accounts), reset passwords and confirm a new email / number before an
 * admin approves the change (see src/lib/customer-auth.ts).
 *
 * Env (server-only, "sensitive" in Vercel):
 *   SUPABASE_SECRET_KEY                       service-role key, also the HMAC key
 *   RESEND_API_KEY, EMAIL_FROM                e.g. EMAIL_FROM="b'OrderLink <noreply@yourdomain.com>"
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID
 */

export type Channel = "email" | "phone";
export type PhoneChannel = "sms" | "whatsapp";
export type Result = { ok?: true; error?: string };

const CODE_TTL_MIN = 10;
const RESEND_AFTER_SEC = 60;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

export function verificationConfig() {
  const db = Boolean(process.env.SUPABASE_SECRET_KEY);
  return {
    email: db && Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    phone:
      db &&
      Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID),
  };
}

const NOT_READY = "Verifikasi belum aktif. Silakan coba lagi nanti.";

function hashCode(userId: string, target: string, code: string) {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "")
    .update(`${userId}:${target}:${code}`)
    .digest("hex");
}

function sameHash(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Rate limit: one send per minute per target, and a few per hour per user + channel. */
async function checkRateLimit(userId: string, channel: Channel, target: string): Promise<string | null> {
  const db = createAdminClient();
  if (!db) return NOT_READY;
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("verification_codes")
    .select("created_at, target")
    .eq("user_id", userId)
    .eq("channel", channel)
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  if (error) return "Maaf, terjadi kendala. Silakan coba lagi.";
  const lastForTarget = data.find((r) => r.target === target);
  const last = lastForTarget ? new Date(lastForTarget.created_at).getTime() : 0;
  const wait = Math.ceil((last + RESEND_AFTER_SEC * 1000 - Date.now()) / 1000);
  if (wait > 0) return `Tunggu ${wait} detik sebelum meminta kode baru.`;
  if (data.length >= MAX_SENDS_PER_HOUR * (channel === "phone" ? 2 : 1)) return "Terlalu banyak permintaan kode. Coba lagi dalam 1 jam.";
  return null;
}

/* ------------------------------------------------------------------ Email */

/**
 * Issues a 6-digit email code. `target` names what the code is for: the email address itself
 * (verifying it) or an action key such as "remove-phone:<id>".
 */
async function issueEmailCode(userId: string, email: string, target: string, heading: string): Promise<Result> {
  if (!verificationConfig().email) return { error: NOT_READY };
  const limited = await checkRateLimit(userId, "email", target);
  if (limited) return { error: limited };

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const db = createAdminClient()!;
  const { error } = await db.from("verification_codes").insert({
    user_id: userId,
    channel: "email",
    target,
    code_hash: hashCode(userId, target, code),
    expires_at: new Date(Date.now() + CODE_TTL_MIN * 60 * 1000).toISOString(),
  });
  if (error) {
    console.error("issueEmailCode insert failed", error.message);
    return { error: "Kode belum terkirim. Silakan coba lagi." };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: `${code} adalah kode ${SITE.brand} Anda`,
      text: `${heading}: ${code}\n\nBerlaku ${CODE_TTL_MIN} menit. Jangan bagikan kode ini kepada siapa pun, termasuk tim kami.\n\n${SITE.brand} · ${SITE.tagline}`,
      html: emailHtml(code, heading),
    }),
  });
  if (!res.ok) {
    console.error("Resend failed", res.status, await res.text().catch(() => ""));
    return { error: "Email belum terkirim. Silakan coba lagi." };
  }
  return { ok: true };
}

async function consumeEmailCode(userId: string, target: string, code: string): Promise<Result> {
  if (!verificationConfig().email) return { error: NOT_READY };
  const db = createAdminClient()!;
  const { data: row } = await db
    .from("verification_codes")
    .select("*")
    .eq("user_id", userId)
    .eq("channel", "email")
    .eq("target", target)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!row || !row.code_hash || new Date(row.expires_at).getTime() < Date.now()) {
    return { error: "Kode sudah kedaluwarsa. Minta kode baru." };
  }
  if (row.attempts >= MAX_ATTEMPTS) return { error: "Terlalu banyak percobaan. Minta kode baru." };
  if (!sameHash(row.code_hash, hashCode(userId, target, code))) {
    await db.from("verification_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    return { error: "Kode salah. Periksa lagi email Anda." };
  }
  await db.from("verification_codes").update({ consumed_at: new Date().toISOString() }).eq("id", row.id);
  return { ok: true };
}

export function sendEmailCode(userId: string, email: string): Promise<Result> {
  return issueEmailCode(userId, email, email, "Kode verifikasi email Anda");
}

export async function checkEmailCode(userId: string, email: string, code: string): Promise<Result> {
  const res = await consumeEmailCode(userId, email, code);
  if (!res.ok) return res;
  const { error } = await createAdminClient()!
    .from("customers")
    .update({ email_verified_at: new Date().toISOString() })
    .eq("id", userId)
    .eq("email", email);
  return error ? { error: "Maaf, terjadi kendala. Silakan coba lagi." } : { ok: true };
}

/* ------------------------------------------------------------------ Phone (Twilio Verify) */

async function twilio(path: string, body: Record<string, string>) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID!;
  const res = await fetch(`https://verify.twilio.com/v2/Services/${service}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
  return { ok: res.ok, status: res.status, json };
}

export async function sendPhoneCode(userId: string, phone: string, channel: PhoneChannel): Promise<Result> {
  if (!verificationConfig().phone) return { error: NOT_READY };
  const limited = await checkRateLimit(userId, "phone", phone);
  if (limited) return { error: limited };

  const res = await twilio("Verifications", { To: phone, Channel: channel, Locale: "id" });
  if (!res.ok) {
    console.error("Twilio send failed", res.status, res.json.message);
    return { error: channel === "whatsapp" ? "Kode belum terkirim lewat WhatsApp. Coba lewat SMS." : "SMS belum terkirim. Periksa nomor Anda lalu coba lagi." };
  }
  await createAdminClient()!.from("verification_codes").insert({
    user_id: userId,
    channel: "phone",
    target: phone,
    expires_at: new Date(Date.now() + CODE_TTL_MIN * 60 * 1000).toISOString(),
  });
  return { ok: true };
}

/** Checks a phone code with Twilio (and our attempt counter) without touching customer_phones. */
async function consumePhoneCode(userId: string, phone: string, code: string): Promise<Result> {
  if (!verificationConfig().phone) return { error: NOT_READY };
  const db = createAdminClient()!;
  const { data: row } = await db
    .from("verification_codes")
    .select("id, attempts")
    .eq("user_id", userId)
    .eq("channel", "phone")
    .eq("target", phone)
    .is("consumed_at", null)
    .gte("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row) return { error: "Kode sudah kedaluwarsa. Minta kode baru." };
  if (row.attempts >= MAX_ATTEMPTS) return { error: "Terlalu banyak percobaan. Minta kode baru." };

  const res = await twilio("VerificationCheck", { To: phone, Code: code });
  if (!res.ok || res.json.status !== "approved") {
    await db.from("verification_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    return { error: res.status === 404 ? "Kode sudah kedaluwarsa. Minta kode baru." : "Kode salah. Periksa lagi pesan Anda." };
  }
  await db.from("verification_codes").update({ consumed_at: new Date().toISOString() }).eq("id", row.id);
  return { ok: true };
}

/** Sets customer_phones.verified_at. A number verified by another account is refused (unique index). */
async function markPhoneVerified(userId: string, phone: string): Promise<Result> {
  const { error } = await createAdminClient()!
    .from("customer_phones")
    .update({ verified_at: new Date().toISOString() })
    .eq("customer_id", userId)
    .eq("phone", phone);
  if (error?.code === "23505") return { error: "Nomor ini sudah terverifikasi di akun lain." };
  return error ? { error: "Maaf, terjadi kendala. Silakan coba lagi." } : { ok: true };
}

export async function checkPhoneCode(userId: string, _phoneId: string, phone: string, code: string): Promise<Result> {
  const res = await consumePhoneCode(userId, phone, code);
  return res.ok ? markPhoneVerified(userId, phone) : res;
}

/* ------------------------------------------------------------------ Sign-in, password reset, contact changes */

/**
 * Codes for signing in, resetting the password and changing contact details. Email codes are
 * stored under "<purpose>:<email>"; phone codes are checked by Twilio per number.
 * A confirmed code also marks that email / number as verified when it belongs to the account.
 */
export type Purpose = "login" | "reset" | "change";

const HEADINGS: Record<Purpose, string> = {
  login: "Kode masuk akun Anda",
  reset: "Kode untuk membuat password baru",
  change: "Kode verifikasi email baru Anda",
};

export function sendPurposeCode(
  userId: string,
  purpose: Purpose,
  channel: Channel,
  target: string,
  via: PhoneChannel = "whatsapp",
): Promise<Result> {
  return channel === "email"
    ? issueEmailCode(userId, target, `${purpose}:${target}`, HEADINGS[purpose])
    : sendPhoneCode(userId, target, via);
}

export async function checkPurposeCode(
  userId: string,
  purpose: Purpose,
  channel: Channel,
  target: string,
  code: string,
): Promise<Result> {
  if (channel === "email") return consumeEmailCode(userId, `${purpose}:${target}`, code);
  return consumePhoneCode(userId, target, code);
}

/** After a sign-in / reset code: the email or number just proved is marked verified (if it is the account's). */
export async function markContactVerified(userId: string, channel: Channel, target: string): Promise<void> {
  const db = createAdminClient();
  if (!db) return;
  if (channel === "email") {
    await db
      .from("customers")
      .update({ email_verified_at: new Date().toISOString() })
      .eq("id", userId)
      .eq("email", target)
      .is("email_verified_at", null);
  } else {
    await db
      .from("customer_phones")
      .update({ verified_at: new Date().toISOString() })
      .eq("customer_id", userId)
      .eq("phone", target)
      .is("verified_at", null);
  }
}

/** Phone change request (single-number accounts), created once the new number's code was confirmed. */
export async function createPhoneChangeRequest(input: {
  userId: string;
  phoneId: string;
  oldPhone: string;
  newPhone: string;
  reason: string | null;
}): Promise<Result> {
  const { error } = await createAdminClient()!.from("phone_change_requests").insert({
    customer_id: input.userId,
    phone_id: input.phoneId,
    old_phone: input.oldPhone,
    new_phone: input.newPhone,
    reason: input.reason,
    verified_at: new Date().toISOString(),
  });
  if (error?.code === "23505") return { error: "Masih ada pengajuan yang menunggu persetujuan." };
  if (error) {
    console.error("createPhoneChangeRequest failed", error.message);
    return { error: "Pengajuan belum terkirim. Silakan coba lagi." };
  }
  return { ok: true };
}

/** Email change request, created once the new address's code was confirmed. */
export async function createEmailChangeRequest(input: {
  userId: string;
  oldEmail: string | null;
  newEmail: string;
  reason: string | null;
}): Promise<Result> {
  const { error } = await createAdminClient()!.from("email_change_requests").insert({
    customer_id: input.userId,
    old_email: input.oldEmail,
    new_email: input.newEmail,
    reason: input.reason,
    verified_at: new Date().toISOString(),
  });
  if (error?.code === "23505") return { error: "Masih ada pengajuan yang menunggu persetujuan." };
  if (error) {
    console.error("createEmailChangeRequest failed", error.message);
    return { error: "Pengajuan belum terkirim. Silakan coba lagi." };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ Email template */

function emailHtml(code: string, heading: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#161617">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="height:6px;background:linear-gradient(90deg,#ff9d01,#ff7401,#fe4b01)"></td></tr>
<tr><td style="padding:36px 36px 8px">
<p style="margin:0;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#ff7401;font-weight:700">${SITE.brand}</p>
<h1 style="margin:16px 0 8px;font-size:22px;line-height:1.3">${heading}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#55555c">Masukkan kode ini di halaman ${SITE.brand} yang sedang Anda buka. Berlaku ${CODE_TTL_MIN} menit.</p>
</td></tr>
<tr><td style="padding:24px 36px"><div style="font-size:36px;letter-spacing:12px;font-weight:800;text-align:center;background:#fff4e6;border-radius:16px;padding:20px 0;color:#161617">${code}</div></td></tr>
<tr><td style="padding:0 36px 36px"><p style="margin:0;font-size:13px;line-height:1.6;color:#8a8a93">Jangan bagikan kode ini kepada siapa pun, termasuk tim kami. Abaikan email ini jika Anda tidak merasa mendaftar.</p></td></tr>
</table>
<p style="margin:20px 0 0;font-size:12px;color:#8a8a93">${SITE.brand} · ${SITE.tagline}</p>
</td></tr></table></body></html>`;
}
