import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IChevronLeft, IChevronRight } from "@/components/portal/icons";
import { AttachmentGallery, parseAttachments } from "@/components/portal/media";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { formatDMY } from "@/lib/date-format";
import { getPortalPeople } from "@/lib/portal/people";
import { dayKey } from "@/lib/portal/shared";
import { zoneAbbr } from "@/lib/portal/time";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { LEAVE_KIND, LEAVE_STATUS, WEEKDAYS, addDays, dateRange, daysInclusive, hhmm, isPlainDate, weekStart, type LeaveKind, type LeaveStatus } from "@/lib/portal/work";
import { getDepartmentMembers, getLeaderIds, getWorkspace, supervises } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { LeaveReviewCard } from "../../leave-review";
import { Chip, EmptyState } from "../../workspace-ui";
import { CancelLeaveButton, DayChangeButton, DeleteDayChange, LeaveRequestButton, ScheduleEditor } from "./schedule-forms";

export const metadata: Metadata = { title: "Jadwal & izin" };

function nowMs(): number {
  return Date.now();
}

export default async function SchedulePage({ params, searchParams }: PageProps<"/admin/workspace/[id]/schedule">) {
  const staff = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const ws = await getWorkspace(staff, id);
  if (!ws || !(ws.member || ws.hr)) notFound();
  const supabase = await createClient();
  const tz = await getViewerTimeZone();
  const today = dayKey(nowMs(), tz);
  const week = weekStart(isPlainDate(sp.minggu) ? sp.minggu : today);
  const days = WEEKDAYS.map((w, i) => ({ ...w, date: addDays(week, i) }));
  const weekEnd = days[6].date;

  const [people, members, leaders] = await Promise.all([getPortalPeople(), getDepartmentMembers(id), getLeaderIds()]);
  const person = (uid: string) => people.find((p) => p.id === uid) ?? null;
  const ids = members.map((m) => m.id);
  const empty = ["00000000-0000-0000-0000-000000000000"];
  const [{ data: schedules }, { data: changes }, { data: leave }, { data: mine }] = await Promise.all([
    supabase.from("portal_work_schedules").select("user_id, weekday, start_time, end_time, time_zone").in("user_id", ids.length ? ids : empty),
    supabase
      .from("portal_schedule_exceptions")
      .select("id, user_id, work_date, kind, start_time, end_time, note")
      .in("user_id", ids.length ? ids : empty)
      .gte("work_date", week < today ? week : today)
      .lte("work_date", addDays(today, 120))
      .order("work_date"),
    supabase
      .from("portal_leave_requests")
      .select("id, user_id, kind, start_date, end_date, reason, attachments, status, created_at, review_note")
      .in("user_id", ids.length ? ids : empty)
      .in("status", ["pending", "approved"])
      .gte("end_date", week < today ? week : today)
      .order("start_date"),
    ws.member && !staff.isFounder && staff.department_id === id
      ? supabase
          .from("portal_leave_requests")
          .select("id, kind, start_date, end_date, reason, attachments, status, created_at, review_note")
          .eq("user_id", staff.id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
  ]);

  const leaderLabel = (uid: string) => {
    if (uid === ws.department.headId) return "Kepala departemen";
    const fn = ws.department.functions.find((f) => f.managerId === uid);
    return fn ? `Manager ${fn.name}` : null;
  };
  const rows = members.map((m) => {
    const own = (schedules ?? []).filter((s) => s.user_id === m.id);
    const zone = own[0]?.time_zone ?? "Asia/Jakarta";
    return {
      ...m,
      zone,
      weekly: own.map((s) => ({ weekday: s.weekday, start: hhmm(s.start_time), end: hhmm(s.end_time) })),
      canEdit: supervises(staff, { id: m.id, departmentId: id, functionId: m.functionId }, leaders),
      leader: leaderLabel(m.id),
    };
  });
  const pending = (leave ?? []).filter((l) => {
    if (l.status !== "pending") return false;
    const m = members.find((x) => x.id === l.user_id);
    return Boolean(m && supervises(staff, { id: m.id, departmentId: id, functionId: m.functionId }, leaders));
  });
  const upcomingLeave = (leave ?? []).filter((l) => l.status === "approved" && l.end_date >= today);
  const upcomingChanges = (changes ?? []).filter((c) => c.work_date >= today);
  const canRequest = ws.member && !staff.isFounder && staff.department_id === id;
  const isLeaderViewer = !staff.isOwner && ws.runs;

  return (
    <div className="space-y-5">
      <LiveRefresh tables={["portal_work_schedules", "portal_schedule_exceptions", "portal_leave_requests"]} />

      {pending.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            Izin menunggu persetujuan Anda
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-700">{pending.length}</span>
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {pending.map((l) => (
              <LeaveReviewCard key={l.id} leave={l} />
            ))}
          </div>
        </section>
      )}

      {/* Weekly schedule */}
      <section className="card-float rounded-[24px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink-900">Jadwal kerja</h2>
            <p className="text-sm text-silver-600">
              {formatDMY(week)} - {formatDMY(weekEnd)} · jam ditulis dalam zona waktu masing-masing pegawai
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`?minggu=${addDays(week, -7)}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-silver-200 hover:ring-silver-400" aria-label="Minggu sebelumnya">
              <IChevronLeft className="h-4 w-4" />
            </Link>
            <Link href="?" className="rounded-full bg-white px-3 py-2 text-xs font-semibold ring-1 ring-silver-200 hover:ring-silver-400">
              Minggu ini
            </Link>
            <Link href={`?minggu=${addDays(week, 7)}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-silver-200 hover:ring-silver-400" aria-label="Minggu berikutnya">
              <IChevronRight className="h-4 w-4" />
            </Link>
            {canRequest && <LeaveRequestButton departmentId={id} today={today} />}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="Belum ada anggota">Tambahkan pegawai ke departemen ini lewat Struktur organisasi.</EmptyState>
          </div>
        ) : (
          <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" data-lenis-prevent>
            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left text-xs text-silver-500">
                  <th className="sticky left-0 z-[1] bg-white py-2 pr-3 font-semibold">Pegawai</th>
                  {days.map((d) => (
                    <th key={d.date} className={`px-1.5 py-2 text-center font-semibold ${d.date === today ? "text-brand-700" : ""}`}>
                      {d.short}
                      <span className="block font-normal">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
                    </th>
                  ))}
                  <th className="py-2 pl-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const p = person(r.id);
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="sticky left-0 z-[1] border-t border-silver-100 bg-white py-3 pr-3">
                        <span className="flex items-center gap-2.5">
                          <Avatar person={p} size="sm" />
                          <span className="min-w-0 leading-tight">
                            <span className="block truncate font-semibold text-ink-900">{p?.name ?? "?"}</span>
                            <span className="block truncate text-[11px] text-silver-500">
                              {r.leader ? <span className="font-semibold text-brand-700">{r.leader}</span> : (p?.position ?? "Anggota")} · {zoneAbbr(r.zone)}
                            </span>
                          </span>
                        </span>
                      </td>
                      {days.map((d) => {
                        const change = (changes ?? []).find((c) => c.user_id === r.id && c.work_date === d.date);
                        const onLeave = (leave ?? []).find((l) => l.user_id === r.id && d.date >= l.start_date && d.date <= l.end_date);
                        const base = r.weekly.find((w) => w.weekday === d.day);
                        let cell: ReactNode;
                        if (onLeave?.status === "approved") {
                          cell = <span className="block rounded-xl bg-sky-50 px-2 py-1.5 text-center text-xs font-semibold text-sky-700">{LEAVE_KIND[onLeave.kind as LeaveKind]}</span>;
                        } else if (change?.kind === "off") {
                          cell = (
                            <span className="block rounded-xl bg-silver-100 px-2 py-1.5 text-center text-xs font-semibold text-silver-600" title={change.note || undefined}>
                              Libur*
                            </span>
                          );
                        } else if (change?.kind === "shift") {
                          cell = (
                            <span className="block rounded-xl bg-brand-50 px-2 py-1.5 text-center text-xs font-semibold text-brand-700 ring-1 ring-brand-200" title={change.note || "Jam diubah untuk hari ini"}>
                              {hhmm(change.start_time)}-{hhmm(change.end_time)}*
                            </span>
                          );
                        } else if (base) {
                          cell = (
                            <span className="block rounded-xl bg-emerald-50 px-2 py-1.5 text-center text-xs font-semibold text-emerald-800">
                              {base.start}-{base.end}
                            </span>
                          );
                        } else {
                          cell = <span className="block py-1.5 text-center text-xs text-silver-400">-</span>;
                        }
                        return (
                          <td key={d.date} className={`border-t border-silver-100 px-1 py-3 ${d.date === today ? "bg-brand-50/40" : ""}`}>
                            {cell}
                            {onLeave?.status === "pending" && <span className="mt-1 block text-center text-[10px] font-semibold text-amber-600">izin diajukan</span>}
                          </td>
                        );
                      })}
                      <td className="border-t border-silver-100 py-3 pl-2">
                        {r.canEdit ? (
                          <span className="flex flex-col items-end gap-1.5">
                            <ScheduleEditor
                              userId={r.id}
                              name={p?.name ?? "Pegawai"}
                              zone={r.zone}
                              days={r.weekly}
                              others={rows.filter((x) => x.canEdit && x.id !== r.id).map((x) => ({ id: x.id, name: person(x.id)?.name ?? "Pegawai" }))}
                            />
                            <DayChangeButton userId={r.id} name={p?.name ?? "Pegawai"} defaultDate={today} />
                          </span>
                        ) : r.leader && isLeaderViewer ? (
                          <span className="block text-right text-[11px] text-silver-500">Diatur Executive Lead</span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-silver-500">
              * diubah untuk hari itu saja. Jadwal pimpinan diatur Executive Lead; jadwal anggota diatur pimpinannya (atau Executive Lead).
            </p>
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card-float rounded-[24px] p-4 sm:p-5">
          <h2 className="font-bold text-ink-900">Perubahan jadwal mendatang</h2>
          {upcomingChanges.length === 0 ? (
            <p className="mt-2 text-sm text-silver-600">Tidak ada perubahan satu hari.</p>
          ) : (
            <ul className="mt-3 divide-y divide-silver-100">
              {upcomingChanges.slice(0, 30).map((c) => {
                const m = members.find((x) => x.id === c.user_id);
                const editable = Boolean(m && supervises(staff, { id: m.id, departmentId: id, functionId: m.functionId }, leaders));
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <Avatar person={person(c.user_id)} size="xs" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold text-ink-900">{person(c.user_id)?.name ?? "?"}</span>
                      <span className="text-silver-600">
                        {" "}
                        · {formatDMY(c.work_date)} · {c.kind === "off" ? "Libur" : `${hhmm(c.start_time)}-${hhmm(c.end_time)}`}
                      </span>
                      {c.note && <span className="block truncate text-xs text-silver-500">{c.note}</span>}
                    </span>
                    {editable && <DeleteDayChange id={c.id} />}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card-float rounded-[24px] p-4 sm:p-5">
          <h2 className="font-bold text-ink-900">Izin & cuti disetujui</h2>
          {upcomingLeave.length === 0 ? (
            <p className="mt-2 text-sm text-silver-600">Belum ada izin atau cuti mendatang.</p>
          ) : (
            <ul className="mt-3 divide-y divide-silver-100">
              {upcomingLeave.slice(0, 30).map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5">
                  <Avatar person={person(l.user_id)} size="xs" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold text-ink-900">{person(l.user_id)?.name ?? "?"}</span>
                    <span className="text-silver-600">
                      {" "}
                      · {LEAVE_KIND[l.kind as LeaveKind]} · {dateRange(l.start_date, l.end_date)} ({daysInclusive(l.start_date, l.end_date)} hari)
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {canRequest && (
        <section className="card-float rounded-[24px] p-4 sm:p-5">
          <h2 className="font-bold text-ink-900">Pengajuan izin saya</h2>
          {(mine ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-silver-600">Belum pernah mengajukan izin.</p>
          ) : (
            <ul className="mt-3 divide-y divide-silver-100">
              {(mine ?? []).map((l) => {
                const files = parseAttachments(l.attachments);
                const status = LEAVE_STATUS[l.status as LeaveStatus];
                return (
                  <li key={l.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-ink-900">{LEAVE_KIND[l.kind as LeaveKind]}</span>
                      <span className="text-silver-600">
                        {dateRange(l.start_date, l.end_date)} · {daysInclusive(l.start_date, l.end_date)} hari
                      </span>
                      <Chip className={status.className}>{status.label}</Chip>
                      {l.status === "pending" && (
                        <span className="ml-auto">
                          <CancelLeaveButton id={l.id} />
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-silver-700">{l.reason}</p>
                    {l.review_note && <p className="mt-1 text-xs text-silver-600">Catatan pimpinan: {l.review_note}</p>}
                    {files.length > 0 && (
                      <div className="mt-2">
                        <AttachmentGallery items={files} compact />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
