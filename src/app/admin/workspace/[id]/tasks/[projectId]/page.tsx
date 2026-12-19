import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { fetchBoard } from "@/lib/portal/board-data";
import { getDepartmentMembers, getWorkspace, isUuid } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { Board } from "./board";

export const metadata: Metadata = { title: "Papan proyek" };

export default async function ProjectBoardPage({ params, searchParams }: PageProps<"/admin/workspace/[id]/tasks/[projectId]">) {
  const staff = await requireStaff();
  const { id, projectId } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(staff, id);
  if (!ws || !ws.member || !isUuid(projectId)) notFound();
  const supabase = await createClient();
  const [data, members] = await Promise.all([fetchBoard(supabase, projectId), getDepartmentMembers(id)]);
  if (!data || data.project.department_id !== id) notFound();
  // The Executive Lead can be given tasks too, but only offers themselves in the pickers.
  const memberIds = [...new Set([...members.map((m) => m.id), ...(staff.isOwner ? [staff.id] : [])])];
  const openTask = typeof sp.task === "string" && isUuid(sp.task) ? sp.task : null;

  return <Board initial={data} departmentId={id} runs={ws.runs} memberIds={memberIds} openTaskId={openTask} />;
}
