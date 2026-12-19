import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/portal/avatar";
import { IArrowLeft, IVideo } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { getPortalPeople } from "@/lib/portal/people";
import { getWorkspace } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { LiveClock, StartSessionButton, WorkspaceTabs, type TabKey } from "../workspace-ui";

export default async function DepartmentLayout({ children, params }: LayoutProps<"/admin/workspace/[id]">) {
  const staff = await requireStaff();
  const { id } = await params;
  const ws = await getWorkspace(staff, id);
  if (!ws) notFound();
  const people = await getPortalPeople();
  const head = ws.department.headId ? people.find((p) => p.id === ws.department.headId) ?? null : null;
  const managers = ws.department.functions
    .map((f) => ({ fn: f.name, person: f.managerId ? people.find((p) => p.id === f.managerId) ?? null : null }))
    .filter((m) => m.person);

  const tabs: TabKey[] = [];
  if (ws.member || ws.hr) tabs.push("overview");
  if (ws.member || ws.guest) tabs.push("room");
  if (ws.member) tabs.push("tasks");
  if (ws.member || ws.hr) tabs.push("schedule", "attendance");
  if (ws.recordings) tabs.push("recordings");

  // Badge: submitted results waiting for review by this leader (tasks tab).
  let pendingReviews = 0;
  if (ws.runs) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("portal_task_submissions")
      .select("id, task:portal_tasks!inner(department_id)", { count: "exact", head: true })
      .eq("status", "pending")
      .eq("task.department_id", id);
    pendingReviews = count ?? 0;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <LiveRefresh tables={["portal_work_sessions"]} filter={`department_id=eq.${id}`} />
      <header className="card-float relative overflow-hidden rounded-[28px] p-5 sm:p-6">
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-brand-gradient opacity-[0.08]" />
        <Link href="/admin/workspace" className="inline-flex items-center gap-1.5 text-xs font-semibold text-silver-600 hover:text-ink-900">
          <IArrowLeft className="h-3.5 w-3.5" />
          Semua departemen
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-silver-500">
              <span className="h-px w-6 bg-gradient-to-r from-brand-400 to-brand-600" />
              Departemen
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900">{ws.department.name}</h1>
            {ws.department.description && <p className="mt-1 max-w-2xl text-sm text-silver-600">{ws.department.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {head && (
                <span className="inline-flex items-center gap-2">
                  <Avatar person={head} size="xs" />
                  <span className="font-semibold text-ink-900">{head.name}</span>
                  <span className="text-silver-500">{head.position ?? "Kepala departemen"}</span>
                </span>
              )}
              {managers.map((m) => (
                <span key={m.fn} className="inline-flex items-center gap-2">
                  <Avatar person={m.person} size="xs" />
                  <span className="font-semibold text-ink-900">{m.person?.name}</span>
                  <span className="text-silver-500">{m.fn}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            {ws.live ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 ring-1 ring-red-200">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  Sesi kerja berlangsung · <LiveClock since={ws.live.started_at} />
                </span>
                {(ws.member || ws.guest) && (
                  <Link href={`/admin/workspace/${id}/room`} className="btn-accent">
                    <IVideo className="h-4 w-4" />
                    Masuk ruang kerja
                  </Link>
                )}
              </>
            ) : ws.runs ? (
              <StartSessionButton departmentId={id} />
            ) : (
              <span className="rounded-full bg-silver-100 px-3 py-1 text-xs font-semibold text-silver-600">Sesi kerja belum dimulai</span>
            )}
          </div>
        </div>
        <div className="mt-5">
          <WorkspaceTabs departmentId={id} tabs={tabs} counts={{ tasks: pendingReviews }} />
        </div>
      </header>
      {children}
    </div>
  );
}
