import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPermission, PERMISSION_KEYS, type Access, type Permission } from "@/lib/permissions";
import type { Profile } from "@/types/database";

/** Signed-in Company Portal account with its access. */
export type Staff = Profile &
  Access & {
    isFounder: boolean;
    /** Role name, or null (pimpinan, custom access, or no business access). */
    roleName: string | null;
    positionName: string | null;
  };

/** Current signed-in user's portal profile (null for shoppers and visitors). Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return profile ?? null;
});

/** Company email domain for portal accounts (Akun & akses), or null when any email is allowed. */
export const getStaffEmailDomain = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("access_settings").select("staff_email_domain").eq("id", 1).maybeSingle();
  return data?.staff_email_domain ?? null;
});

export function emailMatchesDomain(email: string | null, domain: string | null): boolean {
  if (!domain) return true;
  return (email ?? "").toLowerCase().endsWith(`@${domain}`);
}

/**
 * The signed-in portal member, or null: not a portal account, deactivated, or an email outside the company domain
 * (founder / co-founders are exempt from the domain rule). Every active account is a member (feed, chat, directory);
 * business modules need permissions: pimpinan have all, others get their role's or their custom list.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) return null;
  if (!profile.is_owner && !emailMatchesDomain(profile.email, await getStaffEmailDomain())) return null;

  const supabase = await createClient();
  const [{ data: role }, { data: position }] = await Promise.all([
    profile.staff_role_id && !profile.is_owner
      ? supabase.from("staff_roles").select("name, permissions").eq("id", profile.staff_role_id).maybeSingle()
      : Promise.resolve({ data: null }),
    profile.position_id
      ? supabase.from("positions").select("name").eq("id", profile.position_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const permissions: Permission[] = profile.is_owner
    ? [...PERMISSION_KEYS]
    : (profile.permissions_override ?? role?.permissions ?? []).filter(isPermission);

  return {
    ...profile,
    isOwner: profile.is_owner,
    isFounder: profile.rank === "founder",
    permissions,
    roleName: profile.permissions_override ? null : (role?.name ?? null),
    positionName: position?.name ?? null,
  };
});

/** Use in every portal page/layout and in every portal Server Action (or requirePermission / requireOwner). */
export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect((await getCurrentProfile()) ? "/no-access" : "/companyportal");
  return staff;
}

/** Member with this business permission; others land on the home page with a notice. */
export async function requirePermission(perm: Permission): Promise<Staff> {
  const staff = await requireStaff();
  if (!staff.isOwner && !staff.permissions.includes(perm)) redirect("/admin?error=forbidden");
  return staff;
}

/** Founder or co-founder (pimpinan): accounts, positions, roles, approvals, access settings. */
export async function requireOwner(): Promise<Staff> {
  const staff = await requireStaff();
  if (!staff.isOwner) redirect("/admin?error=owner-only");
  return staff;
}
