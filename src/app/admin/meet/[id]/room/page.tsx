import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { livekitEnabled } from "@/lib/portal/livekit";
import type { MeetingRole } from "@/lib/portal/meet";
import { createClient } from "@/lib/supabase/server";
import { MeetRoom } from "./meet-room";

export const metadata: Metadata = { title: "Ruang rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MeetingRoomPage({ params }: PageProps<"/admin/meet/[id]/room">) {
  const staff = await requireStaff();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: meeting }, { data: mine }] = await Promise.all([
    supabase
      .from("portal_meetings")
      .select("id, title, agenda, status, starts_at, ends_at, host_id, started_at, waiting_room, chat_enabled, screen_share, locked, summary, summary_updated_at, summary_updated_by")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("portal_meeting_members").select("role").eq("meeting_id", id).eq("user_id", staff.id).maybeSingle(),
  ]);
  if (!meeting) notFound();
  // Only invited accounts enter the room (pimpinan see every meeting's page, but join only when invited).
  if (!mine) notFound();

  return <MeetRoom meeting={meeting} myRole={mine.role as MeetingRole} isOwner={staff.isOwner} videoEnabled={livekitEnabled()} />;
}
