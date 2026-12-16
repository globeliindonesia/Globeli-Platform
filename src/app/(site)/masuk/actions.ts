"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/customer";
import {
  AUTH_NOT_READY,
  LOCKED_MESSAGE,
  checkCustomerPassword,
  clearPendingStep,
  completeRegistration,
  createPasswordCustomer,
  customerAuthEnabled,
  deleteUnfinishedAccount,
  findCustomerByEmail,
  findCustomerByPhone,
  getAccountContacts,
  isPhoneTakenByOther,
  isTestLoginEmail,
  methodLabel,
  passwordProblem,
  readPendingStep,
  referralCodeExists,
  setCustomerPassword,
  setPendingStep,
  startCustomerSession,
} from "@/lib/customer-auth";
import { isSupportedCountry, toE164, usesPostalCode, validateAddress, type AddressKey } from "@/lib/intl-formats";
import { REFERRAL_CODE_PATTERN, REFERRAL_COOKIE } from "@/lib/loyalty-labels";
import {
  checkEmailCode,
  checkPhoneCode,
  checkPurposeCode,
  markContactVerified,
  sendEmailCode,
  sendPhoneCode,
  sendPurposeCode,
  verificationConfig,
  type Channel,
  type Result,
} from "@/lib/verification";

/*
 * Shopper sign-in and sign-up. All of these are public endpoints: every input is validated here,
 * and who is signing in between steps comes only from the signed cookie (customer-auth.ts).
 */

export type AuthFormState = { error?: string; fieldErrors?: Record<string, string> };

const PROVIDERS = ["google", "facebook"] as const;
type Provider = (typeof PROVIDERS)[number];

const EXPIRED = "Langkah ini sudah kedaluwarsa. Silakan ulangi dari awal.";
const isEmail = (v: string) => v.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isCode = (v: unknown): v is string => typeof v === "string" && /^\d{6}$/.test(v);

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function rememberReferral(code: string) {
  (await cookies()).set(REFERRAL_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/* ------------------------------------------------------------------ Google / Facebook */

/** Starts Google / Facebook sign-in. Public endpoint: provider and next are validated. */
export async function signInWithProvider(formData: FormData) {
  const provider = String(formData.get("provider") ?? "") as Provider;
  const next = safeNextPath(formData.get("next"));
  if (!PROVIDERS.includes(provider)) redirect("/masuk?error=provider");

  // Invite link (/undang/CODE): remember the friend's code; /auth/callback applies it after sign-up.
  const ref = String(formData.get("ref") ?? "").trim().toUpperCase();
  if (REFERRAL_CODE_PATTERN.test(ref)) await rememberReferral(ref);

  const supabase = await createClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      scopes: provider === "facebook" ? "email public_profile" : undefined,
    },
  });

  if (error || !data.url) {
    console.error("OAuth start failed", provider, error?.message);
    redirect(`/masuk?error=start&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}

export async function signOutCustomer() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/* ------------------------------------------------------------------ Email / phone + password */

function readIdentifier(formData: FormData): { channel: Channel; target: string } | { error: string } {
  if (text(formData, "mode") === "phone") {
    const country = text(formData, "phone_country");
    const e164 = isSupportedCountry(country) ? toE164(country, text(formData, "phone")) : null;
    return e164 ? { channel: "phone", target: e164 } : { error: "Nomor HP belum sesuai format negara yang dipilih." };
  }
  const email = text(formData, "email").toLowerCase();
  return isEmail(email) ? { channel: "email", target: email } : { error: "Isi email yang valid." };
}

function channelReady(channel: Channel): string | null {
  const config = verificationConfig();
  if (!customerAuthEnabled()) return AUTH_NOT_READY;
  if (!config[channel]) {
    return channel === "email"
      ? "Kode lewat email sedang disiapkan. Coba pakai nomor HP."
      : "Kode lewat SMS / WhatsApp sedang disiapkan. Coba pakai email.";
  }
  return null;
}

/** Step 1 of signing in: email or number + password. Step 2 (the code) is /masuk/verifikasi. */
export async function startPasswordLogin(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const id = readIdentifier(formData);
  if ("error" in id) return { error: id.error };
  const password = String(formData.get("password") ?? "");
  if (!password) return { error: "Isi password Anda." };
  const next = safeNextPath(formData.get("next"));
  if (id.channel === "email" && isTestLoginEmail(id.target)) return testAccountSignIn(id.target, password, next);
  const notReady = channelReady(id.channel);
  if (notReady) return { error: notReady };

  const account = id.channel === "email" ? await findCustomerByEmail(id.target) : await findCustomerByPhone(id.target);
  if (!account) {
    return {
      error:
        id.channel === "email"
          ? "Email ini belum terdaftar. Buat akun dulu di tab Daftar."
          : "Nomor HP ini belum terdaftar atau belum diverifikasi. Coba masuk dengan email.",
    };
  }
  // The sign-in method is fixed by how the account was created.
  if (account.provider !== "email") {
    const m = methodLabel(account.provider);
    return { error: `Akun ini terdaftar lewat ${m}. Silakan masuk dengan tombol ${m} di bawah.` };
  }
  const pw = await checkCustomerPassword(account.id, password);
  if (pw === "locked") return { error: LOCKED_MESSAGE };
  if (pw === "none") return { error: 'Akun ini belum punya password. Pakai "Lupa password" untuk membuatnya.' };
  if (pw === "wrong") return { error: "Password salah. Periksa lagi, atau pakai \"Lupa password\"." };

  // Registration never finished: confirm email + number first.
  if (!account.completed) {
    await setPendingStep({ k: "signup", u: account.id, n: next });
    redirect("/masuk/verifikasi");
  }
  await setPendingStep({ k: "login", u: account.id, c: id.channel, t: id.target, n: next });
  redirect("/masuk/verifikasi");
}

/**
 * Developer test shoppers (CUSTOMER_TEST_LOGIN_EMAILS, temporary): Supabase password sign-in, no OTP.
 * Only shopper accounts get in; a CMS account with the same email is signed out again.
 */
async function testAccountSignIn(email: string, password: string, next: string): Promise<AuthFormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Email atau password salah." };
  const { data: customer } = await supabase.from("customers").select("id").eq("id", data.user.id).maybeSingle();
  if (!customer) {
    await supabase.auth.signOut();
    return { error: "Email atau password salah." };
  }
  redirect(next);
}

/* ------------------------------------------------------------------ Registration */

const GENDERS = ["male", "female"] as const;

/** Creates a password account with the full profile; then /masuk/verifikasi confirms email + number. */
export async function registerCustomer(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const config = verificationConfig();
  if (!customerAuthEnabled() || !config.email || !config.phone) return { error: AUTH_NOT_READY };

  const errors: Record<string, string> = {};
  const fullName = text(formData, "full_name").replace(/\s+/g, " ");
  const gender = text(formData, "gender");
  const birthPlace = text(formData, "birth_place");
  const birthDate = text(formData, "birth_date");
  const email = text(formData, "email").toLowerCase();
  const phoneCountry = text(formData, "phone_country");
  const phone = isSupportedCountry(phoneCountry) ? toE164(phoneCountry, text(formData, "phone")) : null;
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("password_confirm") ?? "");
  const referral = text(formData, "referral_code").replace(/\s/g, "").toUpperCase();
  const next = safeNextPath(formData.get("next"));

  if (fullName.length < 2 || fullName.length > 120) errors.full_name = "Isi nama lengkap sesuai identitas.";
  if (!GENDERS.includes(gender as (typeof GENDERS)[number])) errors.gender = "Pilih jenis kelamin.";
  if (!birthPlace) errors.birth_place = "Isi tempat lahir.";
  else if (birthPlace.length > 120) errors.birth_place = "Terlalu panjang.";
  const d = new Date(`${birthDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(d.getTime()) || d < new Date("1900-01-01") || d > new Date()) {
    errors.birth_date = "Isi tanggal lahir yang valid.";
  }
  if (!isEmail(email)) errors.email = "Isi email yang valid.";
  if (!phone) errors.phone = "Nomor HP belum sesuai format negara yang dipilih.";

  // Address (one, the default; more can be added later in the account).
  const country = text(formData, "address_country");
  const keys: AddressKey[] = ["address", "address_line2", "district", "city", "province", "postal_code"];
  let address: Record<AddressKey, string | null> | null = null;
  if (!isSupportedCountry(country)) errors["address.country"] = "Pilih negara.";
  else {
    const input = Object.fromEntries(keys.map((k) => [k, text(formData, `address_${k}`)]));
    const { errors: addrErrors, values } = validateAddress(country, input);
    if (!values.address) addrErrors.address ??= "Isi alamat lengkap.";
    else if (values.address.length < 5) addrErrors.address ??= "Alamat terlalu pendek.";
    if (!values.postal_code && usesPostalCode(country)) addrErrors.postal_code ??= "Isi kode pos.";
    for (const [k, msg] of Object.entries(addrErrors)) errors[`address.${k}`] = msg;
    address = Object.fromEntries(keys.map((k) => [k, values[k] ?? null])) as Record<AddressKey, string | null>;
  }

  const pwProblem = passwordProblem(password);
  if (pwProblem) errors.password = pwProblem;
  else if (password !== confirm) errors.password_confirm = "Konfirmasi password belum sama.";
  if (referral && !REFERRAL_CODE_PATTERN.test(referral)) errors.referral_code = "Kode terdiri dari BL + 6 huruf/angka, mis. BL7KQ2XM.";
  if (formData.get("agree") !== "on") errors.agree = "Centang persetujuan syarat & ketentuan.";

  if (Object.keys(errors).length) return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };

  // Existing accounts
  const existing = await findCustomerByEmail(email);
  if (existing) {
    if (existing.provider !== "email") {
      const m = methodLabel(existing.provider);
      errors.email = `Email ini sudah terdaftar lewat ${m}. Silakan masuk dengan ${m}.`;
    } else if (existing.completed) {
      errors.email = "Email ini sudah terdaftar. Silakan masuk.";
    } else {
      // An earlier registration that was never confirmed: start over.
      await deleteUnfinishedAccount(existing);
    }
  }
  if (phone && (await isPhoneTakenByOther(phone, null))) errors.phone = "Nomor HP ini sudah dipakai akun lain.";
  if (referral && !errors.referral_code && !(await referralCodeExists(referral))) errors.referral_code = "Kode referral tidak ditemukan.";
  if (Object.keys(errors).length) return { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: errors };

  const created = await createPasswordCustomer(email, password, {
    fullName,
    gender: gender as "male" | "female",
    birthPlace,
    birthDate,
    phone: phone!,
    address: {
      label: "Rumah",
      recipient_name: fullName,
      country_code: country,
      address: address!.address ?? "",
      address_line2: address!.address_line2,
      district: address!.district,
      city: address!.city,
      province: address!.province,
      postal_code: address!.postal_code ?? "",
    },
  });
  if (!created.id) {
    return created.error?.includes("sudah terdaftar")
      ? { error: "Mohon periksa kembali isian yang ditandai.", fieldErrors: { email: created.error } }
      : { error: created.error ?? "Akun belum bisa dibuat. Silakan coba lagi." };
  }

  if (referral) await rememberReferral(referral);
  await setPendingStep({ k: "signup", u: created.id, n: next });
  redirect("/masuk/verifikasi");
}

/* ------------------------------------------------------------------ Codes (registration / sign-in / reset) */

/** Sends the code for the pending step. Registration: `channel` picks email or the number. */
export async function sendStepCode(channel: unknown, via: unknown): Promise<Result> {
  const step = await readPendingStep();
  if (!step) return { error: EXPIRED };
  const v = via === "sms" ? "sms" : "whatsapp";

  if (step.k === "signup") {
    const acc = await getAccountContacts(step.u);
    if (!acc) return { error: EXPIRED };
    if (channel === "phone") {
      const p = acc.phones[0];
      if (!p) return { error: "Nomor HP tidak ditemukan." };
      if (p.verified_at) return { ok: true };
      if (await isPhoneTakenByOther(p.phone, step.u)) return { error: "Nomor HP ini sudah dipakai akun lain." };
      return sendPhoneCode(step.u, p.phone, v);
    }
    if (!acc.customer.email) return { error: "Email tidak ditemukan." };
    if (acc.customer.email_verified_at) return { ok: true };
    return sendEmailCode(step.u, acc.customer.email);
  }
  return sendPurposeCode(step.u, step.k, step.c, step.t, v);
}

/**
 * Confirms a code. Registration: once email AND number are confirmed, the account is finished and
 * signed in. Sign-in: signs in. Reset: unlocks the new-password form.
 */
export async function confirmStepCode(channel: unknown, code: unknown): Promise<Result> {
  const step = await readPendingStep();
  if (!step) return { error: EXPIRED };
  if (!isCode(code)) return { error: "Kode terdiri dari 6 angka." };

  if (step.k === "signup") {
    const acc = await getAccountContacts(step.u);
    if (!acc) return { error: EXPIRED };
    const p = acc.phones[0];
    let res: Result;
    if (channel === "phone") {
      if (!p) return { error: "Nomor HP tidak ditemukan." };
      res = await checkPhoneCode(step.u, p.id, p.phone, code);
    } else {
      if (!acc.customer.email) return { error: "Email tidak ditemukan." };
      res = await checkEmailCode(step.u, acc.customer.email, code);
    }
    if (!res.ok) return res;

    const after = await getAccountContacts(step.u);
    const done = Boolean(after?.customer.email_verified_at) && Boolean(after?.phones.length) && after!.phones.every((x) => x.verified_at);
    if (!done) return { ok: true };
    await completeRegistration(step.u);
    await signInAndFinish(step.u, step.n);
    return { ok: true };
  }

  const res = await checkPurposeCode(step.u, step.k, step.c, step.t, code);
  if (!res.ok) return res;
  await markContactVerified(step.u, step.c, step.t);

  if (step.k === "reset") {
    await setPendingStep({ k: "reset", u: step.u, c: step.c, t: step.t, v: 1 });
    return { ok: true };
  }
  await signInAndFinish(step.u, step.n);
  return { ok: true };
}

/** Creates the session, applies a remembered referral code, links guest orders, and redirects. */
async function signInAndFinish(userId: string, next: string): Promise<never> {
  const session = await startCustomerSession(userId);
  if (!session.supabase) redirect(`/masuk?error=session`);
  const jar = await cookies();
  const ref = jar.get(REFERRAL_COOKIE)?.value;
  if (ref) {
    jar.delete(REFERRAL_COOKIE);
    if (REFERRAL_CODE_PATTERN.test(ref)) {
      const { error } = await session.supabase.rpc("apply_referral_code", { p_code: ref });
      if (error && !/already_referred|own_code|not_new/.test(error.message)) console.error("apply_referral_code failed", error.message);
    }
  }
  await session.supabase.rpc("claim_guest_requests");
  await clearPendingStep();
  redirect(safeNextPath(next));
}

/* ------------------------------------------------------------------ Forgot password */

export async function startPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const id = readIdentifier(formData);
  if ("error" in id) return { error: id.error };
  const notReady = channelReady(id.channel);
  if (notReady) return { error: notReady };

  const account = id.channel === "email" ? await findCustomerByEmail(id.target) : await findCustomerByPhone(id.target);
  if (!account) {
    return { error: id.channel === "email" ? "Email ini belum terdaftar." : "Nomor HP ini belum terdaftar atau belum diverifikasi." };
  }
  if (account.provider !== "email") {
    const m = methodLabel(account.provider);
    return { error: `Akun ini masuk lewat ${m} dan tidak memakai password. Silakan masuk dengan ${m}.` };
  }
  await setPendingStep({ k: "reset", u: account.id, c: id.channel, t: id.target });
  redirect("/masuk/verifikasi");
}

export async function completePasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const step = await readPendingStep();
  if (!step || step.k !== "reset" || step.v !== 1) return { error: EXPIRED };
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("password_confirm") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { fieldErrors: { password: problem } };
  if (password !== confirm) return { fieldErrors: { password_confirm: "Konfirmasi password belum sama." } };

  const saved = await setCustomerPassword(step.u, password);
  if (saved.error) return { error: saved.error };

  const acc = await getAccountContacts(step.u);
  if (!acc?.customer.profile_completed_at) {
    // Registration was never finished: confirm the remaining contact first.
    await setPendingStep({ k: "signup", u: step.u, n: "/akun" });
    redirect("/masuk/verifikasi");
  }
  await signInAndFinish(step.u, "/akun");
  return {};
}

/** Leaves a pending step (e.g. "Daftar ulang" on the code screen). */
export async function cancelPendingStep(tab: unknown): Promise<void> {
  await clearPendingStep();
  redirect(tab === "daftar" ? "/masuk?tab=daftar" : "/masuk");
}
