import "server-only";
import { cache } from "react";
import { getActiveRoutes, getUpcomingCountries } from "@/lib/countries";
import { getLoyaltySettings } from "@/lib/loyalty";
import { formatIDR, formatNumber } from "@/lib/money";
import { SITE, formatList } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { mergeContent, type ContentKey, type ContentOf } from "./schema";

/** All saved sections, one query per request. */
const getSavedContent = cache(async (): Promise<Map<string, unknown>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_content").select("key, data");
  if (error) console.error("Failed to load site content", error.message);
  return new Map((data ?? []).map((row) => [row.key, row.data]));
});

/** Website copy for a section: saved in CMS → Konten, or the default from schema.ts. */
export async function getContent<K extends ContentKey>(key: K): Promise<ContentOf<K>> {
  return mergeContent(key, (await getSavedContent()).get(key));
}

/** Values for {negara}, {negara_berikutnya}, {brand}, {perusahaan} and the loyalty numbers in editable copy. */
export const getContentTokens = cache(async (): Promise<Record<string, string>> => {
  const [routes, upcoming, loyalty] = await Promise.all([getActiveRoutes(), getUpcomingCountries(), getLoyaltySettings()]);
  return {
    negara: formatList(routes.length ? routes.map((r) => r.name) : SITE.routes),
    negara_berikutnya: upcoming.length ? formatList(upcoming.map((c) => c.name)) : "negara lain",
    brand: SITE.brand,
    perusahaan: SITE.company,
    poin_daftar: formatNumber(loyalty.signup_bonus_points),
    poin_ajak: formatNumber(loyalty.referral_purchase_bonus_points),
    nilai_poin: formatIDR(loyalty.point_value_idr),
    belanja_per_poin: formatIDR(loyalty.idr_per_point),
    min_tukar: formatNumber(loyalty.min_points_to_convert),
  };
});
