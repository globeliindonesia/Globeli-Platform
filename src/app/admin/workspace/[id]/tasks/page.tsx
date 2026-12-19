import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/portal/avatar";
import { ILayoutGrid } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { getPortalPeople } from "@/lib/portal/people";
import { formatDate, formatDateTime } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { CATEGORY, COLOR, PRIORITY, taskCode, type ColumnCategory, type ProjectColor, type TaskPriority } from "@/lib/portal/work";
import { getDepartmentMembers, getWorkspace } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { Chip, EmptyState } from "../../workspace-ui";
import { NewProjectButton } from "./project-form";

export const metadata: Metadata = { title: "Tugas & proyek" };

/** Current time (module-level so the page body stays pure for the React lint rules). */
function nowMs(): number {
  return Date.now();
}

export default async function TasksPage({ params, searchParams }: PageProps<"/admin/workspace/[id]/tasks">) {
  const staff = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(staff, id);
  if (!ws || !ws.member) notFound();
  const archived = sp.arsip === "1";
  const supabase = await createClient();
  const tz = await getViewerTimeZone();
  const now = nowMs();

  const [people, members, { data: projects }, { data: tasks }, { data: mine }, { data: reviews }] = await Promise.all([
    getPortalPeople(),
    getDepartmentMembers(id),
    supabase
      .from("portal_projects")
      .select("id, name, key, description, color, status, lead_id, due_date, created_at")
      .eq("department_id", id)
      .eq("status", archived ? "archived" : "active")
      .order("sort_order"),
    supabase.from("portal_tasks").select("project_id, completed_at, due_at, assignees:portal_task_assignees(user_id)").eq("department_id", id).limit(5000),
    supabase
      .from("portal_task_assignees")
      .select("task:portal_tasks!inner(id, number, title, priority, due_at, completed_at, department_id, project:portal_projects(id, key, name, color), column:portal_task_columns(category, name))")
      .eq("user_id", staff.id)
      .eq("task.department_id", id)
      .is("task.completed_at", null)
      .limit(50),
    supabase
      .from("portal_task_submissions")
      .select("id, created_at, submitted_by, task:portal_tasks!inner(id, number, title, department_id, created_by, project:portal_projects(id, key, name, lead_id))")
      .eq("status", "pending")
      .eq("task.department_id", id)
      .order("created_at")
      .limit(50),
  ]);
  const person = (uid: string | null) => (uid ? people.find((p) => p.id === uid) ?? null : null);
  const myTasks = (mine ?? [])
    .map((r) => r.task)
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .sort((a, b) => (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999"));
  // Results this member may review: leaders see all; others the ones on tasks they created or projects they lead.
  const toReview = (reviews ?? []).filter(
    (r) => r.task && r.submitted_by !== staff.id && (ws.runs || r.task.created_by === staff.id || r.task.project?.lead_id === staff.id),
  );
  const memberIds = [...new Set([...members.map((m) => m.id), ...(staff.isOwner ? [staff.id] : [])])];

  return (
    <div className="space-y-5">
      <LiveRefresh tables={["portal_projects", "portal_tasks", "portal_task_assignees"]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Link
            href={`/admin/workspace/${id}/tasks`}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${!archived ? "bg-ink-900 text-white" : "bg-white text-ink-800 ring-1 ring-silver-200"}`}
          >
            Proyek aktif
          </Link>
          <Link
            href={`/admin/workspace/${id}/tasks?arsip=1`}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${archived ? "bg-ink-900 text-white" : "bg-white text-ink-800 ring-1 ring-silver-200"}`}
          >
            Arsip
          </Link>
        </div>
        {ws.runs && <NewProjectButton departmentId={id} memberIds={memberIds} />}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {(projects ?? []).length === 0 ? (
            <EmptyState icon={<ILayoutGrid className="h-6 w-6" />} title={archived ? "Belum ada proyek diarsipkan" : "Belum ada proyek"}>
              {ws.runs
                ? "Buat proyek untuk mengelompokkan tugas: setiap proyek punya papan kolom (Backlog, Dikerjakan, Review, Selesai) yang bisa diatur."
                : "Pimpinan departemen membuat proyek. Tugas untuk Anda akan muncul di sini."}
            </EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {(projects ?? []).map((p) => {
                const all = (tasks ?? []).filter((t) => t.project_id === p.id);
                const done = all.filter((t) => t.completed_at).length;
                const overdue = all.filter((t) => !t.completed_at && t.due_at && new Date(t.due_at).getTime() < now).length;
                const people = [...new Set(all.flatMap((t) => (t.assignees ?? []).map((a) => a.user_id)))];
                const pct = all.length ? Math.round((done / all.length) * 100) : 0;
                const lead = person(p.lead_id);
                return (
                  <Link key={p.id} href={`/admin/workspace/${id}/tasks/${p.id}`} className="card-float group flex flex-col rounded-[24px] p-5 transition hover:-translate-y-0.5">
                    <span className="flex items-start gap-3">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-bold text-white ${COLOR[p.color as ProjectColor].solid}`}>
                        {p.key.slice(0, 3)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-bold text-ink-900">{p.name}</span>
                        <span className="block truncate text-xs text-silver-500">
                          {p.key} · {lead ? `Lead ${lead.name}` : "Tanpa lead"}
                          {p.due_date && ` · target ${formatDate(p.due_date)}`}
                        </span>
                      </span>
                    </span>
                    {p.description && <span className="mt-3 line-clamp-2 text-sm text-silver-600">{p.description}</span>}
                    <span className="mt-4 block h-2 overflow-hidden rounded-full bg-silver-100">
                      <span className={`block h-full rounded-full ${COLOR[p.color as ProjectColor].solid}`} style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-2 flex items-center justify-between text-xs text-silver-600">
                      <span>
                        {done}/{all.length} tugas selesai · {pct}%
                      </span>
                      {overdue > 0 && <span className="font-semibold text-red-600">{overdue} lewat tenggat</span>}
                    </span>
                    {people.length > 0 && (
                      <span className="mt-3 flex -space-x-2">
                        {people.slice(0, 6).map((uid) => (
                          <span key={uid} className="rounded-full ring-2 ring-white">
                            <Avatar person={person(uid)} size="xs" />
                          </span>
                        ))}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-5">
          {toReview.length > 0 && (
            <section className="card-float rounded-[24px] p-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Menunggu review Anda · {toReview.length}</h2>
              <ul className="space-y-2">
                {toReview.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/admin/workspace/${id}/tasks/${r.task?.project?.id}?task=${r.task?.id}`}
                      className="flex items-center gap-3 rounded-2xl bg-violet-50/60 p-3 ring-1 ring-violet-100 transition hover:ring-violet-300"
                    >
                      <Avatar person={person(r.submitted_by)} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-900">{r.task?.title}</span>
                        <span className="block truncate text-xs text-silver-600">
                          {taskCode(r.task?.project?.key ?? "?", r.task?.number ?? 0)} · dari {person(r.submitted_by)?.name ?? "?"} · {formatDateTime(r.created_at, tz)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card-float rounded-[24px] p-5">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Tugas saya · {myTasks.length}</h2>
            {myTasks.length === 0 ? (
              <p className="text-sm text-silver-500">Tidak ada tugas terbuka untuk Anda.</p>
            ) : (
              <ul className="space-y-1">
                {myTasks.map((t) => {
                  const category = (t.column?.category ?? "todo") as ColumnCategory;
                  const late = t.due_at && new Date(t.due_at).getTime() < now;
                  return (
                    <li key={t.id}>
                      <Link
                        href={`/admin/workspace/${id}/tasks/${t.project?.id}?task=${t.id}`}
                        className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-silver-50"
                      >
                        <span className={`h-2 w-2 shrink-0 rounded-full ${PRIORITY[t.priority as TaskPriority].dot}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-900">{t.title}</span>
                          <span className="block truncate text-xs text-silver-500">
                            <span className="font-mono">{taskCode(t.project?.key ?? "?", t.number)}</span>
                            {t.due_at && <span className={late ? " font-semibold text-red-600" : ""}> · {formatDateTime(t.due_at, tz)}</span>}
                          </span>
                        </span>
                        <Chip className={CATEGORY[category].className}>{t.column?.name ?? CATEGORY[category].label}</Chip>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
