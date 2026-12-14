import { NextResponse, type NextRequest } from "next/server";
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
      const target = customer && !customer.profile_completed_at ? `/akun/lengkapi?next=${encodeURIComponent(next)}` : next;
      return NextResponse.redirect(new URL(target, origin));
    }
    console.error("OAuth callback failed", error.message);
  }
  return NextResponse.redirect(new URL(`/masuk?error=callback&next=${encodeURIComponent(next)}`, origin));
}
