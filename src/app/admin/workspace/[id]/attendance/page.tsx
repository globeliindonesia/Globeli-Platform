import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/portal/avatar";
import { IChevronLeft, IChevronRight } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { formatHM, formatWeekdayDMY } from "@/lib/date-format";
import { getPortalPeople } from "@/lib/portal/people";
import { dayKey } from "@/lib/portal/shared";
import { offsetMinutes, zoneAbbr } from "@/lib/portal/time";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { addDays, durationLabel, isPlainDate, type AttendanceApproval, type AttendanceStatus } from "@/lib/portal/work";
import { getDepartmentMembers, getLeaderIds, getWorkspace, supervises } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "../../workspace-ui";
import { AttendanceTable, type AttendanceRow } from "./attendance-table";

export const metadata: Metadata = { title: "Absensi" };

function nowMs(): number {
  return Date.now();
}

const DAY_MS = 24 * 3600 * 1000;

/** UTC instant of 00:00 on a plain date in a time zone. */
function zonedMidnight(date: string, tz: string): number {
  const utcMidnight = new Date(`${date}T00:00:00Z`).getTime();
  return utcMidnight - offsetMinutes(tz, utcMidnight + 12 * 3600 * 1000) * 60000;
}

/** Position of [from, to] on a 24-hour bar starting at dayStart, in percent (null when outside the day). */
function bar(dayStart: number, from: number, to: number): { left: number; width: number } | null {
  const a = Math.max(from, dayStart);
  const b = Math.min(to, dayStart + DAY_MS);
  if (b <= a) return null;
  return { left: ((a - dayStart) / DAY_MS) * 100, width: ((b - a) / DAY_MS) * 100 };
}

export default async function AttendancePage({ params, searchParams }: PageProps<"/admin/workspace/[id]/attendance">) {
  const staff = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(staff, id);
  if (!ws || !(ws.member || ws.hr)) notFound();
  const supabase = await createClient();
  const tz = await getViewerTimeZone();
  const now = nowMs();
  const today = dayKey(now, tz);
  const min = addDays(today, -62);
  const date = isPlainDate(sp.tanggal) && sp.tanggal >= min && sp.tanggal <= today ? sp.tanggal : today;
  const from = addDays(date, -6);

  const [people, members, leaders] = await Promise.all([getPortalPeople(), getDepartmentMembers(id), getLeaderIds()]);
  const person = (uid: string) => people.find((p) => p.id === uid) ?? null;
  const ids = members.map((m) => m.id);
  const empty = ["00000000-0000-0000-0000-000000000000"];
  const [{ data: days }, { data: week }, { data: segments }] = await Promise.all([
    supabase
      .from("portal_attendance_days")
      .select("id, user_id, status, approval, time_zone, scheduled_start, scheduled_end, first_in, last_out, worked_seconds, late_minutes, early_minutes, review_note")
      .in("user_id", ids.length ? ids : empty)
      .eq("work_date", date),
    supabase
      .from("portal_attendance_days")
      .select("user_id, work_date, status, worked_seconds, late_minutes, approval")
      .in("user_id", ids.length ? ids : empty)
      .gte("work_date", from)
      .lte("work_date", date),
    supabase
      .from("portal_work_segments")
      .select("user_id, started_at, ended_at, last_ping_at")
      .in("user_id", ids.length ? ids : empty)
      .gte("started_at", `${addDays(date, -1)}T00:00:00Z`)
      .lt("started_at", `${addDays(date, 2)}T00:00:00Z`)
      .order("started_at"),
  ]);

  const leaderLabel = (uid: string) => {
    if (uid === ws.department.headId) return "Kepala departemen";
    const fn = ws.department.functions.find((f) => f.managerId === uid);
    return fn ? `Manager ${fn.name}` : null;
  };

  const rows: AttendanceRow[] = members.map((m) => {
    const d = (days ?? []).find((x) => x.user_id === m.id);
    const zone = d?.time_zone ?? "Asia/Jakarta";
    const dayStart = zonedMidnight(date, zone);
    const bars = (segments ?? [])
      .filter((s) => s.user_id === m.id)
      .map((s) => {
        const end = new Date(s.ended_at ?? s.last_ping_at).getTime();
        const b = bar(dayStart, new Date(s.started_at).getTime(), end);
        return b ? { ...b, open: !s.ended_at } : null;
      })
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
    const shift = d?.scheduled_start && d.scheduled_end ? bar(dayStart, new Date(d.scheduled_start).getTime(), new Date(d.scheduled_end).getTime()) : null;
    return {
      userId: m.id,
      role: leaderLabel(m.id),
      attendanceId: d?.id ?? null,
      status: (d?.status as AttendanceStatus | undefined) ?? null,
      approval: (d?.approval as AttendanceApproval | undefined) ?? null,
      scheduled: d?.scheduled_start && d.scheduled_end ? `${formatHM(d.scheduled_start, zone)}-${formatHM(d.scheduled_end, zone)} ${zoneAbbr(zone)}` : null,
      firstIn: d?.first_in ? formatHM(d.first_in, zone) : null,
      lastOut: d?.last_out ? formatHM(d.last_out, zone) : null,
      worked: d?.worked_seconds ?? 0,
      late: d?.late_minutes ?? 0,
      early: d?.early_minutes ?? 0,
      note: d?.review_note ?? null,
      canReview: supervises(staff, { id: m.id, departmentId: id, functionId: m.functionId }, leaders),
      bars,
      shift,
    };
  });

  // Seven-day recap per member.
  const recap = members.map((m) => {
    const list = (week ?? []).filter((x) => x.user_id === m.id);
    return {
      id: m.id,
      present: list.filter((x) => x.status === "present" || x.status === "late" || x.status === "working").length,
      late: list.filter((x) => x.status === "late").length,
      absent: list.filter((x) => x.status === "absent").length,
      leave: list.filter((x) => x.status === "leave").length,
      worked: list.reduce((sum, x) => sum + (x.worked_seconds ?? 0), 0),
      noSession: list.filter((x) => x.status === "no_session").length,
      pending: list.filter((x) => x.approval === "pending" && ["present", "late", "absent", "no_session"].includes(x.status)).length,
    };
  });

  const counts = {
    working: rows.filter((r) => r.status === "working").length,
    present: rows.filter((r) => r.status === "present" || r.status === "late").length,
    missing: rows.filter((r) => r.status === "missing" || r.status === "absent").length,
    leave: rows.filter((r) => r.status === "leave").length,
  };

  return (
    <div className="space-y-5">
      <LiveRefresh tables={["portal_attendance_days"]} filter={`department_id=eq.${id}`} />
      <section className="card-float rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink-900">Absensi</h2>
            <p className="text-sm text-silver-600">{formatWeekdayDMY(`${date}T12:00:00Z`, "UTC")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {date > min && (
              <Link href={`?tanggal=${addDays(date, -1)}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-silver-200 hover:ring-silver-400" aria-label="Hari sebelumnya">
                <IChevronLeft className="h-4 w-4" />
              </Link>
            )}
            <form className="flex items-center gap-2">
              <input type="date" name="tanggal" defaultValue={date} min={min} max={today} className="input w-auto py-1.5 text-sm" />
              <button type="submit" className="rounded-full bg-white px-3 py-2 text-xs font-semibold ring-1 ring-silver-200 hover:ring-silver-400">
                Buka
              </button>
            </form>
            {date < today && (
              <Link href={`?tanggal=${addDays(date, 1)}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-silver-200 hover:ring-silver-400" aria-label="Hari berikutnya">
                <IChevronRight className="h-4 w-4" />
              </Link>
            )}
            {date !== today && (
              <Link href="?" className="rounded-full bg-ink-900 px-3 py-2 text-xs font-semibold text-white">
                Hari ini
              </Link>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Sedang bekerja", value: counts.working, className: "text-emerald-700" },
            { label: "Hadir / terlambat", value: counts.present, className: "text-ink-900" },
            { label: "Belum masuk / absen", value: counts.missing, className: "text-red-600" },
            { label: "Izin / cuti", value: counts.leave, className: "text-sky-700" },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl bg-silver-50 px-4 py-3 ring-1 ring-silver-200">
              <p className={`text-2xl font-bold ${c.className}`}>{c.value}</p>
              <p className="text-xs text-silver-600">{c.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-5">
          {rows.length === 0 ? (
            <EmptyState title="Belum ada anggota">Absensi muncul setelah departemen punya anggota dan jadwal kerja.</EmptyState>
          ) : (
            <AttendanceTable rows={rows} departmentId={id} date={date} canRefresh={ws.runs || ws.hr} />
          )}
        </div>
      </section>

      {members.length > 0 && (
        <section className="card-float rounded-[24px] p-4 sm:p-5">
          <h2 className="font-bold text-ink-900">Rekap 7 hari</h2>
          <p className="text-sm text-silver-600">
            {from.slice(8, 10)}/{from.slice(5, 7)} - {date.slice(8, 10)}/{date.slice(5, 7)}/{date.slice(0, 4)}
          </p>
          <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:-mx-5 sm:px-5" data-lenis-prevent>
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs text-silver-500">
                  <th className="py-2 pr-3 font-semibold">Pegawai</th>
                  <th className="px-2 py-2 font-semibold">Hadir</th>
                  <th className="px-2 py-2 font-semibold">Terlambat</th>
                  <th className="px-2 py-2 font-semibold">Tidak hadir</th>
                  <th className="px-2 py-2 font-semibold">Izin / cuti</th>
                  <th className="px-2 py-2 font-semibold" title="Hari terjadwal tanpa sesi kerja departemen">Sesi tidak dimulai</th>
                  <th className="px-2 py-2 font-semibold">Total kerja</th>
                  <th className="px-2 py-2 font-semibold">Belum disetujui</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-silver-100">
                {recap.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3">
                      <span className="flex items-center gap-2">
                        <Avatar person={person(r.id)} size="xs" />
                        <span className="font-semibold text-ink-900">{person(r.id)?.name ?? "?"}</span>
                      </span>
                    </td>
                    <td className="px-2 py-2.5">{r.present}</td>
                    <td className={`px-2 py-2.5 ${r.late ? "font-semibold text-orange-600" : ""}`}>{r.late}</td>
                    <td className={`px-2 py-2.5 ${r.absent ? "font-semibold text-red-600" : ""}`}>{r.absent}</td>
                    <td className="px-2 py-2.5">{r.leave}</td>
                    <td className={`px-2 py-2.5 ${r.noSession ? "font-semibold text-violet-600" : ""}`}>{r.noSession}</td>
                    <td className="px-2 py-2.5 font-semibold text-ink-900">{durationLabel(r.worked)}</td>
                    <td className="px-2 py-2.5">{r.pending || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
