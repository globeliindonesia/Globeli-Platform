import "server-only";
import { cache } from "react";
import type { Staff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type WorkSession = {
  id: string;
  department_id: string;
  title: string;
  host_id: string | null;
  started_by: string | null;
  started_at: string;
};

export type WorkspaceDepartment = {
  id: string;
  name: string;
  description: string;
  headId: string | null;
  functions: { id: string; name: string; managerId: string | null }[];
};

/** What the signed-in member may do in one department's workspace. Mirrors the private.* helpers in SQL. */
export type Workspace = {
  department: WorkspaceDepartment;
  /** Executive Lead (every department) or a member of this department: tasks, chat, room. */
  member: boolean;
  /** Executive Lead or this department's head / a function manager: sessions, projects, invitations. */
  runs: boolean;
  /** Company-wide attendance access (HR) without being a member. */
  hr: boolean;
  /** May watch work recordings (Executive Lead, or granted by them). */
  recordings: boolean;
  /** Invited into the live session from another department. */
  guest: boolean;
  live: WorkSession | null;
};

export const SESSION_SELECT = "id, department_id, title, host_id, started_by, started_at";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** True when the Executive Lead allowed this member to watch work recordings (always true for the Executive Lead). */
export const canViewWorkRecordings = cache(async (staff: Staff): Promise<boolean> => {
  if (staff.isFounder) return true;
  const supabase = await createClient();
  const { data } = await supabase.from("portal_work_recording_access").select("user_id").eq("user_id", staff.id).maybeSingle();
  return Boolean(data);
});

/** The department's workspace with the caller's rights, or null when it does not exist or is closed to them. */
export const getWorkspace = cache(async (staff: Staff, id: string): Promise<Workspace | null> => {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const [{ data: dept }, { data: fns }, { data: live }, recordings] = await Promise.all([
    supabase.from("portal_departments").select("id, name, description, head_id").eq("id", id).maybeSingle(),
    supabase.from("portal_department_functions").select("id, name, manager_id").eq("department_id", id).order("sort_order").order("name"),
    supabase.from("portal_work_sessions").select(SESSION_SELECT).eq("department_id", id).eq("status", "live").maybeSingle(),
    canViewWorkRecordings(staff),
  ]);
  if (!dept) return null;
  const functions = (fns ?? []).map((f) => ({ id: f.id, name: f.name, managerId: f.manager_id }));
  const member = staff.isOwner || staff.department_id === id;
  const runs = staff.isOwner || dept.head_id === staff.id || functions.some((f) => f.managerId === staff.id);
  const hr = staff.permissions.includes("attendance");
  let guest = false;
  if (live && !member) {
    const { data } = await supabase.from("portal_work_session_guests").select("user_id").eq("session_id", live.id).eq("user_id", staff.id).maybeSingle();
    guest = Boolean(data);
  }
  if (!member && !hr && !guest && !recordings) return null;
  return {
    department: { id: dept.id, name: dept.name, description: dept.description, headId: dept.head_id, functions },
    member,
    runs,
    hr,
    recordings,
    guest,
    live: live ?? null,
  };
});

/** Active members of a department, Executive Lead excluded (they are never clocked or scheduled). */
export async function getDepartmentMembers(departmentId: string): Promise<{ id: string; functionId: string | null }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, function_id, full_name")
    .eq("department_id", departmentId)
    .eq("is_active", true)
    .neq("rank", "founder")
    .order("full_name");
  return (data ?? []).map((p) => ({ id: p.id, functionId: p.function_id }));
}

/** A member as far as supervision goes. */
export type MemberRef = { id: string; departmentId: string | null; functionId: string | null };

/** Accounts that head a department or manage a function (private.is_leader). */
export const getLeaderIds = cache(async (): Promise<Set<string>> => {
  const supabase = await createClient();
  const [{ data: depts }, { data: fns }] = await Promise.all([
    supabase.from("portal_departments").select("head_id").not("head_id", "is", null),
    supabase.from("portal_department_functions").select("manager_id").not("manager_id", "is", null),
  ]);
  return new Set([...(depts ?? []).map((d) => d.head_id), ...(fns ?? []).map((f) => f.manager_id)].filter((x): x is string => Boolean(x)));
});

/**
 * True when the caller sets this member's schedule and approves their attendance and leave. Mirrors
 * private.supervises: the Executive Lead for anyone, a head / function manager for their members but never for
 * another leader (leaders are the Executive Lead's). Founder targets are filtered out by the callers.
 */
export function supervises(staff: Staff, target: MemberRef, leaders: Set<string>): boolean {
  if (target.id === staff.id) return false;
  if (staff.isOwner) return true;
  if (leaders.has(target.id)) return false;
  return (
    (target.departmentId !== null && staff.headOf?.id === target.departmentId) ||
    (target.functionId !== null && staff.manages?.id === target.functionId)
  );
}
