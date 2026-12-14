import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Country } from "@/types/database";

export const HOME_COUNTRY = "ID";

/**
 * ISO 3166 alpha-3 codes for the route visuals. Borderlink serves whole countries
 * (not one city), so visuals show the country code, never an airport or a city.
 */
export const COUNTRY_ISO3: Record<string, string> = {
  ID: "IDN",
  SG: "SGP",
  TW: "TWN",
  AU: "AUS",
  JP: "JPN",
  KR: "KOR",
  HK: "HKG",
  MY: "MYS",
  TH: "THA",
  CN: "CHN",
  SA: "SAU",
  NZ: "NZL",
  US: "USA",
  GB: "GBR",
  CA: "CAN",
};
export const iso3 = (code: string) => COUNTRY_ISO3[code] ?? code;

/** Used only if the database cannot be reached, so the public site still renders. */
const FALLBACK_COUNTRIES: Country[] = [
  ["ID", "Indonesia", "IDR", true],
  ["SG", "Singapura", "SGD", true],
  ["TW", "Taiwan", "TWD", true],
  ["AU", "Australia", "AUD", true],
  ["JP", "Jepang", "JPY", false],
  ["KR", "Korea Selatan", "KRW", false],
  ["HK", "Hong Kong", "HKD", false],
  ["MY", "Malaysia", "MYR", false],
  ["TH", "Thailand", "THB", false],
  ["CN", "China", "CNY", false],
  ["SA", "Arab Saudi", "SAR", false],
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
