import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { LoyaltySettings } from "@/types/database";

const DEFAULT_SETTINGS: LoyaltySettings = {
  id: 1,
  points_enabled: true,
  idr_per_point: 10000,
  referral_enabled: true,
  referral_signup_bonus_idr: 10000,
  referral_purchase_bonus_idr: 20000,
  min_withdrawal_idr: 25000,
  created_at: "",
  updated_at: "",
};

/** Point rate, referral bonuses and withdrawal minimum (CMS → Loyalty). Public data. */
export const getLoyaltySettings = cache(async (): Promise<LoyaltySettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("loyalty_settings").select("*").eq("id", 1).maybeSingle();
  if (error) console.error("Failed to load loyalty settings", error.message);
  return data ?? DEFAULT_SETTINGS;
});

export type MyLoyalty = {
  points: number;
  wallet_idr: number;
  cashable_idr: number;
  has_completed_order: boolean;
  referral_code: string;
};

/** Signed-in customer's points, wallet balance (and how much can be withdrawn) and referral code. */
export const getMyLoyalty = cache(async (): Promise<MyLoyalty | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_loyalty");
  if (error) {
    console.error("my_loyalty failed", error.message);
    return null;
  }
  return data?.[0] ?? null;
});

export function siteBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
  );
}
