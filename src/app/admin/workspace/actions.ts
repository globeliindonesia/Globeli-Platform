"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { livekitEnabled, lkWorkEnd, lkWorkRemove, workToken, type WorkRole } from "@/lib/portal/livekit";
import { displayName } from "@/lib/portal/shared";
import { workError } from "@/lib/portal/work";
import { isUuid } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";

export type JoinWorkResult =
  | { error: string; ended?: boolean }
  | {
      ok: true;
      departmentId: string;
      /** False for the Executive Lead: never clocked or recorded. */
      tracked: boolean;
      runs: boolean;
      guest: boolean;
      /** LiveKit connection; null when video is not configured (the room still clocks and records locally). */
      media: { url: string; token: string } | null;
    };

function touched(departmentId?: string) {
  revalidatePath("/admin/workspace");
  if (departmentId) revalidatePath(`/admin/workspace/${departmentId}`, "layout");
}

/** Starts the department's work session (or returns the one already live). Leaders and the Executive Lead. */
export async function startWorkSession(departmentId: string, title: string): Promise<{ error?: string; id?: string }> {
  await requireStaff();
  if (!isUuid(departmentId)) return { error: "Departemen tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_work_start", { p_department: departmentId, p_title: title.trim().slice(0, 120) || null });
  if (error || !data) return { error: workError(error) };
  touched(departmentId);
  return { id: data };
}

/** Enters the room: checked by portal_work_join, then a LiveKit token when video is configured. */
export async function joinWorkSession(sessionId: string): Promise<JoinWorkResult> {
  const staff = await requireStaff();
  if (!isUuid(sessionId)) return { error: "Sesi tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_work_join", { p_session: sessionId });
  if (error || !data) return { error: workError(error), ended: error?.message === "session_ended" };
  const info = data as { department: string; tracked: boolean; runs: boolean; guest: boolean };
  const role: WorkRole = staff.isFounder ? "executive" : info.runs ? "lead" : info.guest ? "guest" : "member";
  const media = livekitEnabled()
    ? await workToken({ sessionId, identity: staff.id, name: displayName(staff), code: staff.employee_code, role })
    : null;
  return { ok: true, departmentId: info.department, tracked: info.tracked, runs: info.runs, guest: info.guest, media };
}

/** Ends the session for everyone (open clock segments close) and closes the video room. */
export async function endWorkSession(sessionId: string): Promise<{ error?: string }> {
  await requireStaff();
  if (!isUuid(sessionId)) return { error: "Sesi tidak ditemukan." };
  const supabase = await createClient();
  const { data: session } = await supabase.from("portal_work_sessions").select("department_id").eq("id", sessionId).maybeSingle();
  const { error } = await supabase.rpc("portal_work_end", { p_session: sessionId });
  if (error) return { error: workError(error) };
  await lkWorkEnd(sessionId);
  touched(session?.department_id);
  return {};
}

/** Invites someone from another department into the live session, or withdraws the invitation (they leave the room). */
export async function inviteToWorkSession(sessionId: string, userId: string, invite: boolean): Promise<{ error?: string }> {
  await requireStaff();
  if (!isUuid(sessionId) || !isUuid(userId)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_work_invite", { p_session: sessionId, p_user: userId, p_invite: invite });
  if (error) return { error: workError(error) };
  if (!invite) await lkWorkRemove(sessionId, userId);
  return {};
}
