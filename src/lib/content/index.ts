import "server-only";
import { cache } from "react";
import { getActiveRoutes, getUpcomingCountries } from "@/lib/countries";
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

/** Values for {negara}, {negara_berikutnya}, {brand}, {perusahaan} in editable copy. */
export const getContentTokens = cache(async (): Promise<Record<string, string>> => {
  const [routes, upcoming] = await Promise.all([getActiveRoutes(), getUpcomingCountries()]);
  return {
    negara: formatList(routes.length ? routes.map((r) => r.name) : SITE.routes),
    negara_berikutnya: upcoming.length ? formatList(upcoming.map((c) => c.name)) : "negara lain",
    brand: SITE.brand,
    perusahaan: SITE.company,
  };
});
