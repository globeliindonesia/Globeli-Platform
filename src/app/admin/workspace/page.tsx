import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { IChevronRight, IUsers, IVideo } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { getDepartments } from "@/lib/portal/departments";
import { dayKey } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { SESSION_SELECT, canViewWorkRecordings, type WorkSession } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { AvatarStack, EmptyState, LiveClock, StartSessionButton } from "./workspace-ui";

export const metadata: Metadata = { title: "Departemen" };

export default async function WorkspaceHubPage() {
  const staff = await requireStaff();
  const supabase = await createClient();
  const tz = await getViewerTimeZone();
  const hr = staff.permissions.includes("attendance");
  const recordings = await canViewWorkRecordings(staff);
  const all = await getDepartments(supabase);
  const open = all.filter((d) => staff.isOwner || hr || recordings || d.id === staff.department_id);

  // Live sessions the member can see: their own department's, ones they were invited to, all for the Executive Lead / HR.
  const [{ data: sessions }, { data: guestRows }] = await Promise.all([
    supabase.from("portal_work_sessions").select(SESSION_SELECT).eq("status", "live"),
    supabase.from("portal_work_session_guests").select("session_id").eq("user_id", staff.id),
  ]);
  const live = (sessions ?? []) as WorkSession[];
  const invitedIds = new Set((guestRows ?? []).map((g) => g.session_id));
  const invitations = live.filter((s) => invitedIds.has(s.id) && s.department_id !== staff.department_id && !staff.isOwner);

  if (!staff.isOwner && !hr && !recordings && invitations.length === 0 && staff.department_id) {
    redirect(`/admin/workspace/${staff.department_id}`);
  }

  const today = dayKey(new Date(), tz);
  const liveIds = live.map((s) => s.id);
  const [{ data: presence }, { data: tasks }, { data: mine }, { data: days }] = await Promise.all([
    liveIds.length
      ? supabase.from("portal_work_presence").select("session_id, user_id, camera_on").in("session_id", liveIds).eq("in_room", true)
      : Promise.resolve({ data: [] as { session_id: string; user_id: string; camera_on: boolean }[] }),
    supabase.from("portal_tasks").select("department_id").is("completed_at", null).limit(5000),
    supabase.from("portal_task_assignees").select("task:portal_tasks!inner(department_id, completed_at)").eq("user_id", staff.id).limit(2000),
    supabase.from("portal_attendance_days").select("department_id, status, approval").eq("work_date", today),
  ]);
  const count = <T,>(rows: T[] | null, pick: (r: T) => boolean) => (rows ?? []).filter(pick).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["portal_work_sessions", "portal_work_session_guests", "portal_attendance_days"]} />
      <AdminHeading
        eyebrow="Kantor"
        title="Departemen"
        description={
          staff.isOwner
            ? "Ruang kerja setiap departemen: sesi kerja dengan kamera (absen otomatis + rekaman), tugas & proyek, jadwal, izin dan absensi. Anda bisa masuk ke departemen mana pun kapan saja."
            : "Ruang kerja departemen Anda: sesi kerja dengan kamera (absen otomatis), tugas & proyek, jadwal, izin dan absensi."
        }
      />

      {invitations.length > 0 && (
        <section className="card-float rounded-[24px] p-5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Undangan sesi kerja</h2>
          <ul className="mt-3 divide-y divide-silver-100">
            {invitations.map((s) => {
              const dept = all.find((d) => d.id === s.department_id);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-ink-900">{dept?.name ?? "Departemen"}</p>
                    <p className="text-sm text-silver-600">
                      Anda diundang ke sesi kerja yang sedang berlangsung · <LiveClock since={s.started_at} />
                    </p>
                  </div>
                  <Link href={`/admin/workspace/${s.department_id}/room`} className="btn-accent">
                    <IVideo className="h-4 w-4" />
                    Masuk
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {open.length === 0 ? (
        <EmptyState icon={<IUsers className="h-6 w-6" />} title="Anda belum masuk departemen mana pun">
          Executive Lead menempatkan setiap pegawai ke satu departemen. Setelah itu ruang kerja departemen Anda muncul di sini.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {open.map((d) => {
            const session = live.find((s) => s.department_id === d.id) ?? null;
            const inRoom = (presence ?? []).filter((p) => session && p.session_id === session.id);
            const runs = staff.isOwner || d.headId === staff.id || d.functions.some((f) => f.managerId === staff.id);
            const member = staff.isOwner || d.id === staff.department_id;
            const openTasks = count(tasks, (t) => t.department_id === d.id);
            const myTasks = count(mine, (r) => r.task?.department_id === d.id && !r.task?.completed_at);
            const deptDays = (days ?? []).filter((x) => x.department_id === d.id);
            const working = deptDays.filter((x) => x.status === "working").length;
            const late = deptDays.filter((x) => x.status === "late").length;
            const missing = deptDays.filter((x) => x.status === "missing" || x.status === "absent").length;
            return (
              <article key={d.id} className="card-float flex flex-col rounded-[28px] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-silver-500">Departemen</p>
                    <h2 className="mt-1 truncate text-xl font-bold text-ink-900">{d.name}</h2>
                    <p className="mt-0.5 truncate text-sm text-silver-600">
                      {d.headName ? `Dipimpin ${d.headName}` : d.functions.length ? d.functions.map((f) => `${f.name}: ${f.managerName ?? "-"}`).join(" · ") : "Belum ada kepala"}
                    </p>
                  </div>
                  {session ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 ring-1 ring-red-200">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                      Live
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-silver-100 px-2.5 py-1 text-xs font-semibold text-silver-600">Belum mulai</span>
                  )}
                </div>

                <div className="mt-4 rounded-2xl bg-silver-50 p-3.5 ring-1 ring-silver-100">
                  {session ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink-900">{session.title || "Sesi kerja hari ini"}</p>
                        <p className="text-xs text-silver-600">
                          Berlangsung <LiveClock since={session.started_at} /> · {inRoom.length} di ruangan
                        </p>
                      </div>
                      <AvatarStack ids={inRoom.map((p) => p.user_id)} max={4} />
                    </div>
                  ) : (
                    <p className="text-sm text-silver-600">Sesi kerja belum dimulai. Rekaman dan absen berjalan setelah pimpinan memulai sesi.</p>
                  )}
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-white p-2.5 ring-1 ring-silver-100">
                    <dt className="text-[11px] font-medium text-silver-500">Tugas aktif</dt>
                    <dd className="text-lg font-bold text-ink-900">{member ? openTasks : "-"}</dd>
                  </div>
                  <div className="rounded-2xl bg-white p-2.5 ring-1 ring-silver-100">
                    <dt className="text-[11px] font-medium text-silver-500">Sedang kerja</dt>
                    <dd className="text-lg font-bold text-emerald-600">{working}</dd>
                  </div>
                  <div className="rounded-2xl bg-white p-2.5 ring-1 ring-silver-100">
                    <dt className="text-[11px] font-medium text-silver-500">Telat / belum</dt>
                    <dd className={`text-lg font-bold ${late + missing ? "text-orange-600" : "text-ink-900"}`}>{late + missing}</dd>
                  </div>
                </dl>
                {member && myTasks > 0 && <p className="mt-3 text-xs font-medium text-brand-700">{myTasks} tugas ditugaskan ke Anda</p>}

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                  <Link href={`/admin/workspace/${d.id}`} className="btn-secondary">
                    Buka departemen
                    <IChevronRight className="h-4 w-4" />
                  </Link>
                  {member && session && (
                    <Link href={`/admin/workspace/${d.id}/room`} className="btn-accent">
                      <IVideo className="h-4 w-4" />
                      Masuk ruang kerja
                    </Link>
                  )}
                  {runs && !session && <StartSessionButton departmentId={d.id} />}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
