import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Customer } from "@/types/database";

/** Signed-in user's id (validated JWT), or null. Cached per request. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
});

/** Customer account of the signed-in user, or null when signed out. */
export const getCurrentCustomer = cache(async (): Promise<Customer | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("*").eq("id", userId).maybeSingle();
  return data ?? null;
});

/** Internal path only (never an external URL), default "/akun". */
export function safeNextPath(value: unknown, fallback = "/akun"): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
