"use client";

import { useIsMuted } from "@livekit/components-react";
import { Track, type Participant } from "livekit-client";
import { useState, useTransition, type ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICrown, IHand, ILock, IMic, IMicOff, IMore, IScreenShare, IVideo, IVideoOff } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useNow } from "@/components/portal/time";
import { GUEST_IDENTITY_PREFIX, MEETING_ROLE_LABELS, isGuestIdentity, type MeetingRole } from "@/lib/portal/meet";
import {
  admit,
  admitGuests,
  muteEveryone,
  muteParticipant,
  readmit,
  removeFromMeeting,
  removeGuest,
  setRights,
  setRole,
  setRoomOptions,
  type ActionResult,
} from "../../actions";
import { guestIsWaiting, type RoomGuest, type RoomMember } from "./room-state";
import { participantName } from "./tiles";

type Run = (fn: () => Promise<ActionResult>, done?: string) => void;

export function PeoplePanel({
  meetingId,
  members,
  guests,
  participants,
  hands,
  canManage,
  canSetRoles,
  locked,
  chatEnabled,
  onToast,
}: {
  meetingId: string;
  members: RoomMember[];
  guests: RoomGuest[];
  participants: Participant[];
  hands: Set<string>;
  canManage: boolean;
  canSetRoles: boolean;
  locked: boolean;
  chatEnabled: boolean;
  onToast: (text: string) => void;
}) {
  const { person } = usePortal();
  const now = useNow(15_000);
  const [pending, startTransition] = useTransition();
  const run: Run = (fn, done) =>
    startTransition(async () => {
      const res = await fn();
      if (res.error) onToast(res.error);
      else if (done) onToast(done);
    });

  const byId = new Map(members.map((m) => [m.user_id, m]));
  const here = new Set(participants.map((p) => p.identity));
  const waiting = members.filter((m) => m.admission === "waiting");
  const removed = members.filter((m) => m.admission === "removed" || m.admission === "denied");
  const absent = members.filter((m) => !here.has(m.user_id) && m.admission !== "waiting" && m.admission !== "removed" && m.admission !== "denied");
  const waitingGuests = guests.filter((g) => guestIsWaiting(g, now));
  const admittedAway = guests.filter((g) => g.status === "admitted" && !here.has(GUEST_IDENTITY_PREFIX + g.id));
  const closedGuests = guests.filter((g) => g.status === "denied" || g.status === "removed");
  const sorted = [...participants].sort((a, b) => {
    const rank = (p: Participant) => (hands.has(p.identity) ? 0 : 1) * 10 + (byId.get(p.identity)?.role === "host" ? 0 : byId.get(p.identity)?.role === "cohost" ? 1 : 2);
    return rank(a) - rank(b) || participantName(a).localeCompare(participantName(b), "id");
  });

  return (
    <div className={`space-y-5 ${pending ? "opacity-80" : ""}`}>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <PanelButton onClick={() => run(() => muteEveryone(meetingId), "Semua mikrofon peserta dimatikan.")}>
            <IMicOff className="h-3.5 w-3.5" /> Matikan semua mik
          </PanelButton>
          <PanelButton
            active={locked}
            onClick={() => run(() => setRoomOptions(meetingId, { locked: !locked }), locked ? "Rapat dibuka kembali." : "Rapat dikunci.")}
          >
            <ILock className="h-3.5 w-3.5" /> {locked ? "Rapat terkunci" : "Kunci rapat"}
          </PanelButton>
          <PanelButton
            active={!chatEnabled}
            onClick={() =>
              run(() => setRoomOptions(meetingId, { chatEnabled: !chatEnabled }), chatEnabled ? "Chat peserta dimatikan." : "Chat peserta dinyalakan.")
            }
          >
            {chatEnabled ? "Matikan chat peserta" : "Chat peserta mati"}
          </PanelButton>
        </div>
      )}

      {canManage && waiting.length > 0 && (
        <Section
          title={`Ruang tunggu (${waiting.length})`}
          action={
            waiting.length > 1 && (
              <button type="button" onClick={() => run(() => admit(meetingId, waiting.map((m) => m.user_id), true))} className="text-xs font-bold text-brand-300 hover:text-brand-200">
                Izinkan semua
              </button>
            )
          }
        >
          {waiting.map((m) => {
            const p = person(m.user_id);
            return (
              <Row key={m.user_id} id={m.user_id} name={p?.name ?? "Peserta"} avatar={p?.avatar ?? null} sub="Menunggu izin masuk">
                <button type="button" onClick={() => run(() => admit(meetingId, [m.user_id], true))} className="rounded-full bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600">
                  Izinkan
                </button>
                <button type="button" onClick={() => run(() => admit(meetingId, [m.user_id], false))} className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 ring-1 ring-white/20 hover:bg-white/10">
                  Tolak
                </button>
              </Row>
            );
          })}
        </Section>
      )}

      {canManage && waitingGuests.length > 0 && (
        <Section
          title={`Tamu luar menunggu (${waitingGuests.length})`}
          action={
            waitingGuests.length > 1 && (
              <button
                type="button"
                onClick={() => run(() => admitGuests(meetingId, waitingGuests.map((g) => g.id), true))}
                className="text-xs font-bold text-brand-300 hover:text-brand-200"
              >
                Izinkan semua
              </button>
            )
          }
        >
          {waitingGuests.map((g) => (
            <Row key={g.id} id={g.id} name={g.name} avatar={null} sub={<GuestSub email={g.email} text="Tamu luar · menunggu izin" />}>
              <button
                type="button"
                onClick={() => run(() => admitGuests(meetingId, [g.id], true), `${g.name} diizinkan masuk.`)}
                className="rounded-full bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600"
              >
                Izinkan
              </button>
              <button
                type="button"
                onClick={() => run(() => admitGuests(meetingId, [g.id], false), `${g.name} ditolak.`)}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 ring-1 ring-white/20 hover:bg-white/10"
              >
                Tolak
              </button>
            </Row>
          ))}
        </Section>
      )}

      <Section title={`Di ruangan (${participants.length})`}>
        {sorted.map((p) => (
          <InRoom
            key={p.identity}
            meetingId={meetingId}
            participant={p}
            member={byId.get(p.identity)}
            hand={hands.has(p.identity)}
            canManage={canManage}
            canSetRoles={canSetRoles}
            run={run}
          />
        ))}
      </Section>

      {absent.length > 0 && (
        <Section title={`Belum bergabung (${absent.length})`}>
          {absent.map((m) => {
            const p = person(m.user_id);
            return <Row key={m.user_id} id={m.user_id} name={p?.name ?? "Peserta"} avatar={p?.avatar ?? null} sub={MEETING_ROLE_LABELS[m.role]} dim />;
          })}
        </Section>
      )}

      {canManage && admittedAway.length > 0 && (
        <Section title={`Tamu diizinkan, belum di ruangan (${admittedAway.length})`}>
          {admittedAway.map((g) => (
            <Row key={g.id} id={g.id} name={g.name} avatar={null} sub={<GuestSub email={g.email} text="Tamu luar" />} dim>
              <PanelButton danger onClick={() => run(() => removeGuest(meetingId, g.id), `Izin ${g.name} dicabut.`)}>
                Cabut izin
              </PanelButton>
            </Row>
          ))}
        </Section>
      )}

      {canManage && closedGuests.length > 0 && (
        <Section title={`Tamu ditolak / dikeluarkan (${closedGuests.length})`}>
          {closedGuests.map((g) => (
            <Row key={g.id} id={g.id} name={g.name} avatar={null} sub={<GuestSub email={g.email} text={g.status === "denied" ? "Ditolak masuk" : "Dikeluarkan"} />} dim>
              <button
                type="button"
                onClick={() => run(() => admitGuests(meetingId, [g.id], true), `${g.name} bisa masuk lagi.`)}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10"
              >
                Izinkan kembali
              </button>
            </Row>
          ))}
        </Section>
      )}

      {canManage && removed.length > 0 && (
        <Section title={`Dikeluarkan / ditolak (${removed.length})`}>
          {removed.map((m) => {
            const p = person(m.user_id);
            return (
              <Row key={m.user_id} id={m.user_id} name={p?.name ?? "Peserta"} avatar={p?.avatar ?? null} sub={m.admission === "denied" ? "Ditolak masuk" : "Dikeluarkan"} dim>
                <button type="button" onClick={() => run(() => readmit(meetingId, m.user_id), "Bisa masuk lagi.")} className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10">
                  Izinkan kembali
                </button>
              </Row>
            );
          })}
        </Section>
      )}
    </div>
  );
}

function InRoom({
  meetingId,
  participant,
  member,
  hand,
  canManage,
  canSetRoles,
  run,
}: {
  meetingId: string;
  participant: Participant;
  member: RoomMember | undefined;
  hand: boolean;
  canManage: boolean;
  canSetRoles: boolean;
  run: Run;
}) {
  const { person } = usePortal();
  const [open, setOpen] = useState(false);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone, publication: participant.getTrackPublication(Track.Source.Microphone) });
  const camMuted = useIsMuted({ participant, source: Track.Source.Camera, publication: participant.getTrackPublication(Track.Source.Camera) });
  const sharing = !!participant.getTrackPublication(Track.Source.ScreenShare);
  const p = person(participant.identity);
  const role: MeetingRole = member?.role ?? "participant";
  const id = participant.identity;
  const guest = isGuestIdentity(id);
  const manageable = canManage && !participant.isLocal && role !== "host";
  const name = participantName(participant, p?.name);

  return (
    <div className="rounded-2xl bg-white/[0.03]">
      <Row
        id={id}
        name={participant.isLocal ? `${name} (Anda)` : name}
        avatar={p?.avatar ?? null}
        sub={
          <span className="flex items-center gap-1">
            {role !== "participant" && <ICrown className="h-3 w-3 text-brand-300" />}
            {guest ? "Tamu luar" : MEETING_ROLE_LABELS[role]}
            {p?.code ? ` · ${p.code}` : ""}
          </span>
        }
      >
        {hand && <IHand className="h-4 w-4 text-amber-300" />}
        {sharing && <IScreenShare className="h-4 w-4 text-brand-300" />}
        {camMuted ? <IVideoOff className="h-4 w-4 text-white/40" /> : <IVideo className="h-4 w-4 text-white/80" />}
        {micMuted ? <IMicOff className="h-4 w-4 text-red-400" /> : <IMic className="h-4 w-4 text-white/80" />}
        {manageable && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            title="Kontrol host"
            className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 ${open ? "bg-white/10" : ""}`}
          >
            <IMore className="h-4 w-4" />
          </button>
        )}
      </Row>
      {manageable && open && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-3">
          {!micMuted && <PanelButton onClick={() => run(() => muteParticipant(meetingId, id, "mic"), `Mikrofon ${name} dimatikan.`)}>Matikan mik</PanelButton>}
          {!camMuted && <PanelButton onClick={() => run(() => muteParticipant(meetingId, id, "camera"), `Kamera ${name} dimatikan.`)}>Matikan kamera</PanelButton>}
          {sharing && <PanelButton onClick={() => run(() => muteParticipant(meetingId, id, "screen"), `Berbagi layar ${name} dihentikan.`)}>Hentikan layar</PanelButton>}
          {member && role === "participant" && (
            <>
              <PanelButton active={!member.can_speak} onClick={() => run(() => setRights(meetingId, id, { canSpeak: !member.can_speak }))}>
                {member.can_speak ? "Larang bicara" : "Izinkan bicara"}
              </PanelButton>
              <PanelButton active={!member.can_video} onClick={() => run(() => setRights(meetingId, id, { canVideo: !member.can_video }))}>
                {member.can_video ? "Larang kamera" : "Izinkan kamera"}
              </PanelButton>
              <PanelButton active={!member.can_share} onClick={() => run(() => setRights(meetingId, id, { canShare: !member.can_share }))}>
                {member.can_share ? "Larang berbagi layar" : "Izinkan berbagi layar"}
              </PanelButton>
            </>
          )}
          {canSetRoles && !guest && (
            <PanelButton
              onClick={() =>
                run(
                  () => setRole(meetingId, id, role === "cohost" ? "participant" : "cohost"),
                  role === "cohost" ? `${name} bukan co-host lagi.` : `${name} sekarang co-host.`,
                )
              }
            >
              {role === "cohost" ? "Hapus co-host" : "Jadikan co-host"}
            </PanelButton>
          )}
          <PanelButton
            danger
            onClick={() => {
              if (confirm(`Keluarkan ${name} dari rapat? Ia tidak bisa masuk lagi kecuali diizinkan kembali.`)) {
                run(() => (guest ? removeGuest(meetingId, id.slice(GUEST_IDENTITY_PREFIX.length)) : removeFromMeeting(meetingId, id)), `${name} dikeluarkan.`);
              }
            }}
          >
            Keluarkan
          </PanelButton>
        </div>
      )}
    </div>
  );
}

function GuestSub({ email, text }: { email: string | null; text: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="rounded bg-sky-400/20 px-1 text-[10px] font-bold text-sky-200">TAMU</span>
      {text}
      {email ? ` · ${email}` : ""}
    </span>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/50">{title}</h3>
        {action}
      </div>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function Row({
  id,
  name,
  avatar,
  sub,
  dim = false,
  children,
}: {
  id: string;
  name: string;
  avatar: string | null;
  sub?: ReactNode;
  dim?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${dim ? "opacity-60" : ""}`}>
      <Avatar person={{ id, name, avatar }} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        {sub && <div className="truncate text-xs text-white/50">{sub}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

export function PanelButton({
  onClick,
  children,
  active = false,
  danger = false,
}: {
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
        danger
          ? "text-red-300 ring-red-400/40 hover:bg-red-500/15"
          : active
            ? "bg-amber-400/15 text-amber-200 ring-amber-300/40"
            : "text-white/85 ring-white/15 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}
