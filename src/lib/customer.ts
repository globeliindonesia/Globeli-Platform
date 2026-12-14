import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Customer, CustomerAddress, CustomerPhone } from "@/types/database";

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

export type CustomerProfile = {
  customer: Customer;
  /** Primary first. */
  phones: CustomerPhone[];
  /** Default first, then oldest first. */
  addresses: CustomerAddress[];
};

/** Customer row plus phones and addresses, or null when signed out. */
export const getCustomerProfile = cache(async (): Promise<CustomerProfile | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  const supabase = await createClient();
  const [customer, phones, addresses] = await Promise.all([
    getCurrentCustomer(),
    supabase.from("customer_phones").select("*").eq("customer_id", userId)
      .order("is_primary", { ascending: false }).order("created_at"),
    supabase.from("customer_addresses").select("*").eq("customer_id", userId)
      .order("is_default", { ascending: false }).order("created_at"),
  ]);
  return {
    customer: customer ?? emptyCustomer(userId),
    phones: phones.data ?? [],
    addresses: addresses.data ?? [],
  };
});

export function emptyCustomer(id: string): Customer {
  return {
    id,
    full_name: null,
    email: null,
    avatar_url: null,
    bio: null,
    birth_date: null,
    birth_place: null,
    email_verified_at: null,
    profile_completed_at: null,
    created_at: "",
    updated_at: "",
  };
}

/** Internal path only (never an external URL), default "/akun". */
export function safeNextPath(value: unknown, fallback = "/akun"): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
