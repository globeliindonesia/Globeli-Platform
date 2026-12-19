import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IRecord } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { formatHM, formatWeekdayDMY } from "@/lib/date-format";
import { getPortalPeople } from "@/lib/portal/people";
import { dayKey, formatBytes } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { WORK_RECORDING_DAYS, durationLabel } from "@/lib/portal/work";
import { getWorkspace } from "@/lib/portal/work-server";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "../../workspace-ui";
import { PersonRecordings, PurgeExpired, RecordingAccess, type RecordingFile } from "./recordings-ui";

export const metadata: Metadata = { title: "Rekaman kerja" };

export default async function RecordingsPage({ params }: PageProps<"/admin/workspace/[id]/recordings">) {
  const staff = await requireStaff();
  const { id } = await params;
  const ws = await getWorkspace(staff, id);
  if (!ws || !ws.recordings) notFound();
  const supabase = await createClient();
  const tz = await getViewerTimeZone();

  const { data: files } = await supabase
    .from("portal_work_recordings")
    .select("id, session_id, user_id, path, started_at, seconds, size_bytes, mime, expires_at")
    .eq("department_id", id)
    .order("started_at", { ascending: false })
    .limit(3000);
  const sessionIds = [...new Set((files ?? []).map((f) => f.session_id))];
  const [{ data: sessions }, { data: access }, people] = await Promise.all([
    sessionIds.length
      ? supabase.from("portal_work_sessions").select("id, title, started_at, ended_at").in("id", sessionIds)
      : Promise.resolve({ data: [] as { id: string; title: string; started_at: string; ended_at: string | null }[] }),
    staff.isFounder ? supabase.from("portal_work_recording_access").select("user_id") : Promise.resolve({ data: [] as { user_id: string }[] }),
    getPortalPeople(),
  ]);

  // Session → person → files (oldest first for playback).
  const groups = sessionIds
    .map((sid) => {
      const own = (files ?? []).filter((f) => f.session_id === sid);
      const session = (sessions ?? []).find((s) => s.id === sid);
      const started = session?.started_at ?? own[own.length - 1].started_at;
      const users = [...new Set(own.map((f) => f.user_id))].map((uid) => ({
        userId: uid,
        files: own
          .filter((f) => f.user_id === uid)
          .sort((a, b) => a.started_at.localeCompare(b.started_at)) as RecordingFile[],
      }));
      return {
        id: sid,
        title: session?.title || "Sesi kerja",
        started,
        ended: session?.ended_at ?? null,
        day: dayKey(started, tz),
        users,
        size: own.reduce((s, f) => s + f.size_bytes, 0),
        seconds: own.reduce((s, f) => s + f.seconds, 0),
        expires: own.reduce((min, f) => (f.expires_at < min ? f.expires_at : min), own[0].expires_at),
      };
    })
    .sort((a, b) => b.started.localeCompare(a.started));
  const days = [...new Set(groups.map((g) => g.day))];
  const totalSize = (files ?? []).reduce((s, f) => s + f.size_bytes, 0);
  const candidates = people.filter((p) => p.rank !== "founder").map((p) => p.id);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <LiveRefresh tables={["portal_work_sessions"]} filter={`department_id=eq.${id}`} />
      {staff.isFounder && <PurgeExpired />}
      <div className="min-w-0 space-y-5">
        <section className="card-float rounded-[24px] p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink-900">Rekaman kerja</h2>
              <p className="text-sm text-silver-600">
                Kamera dan suara setiap pegawai direkam otomatis selama bekerja di sesi departemen. Disimpan {WORK_RECORDING_DAYS} hari, lalu terhapus otomatis.
              </p>
            </div>
            <span className="rounded-full bg-silver-100 px-3 py-1 text-xs font-semibold text-silver-700">Tersimpan {formatBytes(totalSize)}</span>
          </div>
        </section>

        {groups.length === 0 ? (
          <EmptyState icon={<IRecord className="h-6 w-6" />} title="Belum ada rekaman">
            Rekaman muncul setelah sesi kerja dimulai dan anggota menyalakan kamera.
          </EmptyState>
        ) : (
          days.map((day) => (
            <section key={day} className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">{formatWeekdayDMY(`${day}T12:00:00Z`, "UTC")}</h3>
              {groups
                .filter((g) => g.day === day)
                .map((g) => {
                  const label = `${g.title} · ${formatHM(g.started, tz)}`;
                  return (
                    <article key={g.id} className="card-float rounded-[24px] p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-ink-900">
                          {g.title}
                          <span className="ml-2 text-sm font-normal text-silver-500">
                            {formatHM(g.started, tz)}
                            {g.ended ? `-${formatHM(g.ended, tz)}` : " · berlangsung"}
                          </span>
                        </p>
                        <span className="text-xs text-silver-500">
                          {durationLabel(g.seconds)} rekaman · {formatBytes(g.size)} · terhapus {formatWeekdayDMY(g.expires, tz, "short")}
                        </span>
                      </div>
                      <ul className="mt-2 divide-y divide-silver-100">
                        {g.users.map((u) => (
                          <PersonRecordings key={u.userId} userId={u.userId} files={u.files} canDelete={staff.isFounder} sessionLabel={label} />
                        ))}
                      </ul>
                    </article>
                  );
                })}
            </section>
          ))
        )}
      </div>
      <aside className="space-y-5">
        {staff.isFounder ? (
          <RecordingAccess granted={(access ?? []).map((a) => a.user_id)} candidates={candidates} />
        ) : (
          <section className="card-float rounded-[24px] p-4 text-sm text-silver-600 sm:p-5">Anda diizinkan Executive Lead untuk melihat rekaman. Rekaman hanya bisa dihapus oleh Executive Lead.</section>
        )}
        <section className="card-float rounded-[24px] p-4 text-sm text-silver-600 sm:p-5">
          <p className="font-semibold text-ink-900">Kapan merekam?</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Hanya saat sesi kerja departemen berlangsung dan kamera pegawai menyala.</li>
            <li>Kamera mati atau keluar ruangan = berhenti bekerja dan berhenti merekam.</li>
            <li>Executive Lead tidak pernah direkam.</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
