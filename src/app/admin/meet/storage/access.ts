import "server-only";
import type { Staff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Meeting Storage is the founder's; anyone else only with a grant from the founder. */
export async function canOpenStorage(staff: Staff): Promise<boolean> {
  if (staff.isFounder) return true;
  const supabase = await createClient();
  const { data } = await supabase.from("portal_meet_storage_access").select("user_id").eq("user_id", staff.id).maybeSingle();
  return Boolean(data);
}
