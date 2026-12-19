/* eslint-disable @next/next/no-img-element -- profile photos from Supabase Storage */
import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { Avatar } from "@/components/portal/avatar";
import { IArrowLeft, ICheck } from "@/components/portal/icons";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { ReviewMeetingForm } from "../meet/detail-parts";
import { AvatarStack, MeetingTime } from "../meet/meet-ui";
import { ReviewAccountForm } from "../departments/forms";
import { getLeaderIds, supervises } from "@/lib/portal/work-server";
import { LeaveReviewCard } from "../workspace/leave-review";
import { avatarUrl, displayName, formatDate, GENDER_LABELS, PROFILE_FIELD_LABELS, profileFieldValue, timeAgo } from "@/lib/portal/shared";

export const metadata: Metadata = { title: "Persetujuan" };

const STATUS = {
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700" },
  cancelled: { label: "Dibatalkan", className: "bg-silver-100 text-silver-600" },
} as const;

const PROFILE_SELECT =
  "id, full_name, email, avatar_path, rank, gender, birth_place, birth_date, phone, bio, last_seen_at, position:positions(name)";

export default async function ApprovalsPage() {
  const me = await requireLeader();
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const [{ data: pending }, { data: history }, { data: allMeetings }, { data: accountRequests }, { data: allLeave }, leaders] = await Promise.all([
    supabase
      .from("profile_change_requests")
      .select(`id, changes, note, created_at, profile:profiles!profile_change_requests_profile_id_fkey(${PROFILE_SELECT})`)
      .eq("status", "pending")
      .neq("profile_id", me.id)
      .order("created_at"),
    supabase
      .from("profile_change_requests")
      .select(
        "id, changes, status, review_note, reviewed_at, created_at, profile:profiles!profile_change_requests_profile_id_fkey(id, full_name, email), reviewer:profiles!profile_change_requests_reviewed_by_fkey(full_name)",
      )
      .neq("status", "pending")
      .neq("profile_id", me.id)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase
      .from("portal_meetings")
      .select("id, title, agenda, starts_at, ends_at, created_at, host:profiles!portal_meetings_host_id_fkey(id, full_name, email, avatar_path, last_seen_at, department_id, function_id), members:portal_meeting_members(user_id)")
      .eq("status", "pending")
      .order("starts_at"),
    me.isOwner
      ? supabase
          .from("portal_account_requests")
          .select(
            "id, full_name, email, gender, position_name, join_date, birth_place, birth_date, phone, note, created_at, department:portal_departments(name), function:portal_department_functions(name), requester:profiles!portal_account_requests_requested_by_fkey(id, full_name, email, avatar_path, last_seen_at)",
          )
          .eq("status", "pending")
          .order("created_at")
      : Promise.resolve({ data: null }),
    supabase
      .from("portal_leave_requests")
      .select("id, user_id, kind, start_date, end_date, reason, attachments, created_at, profile:profiles!portal_leave_requests_user_id_fkey(department_id, function_id, department:portal_departments!profiles_department_id_fkey(name))")
      .eq("status", "pending")
      .order("start_date"),
    getLeaderIds(),
  ]);
  // Leave: members by their head / function manager, leaders (and members without one) by the Executive Lead.
  const leave = (allLeave ?? []).filter(
    (l) => l.profile && supervises(me, { id: l.user_id, departmentId: l.profile.department_id, functionId: l.profile.function_id }, leaders),
  );
  // Public Meeting rooms are approved by the Executive Lead only (since 2026-12-19).
  const meetings = me.isOwner ? (allMeetings ?? []) : [];
  const team = me.headOf ? me.headOf.name : me.manages ? `${me.manages.name} (${me.manages.departmentName})` : "";
  const accounts = accountRequests ?? [];
  const now = new Date().getTime(); // server component: rendered once per request

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <LiveRefresh tables={["profile_change_requests", "portal_meetings", "portal_account_requests", "portal_leave_requests"]} />
      <AdminHeading
        eyebrow={me.isOwner ? "Executive Lead" : me.headOf ? `Kepala departemen ${me.headOf.name}` : `Manager ${team}`}
        title="Persetujuan"
        description={
          me.isOwner
            ? "Izin, sakit & cuti, perubahan data profil, ruang Public Meeting dan pegawai baru. Pimpinan departemen ikut menyetujui izin dan perubahan profil anggotanya; izin pimpinan, Public Meeting dan pegawai baru hanya oleh Anda."
            : `Izin, sakit & cuti serta perubahan profil dari anggota ${team || "tim Anda"}. Executive Lead juga bisa memprosesnya.`
        }
      />

      {leave.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Izin, sakit & cuti ({leave.length})</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {leave.map((l) => (
              <LeaveReviewCard key={l.id} leave={l} department={l.profile?.department?.name ?? null} />
            ))}
          </div>
        </section>
      )}

      {accounts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Pegawai baru ({accounts.length})</h2>
          <ul className="space-y-4">
            {accounts.map((r) => {
              const req = r.requester;
              const reqName = req ? displayName(req) : "Akun dihapus";
              const rows: [string, string | null][] = [
                ["Departemen", r.department?.name ?? "-"],
                ["Fungsi", r.function?.name ?? null],
                ["Jabatan", r.position_name],
                ["Email", r.email],
                ["Jenis kelamin", r.gender ? GENDER_LABELS[r.gender as keyof typeof GENDER_LABELS] ?? r.gender : null],
                ["Tanggal masuk", r.join_date ? formatDate(r.join_date) : null],
                ["Tempat, tanggal lahir", [r.birth_place, r.birth_date ? formatDate(r.birth_date) : null].filter(Boolean).join(", ") || null],
                ["Nomor HP", r.phone],
              ];
              return (
                <li key={r.id} className="card-float overflow-hidden rounded-[24px]">
                  <div className="flex flex-wrap items-center gap-3 border-b border-silver-100 px-5 py-4">
                    {req && <Avatar person={{ id: req.id, name: reqName, avatar: avatarUrl(req.avatar_path), lastSeen: req.last_seen_at }} showOnline />}
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-semibold text-ink-900">{r.full_name}</span>
                      <span className="block truncate text-xs text-silver-500">
                        Diajukan {reqName} · {timeAgo(r.created_at, now, tz)} lalu
                      </span>
                    </span>
                  </div>
                  <div className="space-y-4 p-5">
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {rows
                        .filter(([, v]) => v)
                        .map(([k, v]) => (
                          <div key={k} className="flex gap-2">
                            <dt className="w-40 shrink-0 text-silver-500">{k}</dt>
                            <dd className="min-w-0 break-words font-medium text-ink-900">{v}</dd>
                          </div>
                        ))}
                    </dl>
                    {r.note && (
                      <p className="rounded-2xl bg-silver-50 px-4 py-3 text-sm text-ink-800">
                        <span className="font-semibold">Catatan:</span> {r.note}
                      </p>
                    )}
                    <ReviewAccountForm id={r.id} name={r.full_name} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {meetings.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Pengajuan rapat ({meetings.length})</h2>
          <ul className="space-y-4">
            {meetings.map((m) => {
              const host = m.host;
              const hostName = host ? displayName(host) : "Akun dihapus";
              return (
                <li key={m.id} className="card-float overflow-hidden rounded-[24px]">
                  <div className="flex flex-wrap items-center gap-3 border-b border-silver-100 px-5 py-4">
                    {host && <Avatar person={{ id: host.id, name: hostName, avatar: avatarUrl(host.avatar_path), lastSeen: host.last_seen_at }} showOnline />}
                    <span className="min-w-0 flex-1 leading-tight">
                      <Link href={`/admin/meet/${m.id}`} className="block truncate font-semibold text-ink-900 hover:underline">
                        {m.title}
                      </Link>
                      <span className="block truncate text-xs text-silver-500">
                        Diajukan {hostName} · {timeAgo(m.created_at, now, tz)} lalu
                      </span>
                    </span>
                    <AvatarStack ids={(m.members ?? []).map((x) => x.user_id)} max={5} />
                  </div>
                  <div className="space-y-3 p-5">
                    <p className="text-sm font-semibold text-ink-900">
                      <MeetingTime m={m} />
                      <span className="font-normal text-silver-600"> · {(m.members ?? []).length} orang</span>
                    </p>
                    {m.agenda && <p className="line-clamp-3 whitespace-pre-line text-sm text-silver-700">{m.agenda}</p>}
                    <ReviewMeetingForm id={m.id} title={m.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {(pending ?? []).length === 0 && (meetings.length > 0 || accounts.length > 0 || leave.length > 0) ? null : (pending ?? []).length === 0 ? (
        <div className="card-float flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <ICheck className="h-7 w-7" />
          </span>
          <p className="mt-4 font-semibold text-ink-900">Tidak ada pengajuan yang menunggu</p>
          <p className="mt-1 text-sm text-silver-600">Pengajuan baru juga muncul di Notifikasi.</p>
        </div>
      ) : (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Perubahan profil ({pending!.length})</h2>
        <ul className="space-y-4">
          {pending!.map((r) => {
            const p = r.profile;
            if (!p) return null;
            const name = displayName(p);
            const changes = (r.changes ?? {}) as Record<string, string | null>;
            const current = p as unknown as Record<string, string | null>;
            return (
              <li key={r.id} className="card-float overflow-hidden rounded-[24px]">
                <div className="flex flex-wrap items-center gap-3 border-b border-silver-100 px-5 py-4">
                  <Link href={`/admin/people/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar person={{ id: p.id, name, avatar: avatarUrl(p.avatar_path), lastSeen: p.last_seen_at }} showOnline />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate font-semibold text-ink-900">{name}</span>
                      <span className="block truncate text-xs text-silver-500">{p.position?.name ?? "Pegawai"}</span>
                    </span>
                  </Link>
                  <span className="text-xs text-silver-500">Diajukan {timeAgo(r.created_at, now, tz)} lalu</span>
                </div>
                <div className="space-y-4 p-5">
                  {r.note && (
                    <p className="rounded-2xl bg-silver-50 px-4 py-3 text-sm text-ink-800">
                      <span className="font-semibold">Catatan:</span> {r.note}
                    </p>
                  )}
                  <div className="overflow-hidden rounded-2xl ring-1 ring-silver-200">
                    <table className="w-full text-sm">
                      <thead className="bg-silver-50 text-left text-[11px] uppercase tracking-[0.16em] text-silver-500">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Data</th>
                          <th className="px-4 py-2.5 font-semibold">Sekarang</th>
                          <th className="px-4 py-2.5 font-semibold">Diajukan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-silver-100">
                        {Object.entries(changes).map(([k, v]) => (
                          <tr key={k} className="align-top">
                            <td className="px-4 py-3 font-medium text-ink-900">{PROFILE_FIELD_LABELS[k] ?? k}</td>
                            {k === "avatar_path" ? (
                              <>
                                <td className="px-4 py-3">
                                  <Avatar person={{ id: p.id, name, avatar: avatarUrl(p.avatar_path) }} size="lg" />
                                </td>
                                <td className="px-4 py-3">
                                  {v ? (
                                    <img src={avatarUrl(v) ?? ""} alt="Foto baru" className="h-12 w-12 rounded-full object-cover ring-2 ring-brand-300" />
                                  ) : (
                                    <span className="text-red-600">Hapus foto</span>
                                  )}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-4 py-3 break-words text-silver-600 line-through decoration-silver-300">
                                  {profileFieldValue(k, current[k])}
                                </td>
                                <td className="px-4 py-3 font-semibold break-words text-ink-900">{profileFieldValue(k, v)}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ReviewForm id={r.id} name={name} />
                </div>
              </li>
            );
          })}
        </ul>
        </section>
      )}

      {(history ?? []).length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Riwayat</h2>
          <ul className="card-float divide-y divide-silver-100 overflow-hidden rounded-[24px]">
            {history!.map((r) => {
              const s = STATUS[r.status as keyof typeof STATUS] ?? STATUS.cancelled;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-ink-900">{r.profile ? displayName(r.profile) : "Akun dihapus"}</span>
                    <span className="text-silver-600">
                      {" "}
                      ·{" "}
                      {Object.keys((r.changes ?? {}) as object)
                        .map((k) => PROFILE_FIELD_LABELS[k] ?? k)
                        .join(", ")}
                    </span>
                    {r.review_note && <span className="block text-xs text-silver-500">“{r.review_note}”</span>}
                  </span>
                  <span className="text-xs text-silver-500">
                    {r.reviewer?.full_name ? `${r.reviewer.full_name} · ` : ""}
                    {timeAgo(r.reviewed_at ?? r.created_at, now, tz)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Link
        href={me.isOwner ? "/admin/users" : "/admin/departments"}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900"
      >
        <IArrowLeft className="h-4 w-4" />
        {me.isOwner ? "Akun & akses" : "Departemen"}
      </Link>
    </div>
  );
}
