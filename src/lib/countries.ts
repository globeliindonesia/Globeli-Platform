import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Country } from "@/types/database";

export const HOME_COUNTRY = "ID";

/** Airport-style codes and main city per country, for the route visuals. */
export const COUNTRY_HUBS: Record<string, { hub: string; city: string }> = {
  ID: { hub: "CGK", city: "Jakarta" },
  TW: { hub: "TPE", city: "Taipei" },
  SG: { hub: "SIN", city: "Singapura" },
  JP: { hub: "NRT", city: "Tokyo" },
  KR: { hub: "ICN", city: "Seoul" },
  HK: { hub: "HKG", city: "Hong Kong" },
  MY: { hub: "KUL", city: "Kuala Lumpur" },
  TH: { hub: "BKK", city: "Bangkok" },
  CN: { hub: "PVG", city: "Shanghai" },
  SA: { hub: "JED", city: "Jeddah" },
  AU: { hub: "SYD", city: "Sydney" },
  NZ: { hub: "AKL", city: "Auckland" },
  US: { hub: "LAX", city: "Los Angeles" },
  GB: { hub: "LHR", city: "London" },
  CA: { hub: "YVR", city: "Vancouver" },
};

/** Used only if the database cannot be reached, so the public site still renders. */
const FALLBACK_COUNTRIES: Country[] = [
  ["ID", "Indonesia", "IDR", true],
  ["TW", "Taiwan", "TWD", true],
  ["SG", "Singapura", "SGD", true],
  ["JP", "Jepang", "JPY", false],
  ["KR", "Korea Selatan", "KRW", false],
  ["HK", "Hong Kong", "HKD", false],
  ["MY", "Malaysia", "MYR", false],
  ["TH", "Thailand", "THB", false],
  ["CN", "China", "CNY", false],
  ["SA", "Arab Saudi", "SAR", false],
  ["AU", "Australia", "AUD", false],
  ["NZ", "Selandia Baru", "NZD", false],
  ["US", "Amerika Serikat", "USD", false],
  ["GB", "Inggris", "GBP", false],
  ["CA", "Kanada", "CAD", false],
].map(([code, name, currency, is_active], i) => ({
  code: code as string,
  name: name as string,
  currency: currency as string,
  is_active: is_active as boolean,
  sort_order: i * 10,
  created_at: "",
  updated_at: "",
}));

/** All countries ordered for display. Falls back to a static list if the database is unreachable. */
export const getCountries = cache(async (): Promise<Country[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("countries")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("Failed to load countries", error.message);
    return FALLBACK_COUNTRIES;
  }
  return data;
});

/** Active foreign countries, i.e. the open routes (each route is ID ⇄ country). */
export async function getActiveRoutes(): Promise<Country[]> {
  const countries = await getCountries();
  return countries.filter((c) => c.is_active && c.code !== HOME_COUNTRY);
}

export async function getUpcomingCountries(): Promise<Country[]> {
  const countries = await getCountries();
  return countries.filter((c) => !c.is_active && c.code !== HOME_COUNTRY);
}
