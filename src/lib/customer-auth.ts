import "server-only";
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Channel } from "@/lib/verification";

/**
 * Shopper accounts with email / phone + password (next to Google / Facebook).
 *
 * - The Supabase user of such a customer has NO Supabase password. The password hash lives in
 *   public.customer_credentials (service role only), so the Supabase Auth API cannot be used to
 *   skip our second step.
 * - Signing in = our password check → a one-time code to the email or number they typed →
 *   only then a session, created with the service role (admin generateLink + verifyOtp).
 * - Between those steps a short-lived, HMAC-signed httpOnly cookie remembers who is signing in.
 * - The sign-in method is fixed by how the account was created (customers.signup_provider):
 *   password accounts can't use Google / Facebook and vice versa (/auth/callback checks the latter).
 *
 * Service role: needed because nobody is signed in yet (look-ups by email / number, creating the
 * user, the session). Every caller validates its input first.
 */

export const customerAuthEnabled = () => createAdminClient() !== null;

/* ------------------------------------------------------------------ Developer test shoppers (temporary) */

/**
 * Emails listed in CUSTOMER_TEST_LOGIN_EMAILS (comma-separated, unset = off) are developer test shoppers. They
 * have a normal Supabase password and sign in with it directly, without the OTP step, so the website can be tried
 * before the service role key, Resend and Twilio are set up. Only the accounts listed are affected; the password is
 * still checked by Supabase Auth. Remove the env var (and the accounts) before launch.
 */
function testLoginEmails(): string[] {
  return (process.env.CUSTOMER_TEST_LOGIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

export const testLoginEnabled = () => testLoginEmails().length > 0;
export const isTestLoginEmail = (email: string) => testLoginEmails().includes(email.trim().toLowerCase());

/* ------------------------------------------------------------------ Passwords */

export const PASSWORD_MIN = 8;

export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (password.length > 128) return "Password maksimal 128 karakter.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password harus berisi huruf dan angka.";
  return null;
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function derive(password: string, salt: Buffer, n = SCRYPT.N, r = SCRYPT.r, p = SCRYPT.p): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, SCRYPT.keylen, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const key = await derive(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

const MAX_FAILED = 5;
const LOCK_MIN = 15;

export async function setCustomerPassword(customerId: string, password: string): Promise<{ error?: string }> {
  const db = createAdminClient();
  if (!db) return { error: NOT_READY };
  const { error } = await db.from("customer_credentials").upsert({
    customer_id: customerId,
    password_hash: await hashPassword(password),
    failed_attempts: 0,
    locked_until: null,
    password_changed_at: new Date().toISOString(),
  });
  if (error) {
    console.error("setCustomerPassword failed", error.message);
    return { error: "Password belum tersimpan. Silakan coba lagi." };
  }
  return {};
}

/** "none" = the account has no password yet (use "Lupa password" to create one). */
export async function checkCustomerPassword(customerId: string, password: string): Promise<"ok" | "wrong" | "locked" | "none"> {
  const db = createAdminClient();
  if (!db) return "none";
  const { data: row } = await db.from("customer_credentials").select("*").eq("customer_id", customerId).maybeSingle();
  if (!row) return "none";
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) return "locked";
  if (await passwordMatches(password, row.password_hash)) {
    if (row.failed_attempts || row.locked_until) {
      await db.from("customer_credentials").update({ failed_attempts: 0, locked_until: null }).eq("customer_id", customerId);
    }
    return "ok";
  }
  const failed = row.failed_attempts + 1;
  const lock = failed >= MAX_FAILED;
  await db
    .from("customer_credentials")
    .update({
      failed_attempts: lock ? 0 : failed,
      locked_until: lock ? new Date(Date.now() + LOCK_MIN * 60 * 1000).toISOString() : null,
    })
    .eq("customer_id", customerId);
  return lock ? "locked" : "wrong";
}

export const LOCKED_MESSAGE = `Terlalu banyak percobaan. Coba lagi dalam ${LOCK_MIN} menit, atau pakai "Lupa password".`;

/* ------------------------------------------------------------------ Account look-up */

export type CustomerAccount = {
  id: string;
  email: string | null;
  /** "email" for password accounts, "google" / "facebook" for social sign-in. */
  provider: string;
  /** Registration finished (both codes confirmed) or onboarding done. */
  completed: boolean;
  emailVerified: boolean;
};

type CustomerRow = {
  id: string;
  email: string | null;
  signup_provider: string | null;
  profile_completed_at: string | null;
  email_verified_at: string | null;
};

const toAccount = (c: CustomerRow): CustomerAccount => ({
  id: c.id,
  email: c.email,
  provider: c.signup_provider ?? "email",
  completed: Boolean(c.profile_completed_at),
  emailVerified: Boolean(c.email_verified_at),
});

const CUSTOMER_COLUMNS = "id, email, signup_provider, profile_completed_at, email_verified_at";

export async function findCustomerByEmail(email: string): Promise<CustomerAccount | null> {
  const db = createAdminClient();
  if (!db) return null;
  const { data } = await db.from("customers").select(CUSTOMER_COLUMNS).eq("email", email.toLowerCase()).limit(5);
  const rows = data ?? [];
  // Prefer a password account, then a finished one.
  const pick =
    rows.find((r) => r.signup_provider === "email" && r.profile_completed_at) ??
    rows.find((r) => r.profile_completed_at) ??
    rows.find((r) => r.signup_provider === "email") ??
    rows[0];
  return pick ? toAccount(pick) : null;
}

/** By a verified number, or by the (unverified) number of a password account that is still being registered. */
export async function findCustomerByPhone(phone: string): Promise<CustomerAccount | null> {
  const db = createAdminClient();
  if (!db) return null;
  const { data: phones } = await db.from("customer_phones").select("customer_id, verified_at").eq("phone", phone).limit(10);
  const rows = phones ?? [];
  const ids = rows.map((r) => r.customer_id);
  if (!ids.length) return null;
  const { data: customers } = await db.from("customers").select(CUSTOMER_COLUMNS).in("id", ids);
  const byId = new Map((customers ?? []).map((c) => [c.id, c]));
  const verified = rows.find((r) => r.verified_at);
  if (verified) {
    const c = byId.get(verified.customer_id);
    return c ? toAccount(c) : null;
  }
  const pending = (customers ?? []).find((c) => c.signup_provider === "email" && !c.profile_completed_at);
  return pending ? toAccount(pending) : null;
}

export async function getAccountContacts(customerId: string) {
  const db = createAdminClient();
  if (!db) return null;
  const [{ data: customer }, { data: phones }] = await Promise.all([
    db.from("customers").select("id, full_name, email, email_verified_at, profile_completed_at, signup_provider").eq("id", customerId).maybeSingle(),
    db.from("customer_phones").select("id, phone, is_primary, verified_at").eq("customer_id", customerId).order("is_primary", { ascending: false }),
  ]);
  return customer ? { customer, phones: phones ?? [] } : null;
}

export async function isPhoneTakenByOther(phone: string, customerId: string | null): Promise<boolean> {
  const db = createAdminClient();
  if (!db) return false;
  const { data } = await db.from("customer_phones").select("customer_id").eq("phone", phone).not("verified_at", "is", null).limit(1);
  return Boolean(data?.length && data[0].customer_id !== customerId);
}

export async function referralCodeExists(code: string): Promise<boolean> {
  const db = createAdminClient();
  if (!db) return false;
  const { data } = await db.from("customers").select("id").eq("referral_code", code).limit(1);
  return Boolean(data?.length);
}

/** Display name of a sign-in method for messages. */
export function methodLabel(provider: string): string {
  return provider === "google" ? "Google" : provider === "facebook" ? "Facebook" : "email / nomor HP dan password";
}

/* ------------------------------------------------------------------ Creating an account */

const NOT_READY = "Pendaftaran dan masuk dengan email / nomor HP sedang disiapkan. Sementara, pakai Google atau Facebook.";
export const AUTH_NOT_READY = NOT_READY;

export type SignupProfile = {
  fullName: string;
  gender: "male" | "female";
  birthPlace: string;
  birthDate: string;
  phone: string;
  address: {
    label: string;
    recipient_name: string;
    country_code: string;
    address: string;
    address_line2: string | null;
    district: string | null;
    city: string | null;
    province: string | null;
    postal_code: string;
  };
};

/**
 * Creates the Supabase user (no Supabase password; user_metadata.account = "customer" makes the
 * insert trigger create a customers row), the profile, phone, address and password hash.
 * Any failure removes the half-made user again.
 */
export async function createPasswordCustomer(email: string, password: string, profile: SignupProfile): Promise<{ id?: string; error?: string }> {
  const db = createAdminClient();
  if (!db) return { error: NOT_READY };

  const { data, error } = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: profile.fullName, account: "customer" },
    app_metadata: { account: "customer" },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || /already been registered/i.test(error?.message ?? "")) {
      return { error: "Email ini sudah terdaftar. Silakan masuk." };
    }
    console.error("createPasswordCustomer: createUser failed", error?.message);
    return { error: "Akun belum bisa dibuat. Silakan coba lagi." };
  }
  const id = data.user.id;
  const undo = async (where: string, message: string) => {
    console.error(`createPasswordCustomer: ${where} failed`, message);
    await db.auth.admin.deleteUser(id);
    return { error: "Akun belum bisa dibuat. Silakan coba lagi." };
  };

  const { error: custErr } = await db
    .from("customers")
    .update({
      full_name: profile.fullName,
      gender: profile.gender,
      birth_place: profile.birthPlace,
      birth_date: profile.birthDate,
    })
    .eq("id", id);
  if (custErr) return undo("customer", custErr.message);

  const { error: phoneErr } = await db.from("customer_phones").insert({ customer_id: id, phone: profile.phone, is_primary: true });
  if (phoneErr) return undo("phone", phoneErr.message);

  const { error: addrErr } = await db.from("customer_addresses").insert({ ...profile.address, customer_id: id, is_default: true });
  if (addrErr) return undo("address", addrErr.message);

  const pw = await setCustomerPassword(id, password);
  if (pw.error) return undo("password", pw.error);
  return { id };
}

/** Removes a password account whose registration was never finished (so the email can sign up again). */
export async function deleteUnfinishedAccount(account: CustomerAccount): Promise<boolean> {
  if (account.provider !== "email" || account.completed) return false;
  const db = createAdminClient();
  if (!db) return false;
  const { error } = await db.auth.admin.deleteUser(account.id);
  if (error) console.error("deleteUnfinishedAccount failed", error.message);
  return !error;
}

/** Registration finished: both codes confirmed. Sets profile_completed_at (this awards the sign-up points). */
export async function completeRegistration(customerId: string): Promise<void> {
  await createAdminClient()
    ?.from("customers")
    .update({ profile_completed_at: new Date().toISOString() })
    .eq("id", customerId)
    .is("profile_completed_at", null);
}

/* ------------------------------------------------------------------ Session */

/**
 * Signs the browser in as this customer (sets the Supabase session cookies). Only call after the
 * password AND the one-time code were checked. Returns the signed-in server client.
 */
export async function startCustomerSession(
  customerId: string,
): Promise<{ supabase?: Awaited<ReturnType<typeof createClient>>; error?: string }> {
  const db = createAdminClient();
  if (!db) return { error: NOT_READY };
  const { data: user, error: userErr } = await db.auth.admin.getUserById(customerId);
  const email = user?.user?.email;
  if (userErr || !email) {
    console.error("startCustomerSession: user lookup failed", userErr?.message);
    return { error: "Maaf, belum bisa masuk. Silakan coba lagi." };
  }
  const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    console.error("startCustomerSession: generateLink failed", linkErr?.message);
    return { error: "Maaf, belum bisa masuk. Silakan coba lagi." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error) {
    console.error("startCustomerSession: verifyOtp failed", error.message);
    return { error: "Maaf, belum bisa masuk. Silakan coba lagi." };
  }
  return { supabase };
}

/* ------------------------------------------------------------------ Pending step (signed cookie) */

export type PendingStep =
  /** Registration: confirm the email and the phone number. */
  | { k: "signup"; u: string; n: string; x: number }
  /** Sign-in: password was right, now the code sent to the email / number they typed. */
  | { k: "login"; u: string; c: Channel; t: string; n: string; x: number }
  /** Forgot password: code to the email / number (v = 1 once confirmed), then a new password. */
  | { k: "reset"; u: string; c: Channel; t: string; v?: 1; x: number };

const PENDING_COOKIE = "bl_auth_step";
const PENDING_MIN: Record<PendingStep["k"], number> = { signup: 60, login: 15, reset: 15 };

function sign(payload: string): string {
  return createHmac("sha256", `bl-auth-step:${process.env.SUPABASE_SECRET_KEY ?? ""}`).update(payload).digest("base64url");
}

type StepInput =
  | Omit<Extract<PendingStep, { k: "signup" }>, "x">
  | Omit<Extract<PendingStep, { k: "login" }>, "x">
  | Omit<Extract<PendingStep, { k: "reset" }>, "x">;

export async function setPendingStep(step: StepInput): Promise<void> {
  const minutes = PENDING_MIN[step.k];
  const payload = Buffer.from(JSON.stringify({ ...step, x: Date.now() + minutes * 60 * 1000 })).toString("base64url");
  (await cookies()).set(PENDING_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: minutes * 60,
  });
}

export async function readPendingStep(): Promise<PendingStep | null> {
  if (!process.env.SUPABASE_SECRET_KEY) return null;
  const raw = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!raw) return null;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const step = JSON.parse(Buffer.from(payload, "base64url").toString()) as PendingStep;
    return typeof step.x === "number" && step.x > Date.now() ? step : null;
  } catch {
    return null;
  }
}

export async function clearPendingStep(): Promise<void> {
  (await cookies()).delete(PENDING_COOKIE);
}
