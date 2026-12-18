import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPermission, PERMISSION_KEYS, type Access, type Permission } from "@/lib/permissions";
import type { Profile } from "@/types/database";

/** Signed-in Company Portal account with its access. */
export type Staff = Profile &
  Access & {
    /** The Managing Director (rank "founder"); the same as isOwner since 2026-12-18. */
    isFounder: boolean;
    /** Name of the member's department, or null. */
    departmentName: string | null;
    /** The department this member heads, or null. */
    headOf: { id: string; name: string } | null;
    /** Name of the member's function inside their department (e.g. IT → Platform), or null. */
    functionName: string | null;
    /** The function this member manages (e.g. Platform Manager), or null. */
    manages: { id: string; name: string; departmentId: string; departmentName: string } | null;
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
 * (the Managing Director is exempt from the domain rule). Every active account is a member (feed, chat, directory);
 * business modules need permissions: the Managing Director has all, others get their department's or a custom list.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_active) return null;
  if (!profile.is_owner && !emailMatchesDomain(profile.email, await getStaffEmailDomain())) return null;

  const supabase = await createClient();
  const [{ data: department }, { data: headed }, { data: position }, { data: fn }, { data: managed }] = await Promise.all([
    profile.department_id
      ? supabase.from("portal_departments").select("name, permissions").eq("id", profile.department_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("portal_departments").select("id, name").eq("head_id", profile.id).maybeSingle(),
    profile.position_id
      ? supabase.from("positions").select("name").eq("id", profile.position_id).maybeSingle()
      : Promise.resolve({ data: null }),
    profile.function_id
      ? supabase.from("portal_department_functions").select("name, permissions").eq("id", profile.function_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("portal_department_functions")
      .select("id, name, department_id, department:portal_departments(name)")
      .eq("manager_id", profile.id)
      .maybeSingle(),
  ]);
  // Same order as private.staff_permissions(): custom list, else the function's, else the department's.
  const permissions: Permission[] = profile.is_owner
    ? [...PERMISSION_KEYS]
    : (profile.permissions_override ?? fn?.permissions ?? department?.permissions ?? []).filter(isPermission);

  return {
    ...profile,
    isOwner: profile.is_owner,
    isFounder: profile.rank === "founder",
    isLeader: profile.is_owner || Boolean(headed) || Boolean(managed),
    permissions,
    departmentName: department?.name ?? null,
    headOf: headed ?? null,
    functionName: fn?.name ?? null,
    manages: managed
      ? { id: managed.id, name: managed.name, departmentId: managed.department_id, departmentName: managed.department?.name ?? "" }
      : null,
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

/** The Managing Director: accounts, positions, departments, access settings. */
export async function requireOwner(): Promise<Staff> {
  const staff = await requireStaff();
  if (!staff.isOwner) redirect("/admin?error=owner-only");
  return staff;
}

/**
 * The Managing Director, a department head or a function manager: approvals and the department page. The database
 * functions limit a head to their department's members and a manager to their function's members.
 */
export async function requireLeader(): Promise<Staff> {
  const staff = await requireStaff();
  if (!staff.isLeader) redirect("/admin?error=leader-only");
  return staff;
}
