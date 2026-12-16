import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, isPermission, type Access, type Permission } from "@/lib/permissions";
import type { Profile } from "@/types/database";

/** Signed-in CMS account with its role and permissions. */
export type Staff = Profile & Access & { roleName: string | null };

/** Current signed-in user's CMS profile (null for shoppers and visitors). Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return profile ?? null;
});

/** Company email domain for CMS accounts (CMS → Staf & akses), or null when any email is allowed. */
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
 * The signed-in staff member, or null when the account has no CMS access: not a CMS account, no role yet,
 * or an email outside the company domain (master accounts are exempt from the domain rule).
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  let roleName: string | null = null;
  let permissions: Permission[] = [];
  if (profile.staff_role_id) {
    const supabase = await createClient();
    const { data: role } = await supabase.from("staff_roles").select("name, permissions").eq("id", profile.staff_role_id).maybeSingle();
    roleName = role?.name ?? null;
    permissions = (role?.permissions ?? []).filter(isPermission);
  }
  if (!profile.is_owner && !roleName) return null;
  if (!profile.is_owner && !emailMatchesDomain(profile.email, await getStaffEmailDomain())) return null;
  return { ...profile, isOwner: profile.is_owner, permissions, roleName };
});

/** Use in every admin page/layout and in every admin Server Action (or requirePermission / requireOwner). */
export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect((await getCurrentProfile()) ? "/no-access" : "/login");
  return staff;
}

/** Staff member with this permission; others land on the dashboard with a notice. */
export async function requirePermission(perm: Permission): Promise<Staff> {
  const staff = await requireStaff();
  if (!can(staff, perm)) redirect("/admin?error=forbidden");
  return staff;
}

/** Master account only (staff, roles, access settings). */
export async function requireOwner(): Promise<Staff> {
  const staff = await requireStaff();
  if (!staff.isOwner) redirect("/admin?error=owner-only");
  return staff;
}
