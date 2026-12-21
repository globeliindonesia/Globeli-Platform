import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel } from "@/components/portal/form-ui";
import { IArrowLeft, IFolder, IRecord } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { formatDuration, type MeetingRole } from "@/lib/portal/meet";
import { displayName, formatDateTime } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";
import { MeetingActions, MembersPanel, ReviewMeetingForm, type MemberRow } from "../detail-parts";
import { GuestLinkPanel, type GuestRow } from "../guest-link";
import { MeetingChat } from "../meeting-chat";
import { MeetingTime, StatusChip } from "../meet-ui";
import { Minutes } from "../minutes";

export const metadata: Metadata = { title: "Rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MeetingPage({ params, searchParams }: PageProps<"/admin/meet/[id]">) {
  const staff = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const [{ data: meeting }, { data: members }, { data: recordings }, { data: access }] = await Promise.all([
    supabase.from("portal_meetings").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("portal_meeting_members")
      .select("user_id, role, rsvp, admission, in_room, first_joined_at, seconds_attended")
      .eq("meeting_id", id),
    supabase.from("portal_meeting_recordings").select("id, status, started_at, duration_seconds").eq("meeting_id", id).order("created_at"),
    staff.isFounder
      ? Promise.resolve({ data: { user_id: staff.id } })
      : supabase.from("portal_meet_storage_access").select("user_id").eq("user_id", staff.id).maybeSingle(),
  ]);
  if (!meeting) notFound();
  const { data: reviewer } = meeting.reviewed_by
    ? await supabase.from("profiles").select("full_name, email").eq("id", meeting.reviewed_by).maybeSingle()
    : { data: null };
  // Only the Executive Lead approves Public Meeting rooms (since 2026-12-19).
  const canReview = staff.isOwner;

  const list = (members ?? []) as MemberRow[];
  const mine = list.find((m) => m.user_id === staff.id) ?? null;
  const myRole = (mine?.role ?? null) as MeetingRole | null;
  const canManage = staff.isOwner || myRole === "host" || myRole === "cohost";
  const canSetRoles = staff.isOwner || myRole === "host";
  const canCancel = staff.isOwner || myRole === "host";
  // Guest link and outside guests: RLS shows them to hosts, co-hosts and the Executive Lead only.
  const [{ data: guestLink }, { data: guestRows }] = canManage
    ? await Promise.all([
        supabase.from("portal_meeting_guest_links").select("token").eq("meeting_id", id).maybeSingle(),
        supabase.from("portal_meeting_guests").select("id, name, email, status, created_at, joined_at").eq("meeting_id", id).order("created_at"),
      ])
    : [{ data: null }, { data: null }];
  const canChat =
    Boolean(mine) &&
    mine!.admission !== "removed" &&
    mine!.admission !== "denied" &&
    (meeting.status === "approved" || meeting.status === "live") &&
    (meeting.chat_enabled || myRole !== "participant");
  const ready = (recordings ?? []).filter((r) => r.status === "ready");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <LiveRefresh tables={["portal_meetings"]} filter={`id=eq.${id}`} />
      <LiveRefresh tables={["portal_meeting_members", "portal_meeting_recordings"]} filter={`meeting_id=eq.${id}`} />
      {canManage && <LiveRefresh tables={["portal_meeting_guests"]} filter={`meeting_id=eq.${id}`} />}
      <Link href="/admin/meet" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Public Meeting
      </Link>

      {sp.diajukan && meeting.status === "pending" && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200">
          Pengajuan terkirim ke Executive Lead. Anda mendapat notifikasi saat disetujui atau ditolak.
        </p>
      )}
      {sp.dibuat && meeting.status === "approved" && (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
          Rapat terjadwal. Undangan sudah dikirim ke peserta.
        </p>
      )}

      <section className="card-float overflow-hidden rounded-[28px]">
        <div className="relative overflow-hidden bg-ink-900 px-6 py-7 text-white sm:px-8">
          <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative">
            <StatusChip status={meeting.status} />
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{meeting.title}</h1>
            <p className="mt-2 text-sm text-white/70">
              <MeetingTime m={meeting} />
            </p>
            {meeting.status === "live" && meeting.started_at && (
              <p className="mt-1 text-xs text-white/60">Dimulai {formatDateTime(meeting.started_at, tz)}</p>
            )}
            {meeting.status === "ended" && meeting.started_at && meeting.ended_at && (
              <p className="mt-1 text-xs text-white/60">
                Berlangsung {formatDuration((new Date(meeting.ended_at).getTime() - new Date(meeting.started_at).getTime()) / 1000)}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-4 p-6 sm:p-8">
          {meeting.status === "pending" && (
            <div className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <p className="text-sm font-semibold text-amber-900">Menunggu persetujuan Executive Lead</p>
              {canReview ? (
                <div className="mt-3">
                  <ReviewMeetingForm id={meeting.id} title={meeting.title} />
                </div>
              ) : (
                <p className="mt-1 text-sm text-amber-800">Undangan dikirim ke peserta setelah disetujui.</p>
              )}
            </div>
          )}
          {(meeting.status === "rejected" || (meeting.review_note && meeting.status !== "pending")) && (
            <p className={`rounded-2xl px-4 py-3 text-sm ring-1 ${meeting.status === "rejected" ? "bg-red-50 text-red-800 ring-red-200" : "bg-silver-50 text-ink-800 ring-silver-200"}`}>
              {meeting.status === "rejected" ? "Ditolak" : "Disetujui"}
              {reviewer ? ` oleh ${displayName(reviewer)}` : ""}
              {meeting.review_note ? `: “${meeting.review_note}”` : "."}
            </p>
          )}
          <MeetingActions meeting={meeting} myRole={myRole} myRsvp={mine?.rsvp ?? null} canManage={canManage} canCancel={canCancel} />
          {meeting.agenda && (
            <div>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Agenda</h2>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-800">{meeting.agenda}</p>
            </div>
          )}
          <p className="text-xs text-silver-500">
            Ruang tunggu {meeting.waiting_room ? "aktif" : "mati"} · Mikrofon {meeting.mute_on_join ? "mati" : "bebas"} saat masuk · Berbagi layar{" "}
            {meeting.screen_share === "hosts" ? "hanya host & co-host" : "semua peserta"} · Chat {meeting.chat_enabled ? "terbuka" : "hanya host"}
            {meeting.locked ? " · Terkunci" : ""}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Panel title="Notulen" description="Ringkasan, keputusan, tindak lanjut dan catatan rapat.">
            <Minutes
              meetingId={meeting.id}
              summary={meeting.summary}
              summaryUpdatedAt={meeting.summary_updated_at}
              summaryBy={meeting.summary_updated_by}
              members={list.map((m) => m.user_id)}
              canManage={canManage}
            />
          </Panel>
          <Panel title="Chat & file rapat" description="Pesan dan file yang dibagikan selama rapat tersimpan di sini.">
            <div className="-mx-5 -mb-5 sm:-mx-6 sm:-mb-6">
              <MeetingChat meetingId={meeting.id} canWrite={canChat} className="h-[460px]" />
            </div>
          </Panel>
        </div>
        <div className="space-y-6 lg:col-span-2">
          {canManage && (
            <Panel title="Link tamu (orang luar)" description="Untuk interview kandidat atau rapat dengan pihak luar.">
              <GuestLinkPanel meetingId={meeting.id} token={guestLink?.token ?? null} status={meeting.status} guests={(guestRows ?? []) as GuestRow[]} />
            </Panel>
          )}
          <Panel title={`Peserta (${list.length})`}>
            <MembersPanel meetingId={meeting.id} members={list} canManage={canManage} canSetRoles={canSetRoles} status={meeting.status} />
          </Panel>
          {(recordings ?? []).length > 0 && (
            <Panel title="Rekaman">
              {access ? (
                <ul className="space-y-2">
                  {ready.map((r, i) => (
                    <li key={r.id}>
                      <Link href={`/admin/meet/storage/${r.id}`} className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-silver-200 transition hover:bg-silver-50">
                        <IRecord className="h-5 w-5 text-red-500" />
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block font-semibold text-ink-900">Rekaman {i + 1}</span>
                          <span className="text-xs text-silver-500">
                            {r.started_at ? formatDateTime(r.started_at, tz) : "-"} · {formatDuration(r.duration_seconds)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                  {ready.length === 0 && <p className="text-sm text-silver-600">Rekaman sedang diproses.</p>}
                </ul>
              ) : (
                <p className="flex items-start gap-2 text-sm text-silver-600">
                  <IFolder className="mt-0.5 h-4 w-4 shrink-0" />
                  {ready.length} rekaman tersimpan di Meeting Storage. Hanya Executive Lead dan akun yang diberi akses oleh Executive Lead yang bisa membukanya.
                </p>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
