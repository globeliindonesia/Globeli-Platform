import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, RequestItem } from "@/types/database";

/**
 * Signed URLs (1 hour) for the photos of a request, with the caller's session:
 * storage RLS lets staff and the request's owner read them.
 */
export async function photoUrls(supabase: SupabaseClient<Database>, items: RequestItem[]): Promise<Record<string, string>> {
  const paths = items.flatMap((i) => i.photos ?? []);
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from("request-photos").createSignedUrls(paths, 3600);
  if (error) {
    console.error("createSignedUrls failed", error.message);
    return {};
  }
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}
