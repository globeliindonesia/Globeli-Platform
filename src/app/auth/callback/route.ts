import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { REFERRAL_CODE_PATTERN, REFERRAL_COOKIE } from "@/lib/loyalty-labels";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/customer";

/** OAuth (Google / Facebook) returns here with ?code=…; exchange it for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // First sign-in: complete the profile before anything else.
      const { data: claims } = await supabase.auth.getClaims();
      const userId = claims?.claims?.sub;
      // Staff accounts cannot be used as shopper accounts: sign out and ask for another account.
      const { data: staff } = userId ? await supabase.from("profiles").select("id").eq("id", userId).maybeSingle() : { data: null };
      if (staff) {
        await supabase.auth.signOut();
        return NextResponse.redirect(new URL(`/masuk?error=staff&next=${encodeURIComponent(next)}`, origin));
      }
      const { data: customer } = userId
        ? await supabase.from("customers").select("profile_completed_at").eq("id", userId).maybeSingle()
        : { data: null };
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
      const target = customer && !customer.profile_completed_at ? `/akun/lengkapi?next=${encodeURIComponent(next)}` : next;
      return NextResponse.redirect(new URL(target, origin));
    }
    console.error("OAuth callback failed", error.message);
  }
  return NextResponse.redirect(new URL(`/masuk?error=callback&next=${encodeURIComponent(next)}`, origin));
}
