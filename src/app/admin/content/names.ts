import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** Display names of staff who edited content (staff can read profiles). */
export async function staffNames(supabase: SupabaseClient<Database>, ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!unique.length) return new Map();
  const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id, p.full_name || p.email || "Staf"]));
}

export function formatEditedAt(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}
