"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/customer";
import { REFERRAL_CODE_PATTERN, REFERRAL_COOKIE } from "@/lib/loyalty-labels";

const PROVIDERS = ["google", "facebook"] as const;
type Provider = (typeof PROVIDERS)[number];

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Starts Google / Facebook sign-in. Public endpoint: provider and next are validated. */
export async function signInWithProvider(formData: FormData) {
  const provider = String(formData.get("provider") ?? "") as Provider;
  const next = safeNextPath(formData.get("next"));
  if (!PROVIDERS.includes(provider)) redirect("/masuk?error=provider");

  // Invite link (/undang/CODE): remember the friend's code; /auth/callback applies it after sign-up.
  const ref = String(formData.get("ref") ?? "").trim().toUpperCase();
  if (REFERRAL_CODE_PATTERN.test(ref)) {
    (await cookies()).set(REFERRAL_COOKIE, ref, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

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
