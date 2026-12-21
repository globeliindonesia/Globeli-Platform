"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLeader, requireStaff, type Staff } from "@/lib/auth";
import { guestIdentity, lkEnd, lkMute, lkMuteAll, lkRemove, lkSetRights, livekitEnabled, meetToken } from "@/lib/portal/livekit";
import { MEET_ERRORS, MEET_MAX_PEOPLE, meetError, type MeetingRole } from "@/lib/portal/meet";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string; message?: string };
export type ActionResult = { ok?: boolean; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A LiveKit identity in a meeting room: an employee's user id or `guest-<guest id>`. */
const IDENTITY = /^(guest-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const flag = (fd: FormData, key: string) => fd.get(key) === "on" || fd.get(key) === "true";

function iso(value: string): string | null {
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function ids(values: FormDataEntryValue[]): string[] {
  return [...new Set(values.map(String).filter((v) => UUID.test(v)))];
}

type MeetingFields = {
  title: string;
  agenda: string;
  startsAt: string;
  endsAt: string;
  waitingRoom: boolean;
  muteOnJoin: boolean;
  screenShare: "everyone" | "hosts";
  chatEnabled: boolean;
};

function readFields(fd: FormData): MeetingFields | { error: string } {
  const title = text(fd, "title");
  const agenda = text(fd, "agenda");
  const startsAt = iso(text(fd, "starts_at"));
  const endsAt = iso(text(fd, "ends_at"));
  if (title.length < 3 || title.length > 120) return { error: "Judul rapat 3-120 karakter." };
  if (agenda.length > 4000) return { error: "Agenda maksimal 4.000 karakter." };
  if (!startsAt || !endsAt) return { error: "Isi tanggal dan jam rapat." };
  return {
    title,
    agenda,
    startsAt,
    endsAt,
    waitingRoom: flag(fd, "waiting_room"),
    muteOnJoin: flag(fd, "mute_on_join"),
    screenShare: text(fd, "screen_share") === "hosts" ? "hosts" : "everyone",
    chatEnabled: flag(fd, "chat_enabled"),
  };
}

/** The caller's role in a meeting (null = not invited). */
async function myRole(supabase: Awaited<ReturnType<typeof createClient>>, meetingId: string, me: string): Promise<MeetingRole | null> {
  const { data } = await supabase.from("portal_meeting_members").select("role").eq("meeting_id", meetingId).eq("user_id", me).maybeSingle();
  return (data?.role as MeetingRole | undefined) ?? null;
}

async function canManage(supabase: Awaited<ReturnType<typeof createClient>>, meetingId: string, staff: Staff): Promise<boolean> {
  if (staff.isOwner) return true;
  const role = await myRole(supabase, meetingId, staff.id);
  return role === "host" || role === "cohost";
}

function touched(meetingId?: string) {
  revalidatePath("/admin/meet");
  if (meetingId) revalidatePath(`/admin/meet/${meetingId}`);
  revalidatePath("/admin/approvals");
}

// ---------------------------------------------------------------------------------------------------------------
// Scheduling and approval

export async function createMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const f = readFields(fd);
  if ("error" in f) return f;
  const members = ids(fd.getAll("members"));
  if (members.length > MEET_MAX_PEOPLE - 1) return { error: `Maksimal ${MEET_MAX_PEOPLE} orang termasuk Anda.` };
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("portal_meet_create", {
    p_title: f.title,
    p_agenda: f.agenda,
    p_starts_at: f.startsAt,
    p_ends_at: f.endsAt,
    p_members: members,
    p_waiting_room: f.waitingRoom,
    p_mute_on_join: f.muteOnJoin,
    p_screen_share: f.screenShare,
    p_chat_enabled: f.chatEnabled,
  });
  if (error || !id) return { error: meetError(error, "Gagal membuat rapat. Coba lagi.") };
  touched();
  // The Executive Lead's meetings, and a head's meetings with only their own team, are approved at once.
  const { data: created } = await supabase.from("portal_meetings").select("status").eq("id", id).maybeSingle();
  const approved = staff.isOwner || (created?.status ?? "pending") !== "pending";
  redirect(`/admin/meet/${id}?${approved ? "dibuat=1" : "diajukan=1"}`);
}

export async function updateMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = text(fd, "id");
  if (!UUID.test(id)) return { error: "Rapat tidak valid." };
  const f = readFields(fd);
  if ("error" in f) return f;
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_update", {
    p_meeting: id,
    p_title: f.title,
    p_agenda: f.agenda,
    p_starts_at: f.startsAt,
    p_ends_at: f.endsAt,
    p_waiting_room: f.waitingRoom,
    p_mute_on_join: f.muteOnJoin,
    p_screen_share: f.screenShare,
    p_chat_enabled: f.chatEnabled,
    p_locked: flag(fd, "locked"),
  });
  if (error) return { error: meetError(error) };
  touched(id);
  return { ok: true, message: "Rapat diperbarui." };
}

export async function reviewMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  // Department heads review their own members' requests; portal_meet_review checks which.
  await requireLeader();
  const id = text(fd, "id");
  const approve = text(fd, "decision") === "approve";
  const note = text(fd, "note");
  if (!UUID.test(id)) return { error: "Rapat tidak valid." };
  if (note.length > 500) return { error: "Catatan maksimal 500 karakter." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_review", { p_meeting: id, p_approve: approve, p_note: note });
  if (error) return { error: meetError(error) };
  touched(id);
  revalidatePath("/admin", "layout");
  return { ok: true, message: approve ? "Disetujui. Undangan sudah dikirim ke peserta." : "Pengajuan ditolak." };
}

export async function cancelMeeting(meetingId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_cancel", { p_meeting: meetingId });
  if (error) return { error: meetError(error) };
  touched(meetingId);
  return { ok: true };
}

export async function setMembers(meetingId: string, add: string[], remove: string[]): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_members", {
    p_meeting: meetingId,
    p_add: ids(add),
    p_remove: ids(remove),
  });
  if (error) return { error: meetError(error) };
  for (const id of ids(remove)) await lkRemove(meetingId, id);
  touched(meetingId);
  return { ok: true };
}

export async function setRole(meetingId: string, userId: string, role: "cohost" | "participant"): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || !UUID.test(userId) || (role !== "cohost" && role !== "participant")) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_set_role", { p_meeting: meetingId, p_user: userId, p_role: role });
  if (error) return { error: meetError(error) };
  await syncRights(supabase, meetingId, userId);
  touched(meetingId);
  return { ok: true };
}

export async function setRights(
  meetingId: string,
  userId: string,
  rights: { canSpeak?: boolean; canVideo?: boolean; canShare?: boolean },
): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || !UUID.test(userId)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_set_rights", {
    p_meeting: meetingId,
    p_user: userId,
    p_can_speak: typeof rights.canSpeak === "boolean" ? rights.canSpeak : null,
    p_can_video: typeof rights.canVideo === "boolean" ? rights.canVideo : null,
    p_can_share: typeof rights.canShare === "boolean" ? rights.canShare : null,
  } as { p_meeting: string; p_user: string; p_can_speak: boolean; p_can_video: boolean; p_can_share: boolean });
  if (error) return { error: meetError(error) };
  await syncRights(supabase, meetingId, userId);
  return { ok: true };
}

/** Pushes a member's current role and rights to their live LiveKit session. */
async function syncRights(supabase: Awaited<ReturnType<typeof createClient>>, meetingId: string, userId: string) {
  const [{ data: m }, { data: mt }, { data: p }] = await Promise.all([
    supabase.from("portal_meeting_members").select("role, can_speak, can_video, can_share").eq("meeting_id", meetingId).eq("user_id", userId).maybeSingle(),
    supabase.from("portal_meetings").select("screen_share").eq("id", meetingId).maybeSingle(),
    supabase.from("profiles").select("employee_code").eq("id", userId).maybeSingle(),
  ]);
  if (!m || !mt) return;
  const lead = m.role !== "participant";
  await lkSetRights(
    meetingId,
    userId,
    {
      canSpeak: lead || m.can_speak,
      canVideo: lead || m.can_video,
      canShare: lead || (m.can_share && mt.screen_share === "everyone"),
    },
    m.role as MeetingRole,
    p?.employee_code ?? null,
  );
}

export async function rsvp(meetingId: string, answer: "accepted" | "declined"): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || (answer !== "accepted" && answer !== "declined")) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_rsvp", { p_meeting: meetingId, p_rsvp: answer });
  if (error) return { error: meetError(error) };
  touched(meetingId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// The room

export type JoinResult =
  | { status: "admitted"; url: string; token: string; role: MeetingRole; muteOnJoin: boolean; rights: { canSpeak: boolean; canVideo: boolean; canShare: boolean } }
  | { status: "not_started" | "waiting" | "removed" | "locked" | "consent_required" | "livekit_off" }
  | { status: "error"; error: string };

export async function startMeeting(meetingId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_start", { p_meeting: meetingId });
  if (error) return { error: meetError(error) };
  touched(meetingId);
  return { ok: true };
}

/** Asks to enter; when admitted, returns a LiveKit token limited to the member's rights. */
export async function joinMeeting(meetingId: string): Promise<JoinResult> {
  const staff = await requireStaff();
  if (!UUID.test(meetingId)) return { status: "error", error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { data: status, error } = await supabase.rpc("portal_meet_join", { p_meeting: meetingId });
  if (error) return { status: "error", error: meetError(error) };
  if (status !== "admitted") return { status: status as "not_started" | "waiting" | "removed" | "locked" };
  if (!livekitEnabled()) return { status: "livekit_off" };
  const { data: rows, error: connectError } = await supabase.rpc("portal_meet_connect", { p_meeting: meetingId });
  if (connectError) {
    if (connectError.message === "consent_required") return { status: "consent_required" };
    if (connectError.message === "not_admitted") return { status: "waiting" };
    return { status: "error", error: meetError(connectError) };
  }
  const row = rows?.[0];
  if (!row) return { status: "error", error: "Rapat tidak ditemukan." };
  const rights = { canSpeak: row.can_speak, canVideo: row.can_video, canShare: row.can_share };
  const minted = await meetToken({
    meetingId,
    identity: staff.id,
    name: row.name,
    role: row.role as MeetingRole,
    code: row.code,
    rights,
  });
  if (!minted) return { status: "livekit_off" };
  return { status: "admitted", ...minted, role: row.role as MeetingRole, muteOnJoin: row.mute_on_join, rights };
}

export async function admit(meetingId: string, userIds: string[], allow: boolean): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_admit", { p_meeting: meetingId, p_users: ids(userIds), p_admit: allow });
  if (error) return { error: meetError(error) };
  return { ok: true };
}

export async function removeFromMeeting(meetingId: string, userId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || !UUID.test(userId)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_remove", { p_meeting: meetingId, p_user: userId });
  if (error) return { error: meetError(error) };
  await lkRemove(meetingId, userId);
  return { ok: true };
}

export async function readmit(meetingId: string, userId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || !UUID.test(userId)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_readmit", { p_meeting: meetingId, p_user: userId });
  if (error) return { error: meetError(error) };
  return { ok: true };
}

export async function muteParticipant(meetingId: string, userId: string, kind: "mic" | "camera" | "screen"): Promise<ActionResult> {
  const staff = await requireStaff();
  if (!UUID.test(meetingId) || !IDENTITY.test(userId) || !["mic", "camera", "screen"].includes(kind)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  if (!(await canManage(supabase, meetingId, staff))) return { error: "Hanya host atau co-host." };
  await lkMute(meetingId, userId, kind);
  return { ok: true };
}

export async function muteEveryone(meetingId: string): Promise<ActionResult> {
  const staff = await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  if (!(await canManage(supabase, meetingId, staff))) return { error: "Hanya host atau co-host." };
  const { data: leads } = await supabase.from("portal_meeting_members").select("user_id").eq("meeting_id", meetingId).neq("role", "participant");
  await lkMuteAll(meetingId, [staff.id, ...(leads ?? []).map((x) => x.user_id)]);
  return { ok: true };
}

/** In-room switches for hosts: lock the meeting (nobody else can enter) and turn chat on or off for participants. */
export async function setRoomOptions(meetingId: string, options: { locked?: boolean; chatEnabled?: boolean }): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { data: m } = await supabase
    .from("portal_meetings")
    .select("title, agenda, starts_at, ends_at, waiting_room, mute_on_join, screen_share, chat_enabled, locked")
    .eq("id", meetingId)
    .maybeSingle();
  if (!m) return { error: MEET_ERRORS.not_found };
  const { error } = await supabase.rpc("portal_meet_update", {
    p_meeting: meetingId,
    p_title: m.title,
    p_agenda: m.agenda,
    p_starts_at: m.starts_at,
    p_ends_at: m.ends_at,
    p_waiting_room: m.waiting_room,
    p_mute_on_join: m.mute_on_join,
    p_screen_share: m.screen_share,
    p_chat_enabled: typeof options.chatEnabled === "boolean" ? options.chatEnabled : m.chat_enabled,
    p_locked: typeof options.locked === "boolean" ? options.locked : m.locked,
  });
  if (error) return { error: meetError(error) };
  touched(meetingId);
  return { ok: true };
}

export async function endMeeting(meetingId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_end", { p_meeting: meetingId });
  if (error) return { error: meetError(error) };
  await lkEnd(meetingId);
  touched(meetingId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Outside guests (guest link, e.g. interview candidates)

/** Turns the meeting's guest link on (returns the existing one), gives it a new token, or turns it off. */
export async function setGuestLink(meetingId: string, action: "enable" | "rotate" | "disable"): Promise<ActionResult & { token?: string | null }> {
  await requireStaff();
  if (!UUID.test(meetingId) || !["enable", "rotate", "disable"].includes(action)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_meet_guest_link", { p_meeting: meetingId, p_action: action });
  if (error) return { error: meetError(error) };
  revalidatePath(`/admin/meet/${meetingId}`);
  return { ok: true, token: data ?? null };
}

export async function admitGuests(meetingId: string, guestIds: string[], allow: boolean): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId)) return { error: "Rapat tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_guest_admit", { p_meeting: meetingId, p_guests: ids(guestIds), p_admit: allow });
  if (error) return { error: meetError(error) };
  return { ok: true };
}

export async function removeGuest(meetingId: string, guestId: string): Promise<ActionResult> {
  await requireStaff();
  if (!UUID.test(meetingId) || !UUID.test(guestId)) return { error: "Data tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_guest_remove", { p_meeting: meetingId, p_guest: guestId });
  if (error) return { error: meetError(error) };
  await lkRemove(meetingId, guestIdentity(guestId));
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Meeting Storage

export async function grantStorage(userId: string, grant: boolean): Promise<ActionResult> {
  const staff = await requireStaff();
  if (!staff.isFounder) return { error: "Hanya Executive Lead yang bisa memberi akses." };
  if (!UUID.test(userId)) return { error: "Akun tidak valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_meet_storage_grant", { p_user: userId, p_grant: grant });
  if (error) return { error: meetError(error) };
  revalidatePath("/admin/meet/storage");
  return { ok: true };
}

export async function deleteRecording(recordingId: string): Promise<ActionResult> {
  const staff = await requireStaff();
  if (!staff.isFounder) return { error: "Hanya Executive Lead yang bisa menghapus rekaman." };
  if (!UUID.test(recordingId)) return { error: "Rekaman tidak valid." };
  const supabase = await createClient();
  const { data: rec } = await supabase.from("portal_meeting_recordings").select("segments").eq("id", recordingId).maybeSingle();
  const paths = ((rec?.segments ?? []) as { path?: string }[]).map((s) => s.path).filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from("meet-recordings").remove(paths);
  const { error } = await supabase.rpc("portal_meet_record_delete", { p_recording: recordingId });
  if (error) return { error: meetError(error) };
  revalidatePath("/admin/meet/storage");
  return { ok: true };
}
