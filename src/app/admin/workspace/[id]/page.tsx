import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/portal/avatar";
import { IChevronRight, IVideo } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { getPortalPeople } from "@/lib/portal/people";
import { dayKey, formatDateTime, formatTime } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { ATTENDANCE, CATEGORY, COLOR, PRIORITY, durationLabel, taskCode, type AttendanceStatus, type ColumnCategory, type ProjectColor, type TaskPriority } from "@/lib/portal/work";
import { getDepartmentMembers, getWorkspace } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { DeptChat } from "../dept-chat";
import { AvatarStack, Chip, EmptyState, LiveClock, StartSessionButton } from "../workspace-ui";

export const metadata: Metadata = { title: "Departemen" };

/** Current time (module-level so the page body stays pure for the React lint rules). */
function nowMs(): number {
  return Date.now();
}

export default async function DepartmentOverviewPage({ params }: PageProps<"/admin/workspace/[id]">) {
  const staff = await requireStaff();
  const { id } = await params;
  const ws = await getWorkspace(staff, id);
  if (!ws) notFound();
  if (!ws.member && !ws.hr) notFound();
  const supabase = await createClient();
  const tz = await getViewerTimeZone();
  const now = nowMs();
  const today = dayKey(now, tz);
  const [people, members] = await Promise.all([getPortalPeople(), getDepartmentMembers(id)]);
  const person = (uid: string) => people.find((p) => p.id === uid) ?? null;

  const [{ data: presence }, { data: days }, { data: myTasks }, { data: projects }] = await Promise.all([
    ws.live
      ? supabase.from("portal_work_presence").select("user_id, camera_on, joined_at").eq("session_id", ws.live.id).eq("in_room", true)
      : Promise.resolve({ data: [] as { user_id: string; camera_on: boolean; joined_at: string }[] }),
    supabase.from("portal_attendance_days").select("user_id, status, first_in, last_out, worked_seconds, late_minutes, scheduled_start, scheduled_end").eq("department_id", id).eq("work_date", today),
    ws.member
      ? supabase
          .from("portal_task_assignees")
          .select("task:portal_tasks!inner(id, number, title, priority, due_at, completed_at, department_id, project:portal_projects(id, key, name, color), column:portal_task_columns(category, name))")
          .eq("user_id", staff.id)
          .eq("task.department_id", id)
          .is("task.completed_at", null)
          .limit(30)
      : Promise.resolve({ data: [] }),
    ws.member
      ? supabase.from("portal_projects").select("id, name, key, color, due_date, lead_id").eq("department_id", id).eq("status", "active").order("sort_order").limit(12)
      : Promise.resolve({ data: [] as { id: string; name: string; key: string; color: string; due_date: string | null; lead_id: string | null }[] }),
  ]);

  // Progress per project: done / total tasks.
  const projectIds = (projects ?? []).map((p) => p.id);
  const { data: projectTasks } = projectIds.length
    ? await supabase.from("portal_tasks").select("project_id, completed_at").in("project_id", projectIds).limit(5000)
    : { data: [] as { project_id: string; completed_at: string | null }[] };

  const tasks = (myTasks ?? [])
    .map((r) => r.task)
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .sort((a, b) => (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999") || PRIORITY[a.priority as TaskPriority].rank - PRIORITY[b.priority as TaskPriority].rank);
  const inRoom = presence ?? [];
  const leaders = new Set([ws.department.headId, ...ws.department.functions.map((f) => f.managerId)].filter(Boolean) as string[]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
      <LiveRefresh tables={["portal_attendance_days", "portal_tasks", "portal_task_assignees", "portal_projects"]} />
      <div className="min-w-0 space-y-5">
        {/* Work session */}
        <section className="card-float overflow-hidden rounded-[24px]">
          <div className="bg-[radial-gradient(ellipse_at_top_left,#1f2430,#0b0d12_75%)] p-5 text-white sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-brand-300">Sesi kerja</p>
                {ws.live ? (
                  <>
                    <h2 className="mt-2 text-2xl font-bold">{ws.live.title || "Sesi kerja hari ini"}</h2>
                    <p className="mt-1 text-sm text-white/70">
                      Dimulai {formatTime(ws.live.started_at, tz)} · berlangsung <LiveClock since={ws.live.started_at} className="text-white" />
                      {ws.live.host_id && ` · host ${person(ws.live.host_id)?.name ?? "-"}`}
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="mt-2 text-2xl font-bold">Belum dimulai</h2>
                    <p className="mt-1 max-w-lg text-sm text-white/70">
                      Saat jam kerja, pimpinan memulai sesi. Anggota masuk ruang kerja dan menyalakan kamera: kamera menyala = absen masuk, kamera mati / keluar = absen
                      keluar. Sesi direkam otomatis.
                    </p>
                  </>
                )}
              </div>
              {ws.live ? (
                ws.member && (
                  <Link href={`/admin/workspace/${id}/room`} className="btn-accent">
                    <IVideo className="h-4 w-4" />
                    Masuk ruang kerja
                  </Link>
                )
              ) : (
                ws.runs && <StartSessionButton departmentId={id} />
              )}
            </div>
            {ws.live && (
              <div className="mt-5 flex flex-wrap gap-2">
                {inRoom.length === 0 ? (
                  <p className="text-sm text-white/60">Belum ada yang di ruangan.</p>
                ) : (
                  inRoom.map((p) => (
                    <span key={p.user_id} className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-xs font-semibold ring-1 ring-white/10">
                      <Avatar person={person(p.user_id)} size="xs" />
                      {person(p.user_id)?.name ?? "?"}
                      <span className={`h-1.5 w-1.5 rounded-full ${p.camera_on ? "bg-emerald-400" : "bg-white/30"}`} title={p.camera_on ? "Kamera menyala" : "Kamera mati"} />
                    </span>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        {/* My tasks */}
        {ws.member && (
          <section className="card-float rounded-[24px] p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Tugas saya</h2>
              <Link href={`/admin/workspace/${id}/tasks`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
                Semua proyek
                <IChevronRight className="h-4 w-4" />
              </Link>
            </div>
            {tasks.length === 0 ? (
              <EmptyState title="Tidak ada tugas terbuka untuk Anda">Tugas yang ditugaskan ke Anda di departemen ini muncul di sini.</EmptyState>
            ) : (
              <ul className="divide-y divide-silver-100">
                {tasks.map((t) => {
                  const overdue = Boolean(t.due_at && new Date(t.due_at).getTime() < now);
                  const category = (t.column?.category ?? "todo") as ColumnCategory;
                  return (
                    <li key={t.id}>
                      <Link
                        href={`/admin/workspace/${id}/tasks/${t.project?.id}?task=${t.id}`}
                        className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-silver-50"
                      >
                        <span className={`h-9 w-1.5 shrink-0 rounded-full ${COLOR[(t.project?.color ?? "orange") as ProjectColor].solid}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-900">{t.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-silver-500">
                            <span className="font-mono">{taskCode(t.project?.key ?? "?", t.number)}</span>
                            <span>{t.project?.name}</span>
                            {t.due_at && <span className={overdue ? "font-semibold text-red-600" : ""}>Tenggat {formatDateTime(t.due_at, tz)}</span>}
                          </span>
                        </span>
                        <Chip className={PRIORITY[t.priority as TaskPriority].className}>{PRIORITY[t.priority as TaskPriority].label}</Chip>
                        <Chip className={CATEGORY[category].className}>{t.column?.name ?? CATEGORY[category].label}</Chip>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* Projects */}
        {ws.member && (projects ?? []).length > 0 && (
          <section className="card-float rounded-[24px] p-5 sm:p-6">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Proyek aktif</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {(projects ?? []).map((p) => {
                const all = (projectTasks ?? []).filter((t) => t.project_id === p.id);
                const done = all.filter((t) => t.completed_at).length;
                const pct = all.length ? Math.round((done / all.length) * 100) : 0;
                return (
                  <Link key={p.id} href={`/admin/workspace/${id}/tasks/${p.id}`} className="rounded-2xl bg-white p-4 ring-1 ring-silver-200 transition hover:ring-silver-400">
                    <span className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${COLOR[p.color as ProjectColor].solid}`} />
                      <span className="truncate font-semibold text-ink-900">{p.name}</span>
                      <span className="ml-auto font-mono text-xs text-silver-500">{p.key}</span>
                    </span>
                    <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-silver-100">
                      <span className={`block h-full rounded-full ${COLOR[p.color as ProjectColor].solid}`} style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-1.5 flex justify-between text-xs text-silver-500">
                      <span>
                        {done}/{all.length} selesai
                      </span>
                      <span>{pct}%</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <div className="min-w-0 space-y-5">
        {/* Today's attendance */}
        <section className="card-float rounded-[24px] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Absensi hari ini</h2>
            <Link href={`/admin/workspace/${id}/attendance`} className="text-xs font-semibold text-brand-700 hover:text-brand-800">
              Detail
            </Link>
          </div>
          {members.length === 0 ? (
            <p className="text-sm text-silver-500">Belum ada anggota.</p>
          ) : (
            <ul className="space-y-2.5">
              {members.map((m) => {
                const d = (days ?? []).find((x) => x.user_id === m.id);
                const status = (d?.status ?? null) as AttendanceStatus | null;
                const p = person(m.id);
                return (
                  <li key={m.id} className="flex items-center gap-3">
                    <Avatar person={p} size="sm" showOnline />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm font-semibold text-ink-900">
                        {p?.name ?? "?"}
                        {leaders.has(m.id) && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide text-brand-600">Pimpinan</span>}
                      </span>
                      <span className="block truncate text-xs text-silver-500">
                        {d?.first_in ? `Masuk ${formatTime(d.first_in, tz)}` : d?.scheduled_start ? `Jadwal ${formatTime(d.scheduled_start, tz)}` : "Tidak ada jadwal"}
                        {d && d.worked_seconds > 0 && ` · ${durationLabel(d.worked_seconds)}`}
                      </span>
                    </span>
                    {status ? (
                      <Chip className={ATTENDANCE[status].className}>{ATTENDANCE[status].label}</Chip>
                    ) : (
                      <span className="text-xs text-silver-400">Libur</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {ws.member && (
          <section className="card-float flex h-[560px] flex-col overflow-hidden rounded-[24px]">
            <div className="flex items-center justify-between border-b border-silver-100 px-5 py-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Diskusi departemen</h2>
              {ws.live && <AvatarStack ids={inRoom.map((p) => p.user_id)} max={3} size="xs" />}
            </div>
            <DeptChat departmentId={id} canModerate={ws.runs} className="flex-1" />
          </section>
        )}
      </div>
    </div>
  );
}
