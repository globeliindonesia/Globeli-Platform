/**
 * Loads one project board (project, columns, cards with their counters). Used by the server page for the first render
 * and by the browser board to reload after realtime changes. Client-safe: takes either Supabase client.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { parseLabels, type ColumnCategory, type ProjectColor, type ProjectLabel, type TaskPriority } from "./work";

export type BoardProject = {
  id: string;
  department_id: string;
  name: string;
  key: string;
  description: string;
  color: ProjectColor;
  status: "active" | "archived";
  lead_id: string | null;
  due_date: string | null;
  labels: ProjectLabel[];
  created_by: string | null;
};

export type BoardColumn = { id: string; name: string; category: ColumnCategory; wip_limit: number | null; sort_order: number };

export type BoardTask = {
  id: string;
  number: number;
  title: string;
  priority: TaskPriority;
  labels: string[];
  start_date: string | null;
  due_at: string | null;
  estimate_minutes: number | null;
  column_id: string;
  sort_order: number;
  created_by: string | null;
  completed_at: string | null;
  created_at: string;
  files: number;
  assignees: string[];
  checks: { done: number; total: number };
  comments: number;
  pendingReview: boolean;
};

export type BoardData = { project: BoardProject; columns: BoardColumn[]; tasks: BoardTask[] };

const TASK_SELECT =
  "id, number, title, priority, labels, start_date, due_at, estimate_minutes, column_id, sort_order, created_by, completed_at, created_at, attachments, assignees:portal_task_assignees(user_id), checklist:portal_task_checklist(done), comments:portal_task_comments(count), submissions:portal_task_submissions(status)";

export async function fetchBoard(supabase: SupabaseClient<Database>, projectId: string): Promise<BoardData | null> {
  const [{ data: project }, { data: columns }, { data: tasks }] = await Promise.all([
    supabase.from("portal_projects").select("id, department_id, name, key, description, color, status, lead_id, due_date, labels, created_by").eq("id", projectId).maybeSingle(),
    supabase.from("portal_task_columns").select("id, name, category, wip_limit, sort_order").eq("project_id", projectId).order("sort_order").order("created_at"),
    supabase.from("portal_tasks").select(TASK_SELECT).eq("project_id", projectId).order("sort_order").limit(2000),
  ]);
  if (!project) return null;
  return {
    project: {
      ...project,
      color: project.color as ProjectColor,
      status: project.status as BoardProject["status"],
      labels: parseLabels(project.labels),
    },
    columns: (columns ?? []).map((c) => ({ ...c, category: c.category as ColumnCategory })),
    tasks: (tasks ?? []).map((t) => ({
      id: t.id,
      number: t.number,
      title: t.title,
      priority: t.priority as TaskPriority,
      labels: t.labels,
      start_date: t.start_date,
      due_at: t.due_at,
      estimate_minutes: t.estimate_minutes,
      column_id: t.column_id,
      sort_order: t.sort_order,
      created_by: t.created_by,
      completed_at: t.completed_at,
      created_at: t.created_at,
      files: Array.isArray(t.attachments) ? t.attachments.length : 0,
      assignees: (t.assignees ?? []).map((a) => a.user_id),
      checks: { done: (t.checklist ?? []).filter((c) => c.done).length, total: (t.checklist ?? []).length },
      comments: t.comments?.[0]?.count ?? 0,
      pendingReview: (t.submissions ?? []).some((s) => s.status === "pending"),
    })),
  };
}
