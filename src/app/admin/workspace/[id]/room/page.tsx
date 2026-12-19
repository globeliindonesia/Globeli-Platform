import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { livekitEnabled } from "@/lib/portal/livekit";
import { getDepartmentMembers, getWorkspace } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { WorkRoom } from "./work-room";

export const metadata: Metadata = { title: "Ruang kerja" };

export default async function WorkRoomPage({ params }: PageProps<"/admin/workspace/[id]/room">) {
  const staff = await requireStaff();
  const { id } = await params;
  const ws = await getWorkspace(staff, id);
  if (!ws || !(ws.member || ws.guest)) notFound();
  const supabase = await createClient();
  const [members, { data: others }] = await Promise.all([
    getDepartmentMembers(id),
    // People a leader may invite: active staff of other departments (never the Executive Lead).
    ws.runs
      ? supabase.from("profiles").select("id").eq("is_active", true).neq("rank", "founder").or(`department_id.is.null,department_id.neq.${id}`)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  const leaders = [ws.department.headId, ...ws.department.functions.map((f) => f.managerId)].filter((x): x is string => Boolean(x));

  return (
    <WorkRoom
      department={{ id, name: ws.department.name }}
      initialSession={ws.live}
      runs={ws.runs}
      member={ws.member}
      isFounder={staff.isFounder}
      videoEnabled={livekitEnabled()}
      memberIds={members.map((m) => m.id)}
      leaderIds={leaders}
      inviteIds={(others ?? []).map((p) => p.id)}
    />
  );
}
