import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { User } from "@supabase/supabase-js";
import { REFERRAL_CODE_PATTERN, REFERRAL_COOKIE } from "@/lib/loyalty-labels";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/customer";

/** The provider used for THIS sign-in: the identity with the latest last_sign_in_at. */
function providerUsed(user: User): string | null {
  const ids = [...(user.identities ?? [])].sort(
    (a, b) => new Date(b.last_sign_in_at ?? 0).getTime() - new Date(a.last_sign_in_at ?? 0).getTime(),
  );
  return ids[0]?.provider ?? null;
}

/** OAuth (Google / Facebook) returns here with ?code=…; exchange it for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const back = (error: string) => NextResponse.redirect(new URL(`/masuk?error=${error}&next=${encodeURIComponent(next)}`, origin));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const userId = data.user.id;
      // Staff accounts cannot be used as shopper accounts: sign out and ask for another account.
      const { data: staff } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
      if (staff) {
        await supabase.auth.signOut();
        return back("staff");
      }
      const { data: customer } = await supabase
        .from("customers")
        .select("profile_completed_at, signup_provider")
        .eq("id", userId)
        .maybeSingle();

      // The sign-in method is fixed by how the account was created (owner's rule): a password account
      // can't be opened with Google / Facebook, and a Google account can't be opened with Facebook.
      const used = providerUsed(data.user);
      const registered = customer?.signup_provider ?? null;
      if (registered === "email") {
        await supabase.auth.signOut();
        return back("method_password");
      }
      if (registered && used && registered !== used && (registered === "google" || registered === "facebook")) {
        await supabase.auth.signOut();
        return back(`method_${registered}`);
      }

      // Signed up through a friend's invite link: apply the code once (the database checks eligibility).
      const jar = await cookies();
      const ref = jar.get(REFERRAL_COOKIE)?.value;
      if (ref) {
        jar.delete(REFERRAL_COOKIE);
        if (customer && REFERRAL_CODE_PATTERN.test(ref)) {
          const { error: refError } = await supabase.rpc("apply_referral_code", { p_code: ref });
          if (refError && !/already_referred|own_code|not_new/.test(refError.message)) {
            console.error("apply_referral_code failed", refError.message);
          }
        }
      }
      // First sign-in: complete the profile before anything else.
      const target = customer && !customer.profile_completed_at ? `/akun/lengkapi?next=${encodeURIComponent(next)}` : next;
      return NextResponse.redirect(new URL(target, origin));
    }
    console.error("OAuth callback failed", error?.message);
  }
  return back("callback");
}
