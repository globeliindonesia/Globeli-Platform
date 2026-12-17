"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/portal/avatar";
import { Feedback, useFormAction } from "@/components/portal/form-ui";
import { ICalendar, ICheck, ICopy, ICrown, IPen, IUserPlus, IVideo, IX } from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { PeoplePicker } from "@/components/portal/people-picker";
import { usePortal } from "@/components/portal/portal-context";
import { useTimeZone } from "@/components/portal/time";
import { MEET_MAX_PEOPLE, MEETING_ROLE_LABELS, RSVP_LABELS, formatDuration, googleCalendarUrl, meetingIcs, type MeetingRole, type MeetingStatus } from "@/lib/portal/meet";
import { formatTime } from "@/lib/portal/shared";
import { cancelMeeting, reviewMeeting, rsvp, setMembers, setRole } from "./actions";
import { MeetingForm } from "./meeting-form";

type Meeting = {
  id: string;
  title: string;
  agenda: string;
  status: MeetingStatus;
  starts_at: string;
  ends_at: string;
  waiting_room: boolean;
  mute_on_join: boolean;
  screen_share: string;
  chat_enabled: boolean;
  locked: boolean;
};

export type MemberRow = {
  user_id: string;
  role: MeetingRole;
  rsvp: "pending" | "accepted" | "declined";
  admission: string;
  in_room: boolean;
  first_joined_at: string | null;
  seconds_attended: number;
};

export function ReviewMeetingForm({ id, title }: { id: string; title: string }) {
  const { state, pending, run } = useFormAction(reviewMeeting);
  const [note, setNote] = useState("");
  const submit = (decision: "approve" | "reject") => {
    if (decision === "reject" && !note.trim() && !confirm(`Tolak pengajuan “${title}” tanpa catatan?`)) return;
    const fd = new FormData();
    fd.set("id", id);
    fd.set("decision", decision);
    fd.set("note", note);
    run(fd);
  };
  if (state.ok) return <Feedback state={state} />;
  return (
    <div className="space-y-3">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="input" placeholder="Catatan untuk pengaju (opsional)" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => submit("approve")} className="btn-primary">
          <ICheck className="h-4 w-4" />
          Setujui
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => submit("reject")}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
        >
          <IX className="h-4 w-4" />
          Tolak
        </button>
        <Feedback state={state} />
      </div>
    </div>
  );
}

/** Join, RSVP, calendar, share, edit and cancel buttons of a meeting. */
export function MeetingActions({
  meeting,
  myRole,
  myRsvp,
  canManage,
  canCancel,
}: {
  meeting: Meeting;
  myRole: MeetingRole | null;
  myRsvp: string | null;
  canManage: boolean;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const open = meeting.status === "approved" || meeting.status === "live";
  const roomUrl = () => `${window.location.origin}/admin/meet/${meeting.id}/room`;

  const act = (fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      else router.refresh();
    });

  const downloadIcs = () => {
    const blob = new Blob([meetingIcs(meeting, roomUrl())], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${meeting.title.replace(/[^\w\s-]/g, "").trim() || "rapat"}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {myRole && open && (
          <Link href={`/admin/meet/${meeting.id}/room`} className={meeting.status === "live" ? "btn-accent" : "btn-primary"}>
            <IVideo className="h-4 w-4" />
            {meeting.status === "live" ? "Gabung sekarang" : myRole === "participant" ? "Buka ruang rapat" : "Masuk & mulai rapat"}
          </Link>
        )}
        {myRole === "participant" && (meeting.status === "approved" || meeting.status === "pending") && (
          <span className="inline-flex items-center rounded-full bg-silver-100 p-1">
            {(["accepted", "declined"] as const).map((r) => (
              <button
                key={r}
                type="button"
                disabled={busy}
                onClick={() => act(() => rsvp(meeting.id, r))}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                  myRsvp === r ? (r === "accepted" ? "bg-emerald-600 text-white" : "bg-red-600 text-white") : "text-silver-700 hover:bg-white"
                }`}
              >
                {r === "accepted" ? "Hadir" : "Tidak hadir"}
              </button>
            ))}
          </span>
        )}
        {open && (
          <>
            <button type="button" onClick={downloadIcs} className="btn-secondary">
              <ICalendar className="h-4 w-4" />
              Kalender (.ics)
            </button>
            <button type="button" onClick={() => window.open(googleCalendarUrl(meeting, roomUrl()), "_blank", "noopener")} className="btn-secondary">
              Google Calendar
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(roomUrl()).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="btn-secondary"
            >
              <ICopy className="h-4 w-4" />
              {copied ? "Tersalin" : "Salin link"}
            </button>
          </>
        )}
        {canManage && (meeting.status === "pending" || meeting.status === "approved" || meeting.status === "live") && (
          <button type="button" onClick={() => setEditing((v) => !v)} className="btn-secondary">
            <IPen className="h-4 w-4" />
            {editing ? "Tutup edit" : "Edit"}
          </button>
        )}
        {canCancel && (meeting.status === "pending" || meeting.status === "approved") && (
          <button
            type="button"
            disabled={busy}
            onClick={() => confirm("Batalkan rapat ini? Semua peserta diberi tahu.") && act(() => cancelMeeting(meeting.id))}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
          >
            <IX className="h-4 w-4" />
            Batalkan rapat
          </button>
        )}
      </div>
      {error && <Feedback state={{ error }} />}
      {editing && (
        <div className="pt-2">
          <MeetingForm meeting={meeting} />
        </div>
      )}
    </div>
  );
}

/** Invitees with RSVP, role and attendance; hosts add / remove people and pick co-hosts. */
export function MembersPanel({
  meetingId,
  members,
  canManage,
  canSetRoles,
  status,
}: {
  meetingId: string;
  members: MemberRow[];
  canManage: boolean;
  canSetRoles: boolean;
  status: MeetingStatus;
}) {
  const { person } = usePortal();
  const tz = useTimeZone();
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const editable = canManage && status !== "ended" && status !== "cancelled" && status !== "rejected";
  const ended = status === "ended";

  const act = (fn: () => Promise<{ error?: string }>, after?: () => void) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      else {
        after?.();
        router.refresh();
      }
    });

  const order: Record<MeetingRole, number> = { host: 0, cohost: 1, participant: 2 };
  const sorted = [...members].sort((a, b) => order[a.role] - order[b.role] || (person(a.user_id)?.name ?? "").localeCompare(person(b.user_id)?.name ?? ""));

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-silver-100">
        {sorted.map((m) => {
          const p = person(m.user_id);
          return (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar person={p} showOnline />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="flex items-center gap-1.5 font-semibold text-ink-900">
                  <span className="truncate">{p?.name ?? "Akun dihapus"}</span>
                  {m.role !== "participant" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                      {m.role === "host" && <ICrown className="h-3 w-3" />}
                      {MEETING_ROLE_LABELS[m.role]}
                    </span>
                  )}
                  {m.in_room && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">Di ruang</span>}
                </span>
                <span className="block truncate text-xs text-silver-500">
                  {p?.code ?? "-"} · {p?.position ?? "Pegawai"}
                </span>
              </span>
              <span className="text-right text-xs leading-tight">
                {ended || m.seconds_attended > 0 || m.first_joined_at ? (
                  m.first_joined_at ? (
                    <>
                      <span className="block font-semibold text-emerald-700">Hadir {formatDuration(m.seconds_attended)}</span>
                      <span className="text-silver-500">masuk {formatTime(m.first_joined_at, tz)}</span>
                    </>
                  ) : (
                    <span className="font-semibold text-silver-500">Tidak hadir</span>
                  )
                ) : (
                  m.role !== "host" && (
                    <span
                      className={`font-semibold ${m.rsvp === "accepted" ? "text-emerald-700" : m.rsvp === "declined" ? "text-red-600" : "text-silver-500"}`}
                    >
                      {RSVP_LABELS[m.rsvp]}
                    </span>
                  )
                )}
              </span>
              {editable && m.role !== "host" && (
                <span className="flex items-center gap-1">
                  {canSetRoles && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(() => setRole(meetingId, m.user_id, m.role === "cohost" ? "participant" : "cohost"))}
                      className="rounded-full px-2.5 py-1 text-xs font-semibold text-silver-700 ring-1 ring-silver-200 hover:bg-silver-50"
                    >
                      {m.role === "cohost" ? "Jadikan peserta" : "Jadikan co-host"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || members.length <= 2}
                    onClick={() => confirm(`Hapus ${p?.name ?? "orang ini"} dari undangan?`) && act(() => setMembers(meetingId, [], [m.user_id]))}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-silver-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    aria-label="Hapus dari undangan"
                    title={members.length <= 2 ? "Rapat minimal 2 orang" : "Hapus dari undangan"}
                  >
                    <IX className="h-4 w-4" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {editable && members.length < MEET_MAX_PEOPLE && (
        <button type="button" onClick={() => setAdding(true)} className="btn-secondary !py-2 text-sm">
          <IUserPlus className="h-4 w-4" />
          Undang orang lain ({members.length}/{MEET_MAX_PEOPLE})
        </button>
      )}
      {error && <Feedback state={{ error }} />}
      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Undang ke rapat"
        footer={
          <button
            type="button"
            disabled={busy || picked.length === 0}
            onClick={() =>
              act(
                () => setMembers(meetingId, picked, []),
                () => {
                  setAdding(false);
                  setPicked([]);
                },
              )
            }
            className="btn-primary w-full"
          >
            Undang {picked.length > 0 ? `${picked.length} orang` : ""}
          </button>
        }
      >
        <div className="p-5">
          <PeoplePicker selected={picked} onChange={setPicked} exclude={members.map((m) => m.user_id)} max={MEET_MAX_PEOPLE - members.length} />
        </div>
      </Modal>
    </div>
  );
}
