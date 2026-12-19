import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { isUuid } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";

/** Link target for task notifications: opens the task on its project board (RLS decides whether it is visible). */
export default async function TaskLinkPage({ params }: PageProps<"/admin/workspace/task/[taskId]">) {
  await requireStaff();
  const { taskId } = await params;
  if (!isUuid(taskId)) redirect("/admin/workspace");
  const supabase = await createClient();
  const { data } = await supabase.from("portal_tasks").select("id, project_id, department_id").eq("id", taskId).maybeSingle();
  if (!data) redirect("/admin/workspace");
  redirect(`/admin/workspace/${data.department_id}/tasks/${data.project_id}?task=${data.id}`);
}
