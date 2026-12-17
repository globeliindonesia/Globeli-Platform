import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { avatarUrl, displayName, type PortalPerson } from "./shared";

/** Every active portal member (small company: loaded once per request, sorted by position then name). */
export const getPortalPeople = cache(async (): Promise<PortalPerson[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, username, email, employee_code, avatar_path, rank, last_seen_at, gender, timezone, position_id, position:positions(name, sort_order)")
    .eq("is_active", true);
  const rankOrder = { founder: 0, cofounder: 1, staff: 2 } as const;
  return (data ?? [])
    .map((p) => ({
      id: p.id,
      name: displayName(p),
      username: p.username,
      email: p.email,
      code: p.employee_code,
      avatar: avatarUrl(p.avatar_path),
      position: p.position?.name ?? null,
      positionId: p.position_id,
      positionOrder: p.position?.sort_order ?? 9999,
      rank: p.rank,
      lastSeen: p.last_seen_at,
      gender: p.gender,
      timeZone: p.timezone,
    }))
    .sort(
      (a, b) =>
        rankOrder[a.rank] - rankOrder[b.rank] || a.positionOrder - b.positionOrder || a.name.localeCompare(b.name, "id"),
    );
});
