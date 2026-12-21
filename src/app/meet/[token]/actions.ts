"use server";

import { guestMeetToken, livekitEnabled } from "@/lib/portal/livekit";
import { meetError } from "@/lib/portal/meet";
import { createClient } from "@/lib/supabase/server";

/*
 * Public Server Actions for outside guests of a Public Meeting (no account). They are public endpoints on purpose:
 * every call is checked in SQL by the link token or by the guest's own secret (portal_meet_guest_* functions,
 * SECURITY DEFINER, executable by anon). A LiveKit token is only minted after portal_meet_guest_connect confirms
 * that the host admitted this guest and the meeting is live.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const SECRET = /^[0-9a-f]{48}$/;

export type GuestRequestResult = { ok: true; guestId: string; secret: string } | { ok: false; error: string };
export type GuestStatus = {
  status: "waiting" | "admitted" | "denied" | "removed" | "left" | "unknown";
  meetingStatus: string;
  title: string;
  endsAt: string | null;
};
export type GuestJoinResult =
  | { ok: true; url: string; token: string; muteOnJoin: boolean; title: string }
  | { ok: false; reason: "not_admitted" | "not_live" | "livekit_off" | "error"; error?: string };

export async function requestToJoin(token: string, name: string, email: string, consent: boolean): Promise<GuestRequestResult> {
  if (!TOKEN.test(token)) return { ok: false, error: meetError({ message: "invalid_link" }) };
  const cleanName = String(name ?? "").trim().replace(/\s+/g, " ");
  const cleanEmail = String(email ?? "").trim();
  if (cleanName.length < 2 || cleanName.length > 80) return { ok: false, error: meetError({ message: "invalid_name" }) };
  if (cleanEmail && (cleanEmail.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail))) {
    return { ok: false, error: meetError({ message: "invalid_email" }) };
  }
  if (consent !== true) return { ok: false, error: "Centang persetujuan untuk melanjutkan." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_meet_guest_request", {
    p_token: token,
    p_name: cleanName,
    p_email: cleanEmail,
    p_consent: true,
  });
  const row = data?.[0];
  if (error || !row) return { ok: false, error: meetError(error, "Gagal mengirim permintaan. Coba lagi.") };
  return { ok: true, guestId: row.guest_id, secret: row.secret };
}

/** Heartbeat + status while the guest waits or is in the room. */
export async function guestStatus(guestId: string, secret: string): Promise<GuestStatus | null> {
  if (!UUID.test(guestId) || !SECRET.test(secret)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_meet_guest_status", { p_guest: guestId, p_secret: secret });
  const row = data?.[0];
  if (error || !row) return null;
  const known = ["waiting", "admitted", "denied", "removed", "left"];
  return {
    status: (known.includes(row.status) ? row.status : "unknown") as GuestStatus["status"],
    meetingStatus: row.meeting_status,
    title: row.title,
    endsAt: row.ends_at,
  };
}

export async function joinAsGuest(guestId: string, secret: string): Promise<GuestJoinResult> {
  if (!UUID.test(guestId) || !SECRET.test(secret)) return { ok: false, reason: "error", error: "Data tidak valid." };
  if (!livekitEnabled()) return { ok: false, reason: "livekit_off" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_meet_guest_connect", { p_guest: guestId, p_secret: secret });
  if (error) {
    if (error.message === "not_admitted") return { ok: false, reason: "not_admitted" };
    if (error.message === "not_live") return { ok: false, reason: "not_live" };
    return { ok: false, reason: "error", error: meetError(error) };
  }
  const row = data?.[0];
  if (!row) return { ok: false, reason: "error", error: "Rapat tidak ditemukan." };
  const minted = await guestMeetToken({ meetingId: row.meeting_id, guestId, name: row.name });
  if (!minted) return { ok: false, reason: "livekit_off" };
  return { ok: true, ...minted, muteOnJoin: row.mute_on_join, title: row.title };
}

export async function leaveAsGuest(guestId: string, secret: string): Promise<void> {
  if (!UUID.test(guestId) || !SECRET.test(secret)) return;
  const supabase = await createClient();
  await supabase.rpc("portal_meet_guest_leave", { p_guest: guestId, p_secret: secret });
}
