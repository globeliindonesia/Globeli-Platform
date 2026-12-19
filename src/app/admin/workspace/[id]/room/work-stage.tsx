"use client";

import {
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { RoomEvent, Track, type LocalVideoTrack } from "livekit-client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import {
  IChat,
  IMic,
  IMicOff,
  IPhoneOff,
  IRecord,
  IScreenShare,
  IShield,
  IUserPlus,
  IUsers,
  IVideo,
  IVideoOff,
  IX,
} from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useNow, useTimeZone } from "@/components/portal/time";
import { gridColumns } from "@/lib/portal/meet";
import { channelTopic, formatTime } from "@/lib/portal/shared";
import { clockLabel, workError } from "@/lib/portal/work";
import type { WorkSession } from "@/lib/portal/work-server";
import { endWorkSession, inviteToWorkSession } from "../../actions";
import { DeptChat } from "../../dept-chat";
import {
  LocalVideo,
  Round,
  type Joined,
  type RecState,
  type RoomProps,
} from "./work-room";

type Presence = { user_id: string; camera_on: boolean; joined_at: string };
type Panel = "people" | "chat" | null;

export function WorkStage({
  department,
  memberIds,
  leaderIds,
  inviteIds,
  session,
  info,
  cam,
  camOn,
  micOn,
  clockedSince,
  rec,
  error,
  videoLost,
  onDismissError,
  onToggleCamera,
  onToggleMic,
  onLeave,
  onReconnect,
  onSession,
}: RoomProps & {
  session: WorkSession | null;
  info: Joined;
  cam: LocalVideoTrack | null;
  camOn: boolean;
  micOn: boolean;
  clockedSince: number | null;
  rec: RecState;
  error: string | null;
  videoLost: boolean;
  onDismissError: () => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onLeave: () => void;
  onReconnect: () => void;
  onSession: (patch: Partial<WorkSession>) => void;
}) {
  const { supabase, me } = usePortal();
  const now = useNow(1000);
  const [panel, setPanel] = useState<Panel>(null);
  const [unread, setUnread] = useState(0);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [guests, setGuests] = useState<string[]>([]);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sessionId = session?.id ?? null;
  const isHost = session?.host_id === me.id;
  const canEnd = info.runs || isHost;

  // Who is in the room (polled: presence changes on every heartbeat and stays out of realtime) and the invited guests.
  const loadPeople = useCallback(async () => {
    if (!sessionId) return;
    const [{ data: p }, { data: g }] = await Promise.all([
      supabase
        .from("portal_work_presence")
        .select("user_id, camera_on, joined_at")
        .eq("session_id", sessionId)
        .eq("in_room", true),
      supabase
        .from("portal_work_session_guests")
        .select("user_id")
        .eq("session_id", sessionId),
    ]);
    setPresence(p ?? []);
    setGuests((g ?? []).map((x) => x.user_id));
  }, [supabase, sessionId]);
  useEffect(() => {
    if (!sessionId) return;
    const first = setTimeout(() => void loadPeople(), 0);
    const timer = setInterval(() => void loadPeople(), 15_000);
    const channel = supabase
      .channel(channelTopic(`work-guests-${sessionId}`))
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "portal_work_session_guests",
          filter: `session_id=eq.${sessionId}`,
        },
        () => void loadPeople(),
      )
      .subscribe();
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, sessionId, loadPeople]);

  // Screen share state follows the browser's own "stop sharing" button too.
  useEffect(() => {
    const room = info.room;
    if (!room) return;
    const sync = () => setSharing(room.localParticipant.isScreenShareEnabled);
    room
      .on(RoomEvent.LocalTrackPublished, sync)
      .on(RoomEvent.LocalTrackUnpublished, sync);
    return () => {
      room
        .off(RoomEvent.LocalTrackPublished, sync)
        .off(RoomEvent.LocalTrackUnpublished, sync);
    };
  }, [info.room]);

  const toggleShare = async () => {
    const room = info.room;
    if (!room || room.state !== "connected")
      return setNotice("Berbagi layar butuh server video (LiveKit).");
    try {
      await room.localParticipant.setScreenShareEnabled(
        !room.localParticipant.isScreenShareEnabled,
        { audio: false },
      );
    } catch {
      setNotice("Berbagi layar dibatalkan atau tidak didukung browser ini.");
    }
    setSharing(room.localParticipant.isScreenShareEnabled);
  };

  const end = async () => {
    if (
      !sessionId ||
      !confirm(
        "Akhiri sesi kerja untuk semua orang? Semua yang masih bekerja tercatat berhenti.",
      )
    )
      return;
    const res = await endWorkSession(sessionId);
    if (res.error) setNotice(res.error);
  };

  const working = clockedSince !== null;
  const statusPill = !info.tracked ? (
    <Pill className="bg-brand-500/15 text-brand-200 ring-brand-400/30">
      <IShield className="h-3.5 w-3.5" />
      Executive Lead · tidak tercatat & tidak direkam
    </Pill>
  ) : working ? (
    <Pill className="bg-emerald-500/15 text-emerald-200 ring-emerald-400/30">
      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
      Bekerja ·{" "}
      <span className="font-mono tabular-nums">
        {clockLabel((now - clockedSince) / 1000)}
      </span>
    </Pill>
  ) : (
    <Pill className="bg-amber-500/15 text-amber-200 ring-amber-400/30">
      <IVideoOff className="h-3.5 w-3.5" />
      Kamera mati · tercatat tidak bekerja
    </Pill>
  );

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-brand-300">
            {department.name}
          </p>
          <p className="flex items-center gap-2 truncate text-sm font-semibold">
            {session?.title || "Sesi kerja"}
            {session && (
              <span className="font-mono text-xs font-medium text-white/60 tabular-nums">
                {clockLabel(
                  (now - new Date(session.started_at).getTime()) / 1000,
                )}
              </span>
            )}
            {info.guest && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                TAMU
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusPill}
          {info.tracked && rec.status === "recording" && (
            <Pill className="bg-red-500/15 text-red-200 ring-red-400/30">
              <IRecord className="h-3.5 w-3.5 text-red-400" />
              Merekam{rec.files > 0 && ` · ${rec.files} file`}
            </Pill>
          )}
          {info.tracked && rec.status === "unsupported" && (
            <Pill className="bg-amber-500/15 text-amber-200 ring-amber-400/30">
              Browser ini tidak bisa merekam
            </Pill>
          )}
          {info.tracked && rec.status === "error" && (
            <Pill className="bg-red-500/15 text-red-200 ring-red-400/30">
              {rec.message ?? "Rekaman bermasalah"}
            </Pill>
          )}
        </div>
      </div>

      {(error || notice || videoLost) && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-500/10 px-4 py-2 text-sm text-amber-100">
          <span>
            {error ??
              notice ??
              "Koneksi video terputus. Absen dan rekaman Anda tetap berjalan."}
          </span>
          <span className="flex items-center gap-2">
            {videoLost && (
              <button
                type="button"
                onClick={onReconnect}
                className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25"
              >
                Sambungkan ulang video
              </button>
            )}
            {(error || notice) && (
              <button
                type="button"
                onClick={() => {
                  onDismissError();
                  setNotice(null);
                }}
                aria-label="Tutup"
              >
                <IX className="h-4 w-4" />
              </button>
            )}
          </span>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden p-3 sm:p-4">
          {info.room && info.media ? (
            <LiveGrid />
          ) : (
            <LocalGrid cam={cam} camOn={camOn} presence={presence} />
          )}
        </div>
        {panel && (
          <aside className="flex w-full max-w-sm shrink-0 flex-col border-l border-white/10 bg-white/[0.03] max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-10 max-md:bg-[#11141a]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex gap-1 rounded-full bg-white/5 p-1">
                <Tab
                  active={panel === "people"}
                  onClick={() => setPanel("people")}
                >
                  Orang · {presence.length}
                </Tab>
                <Tab
                  active={panel === "chat"}
                  onClick={() => {
                    setPanel("chat");
                    setUnread(0);
                  }}
                >
                  Diskusi
                </Tab>
              </div>
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10"
                aria-label="Tutup panel"
              >
                <IX className="h-4 w-4" />
              </button>
            </div>
            {panel === "people" ? (
              <People
                departmentId={department.id}
                session={session}
                presence={presence}
                guests={guests}
                memberIds={memberIds}
                leaderIds={leaderIds}
                inviteIds={inviteIds}
                runs={info.runs}
                onChanged={() => void loadPeople()}
                onSession={onSession}
              />
            ) : info.guest ? (
              <p className="p-6 text-center text-sm text-white/60">
                Diskusi departemen hanya untuk anggota departemen ini.
              </p>
            ) : (
              <DeptChat
                departmentId={department.id}
                canModerate={info.runs}
                dark
                className="min-h-0 flex-1"
              />
            )}
          </aside>
        )}
        {/* Keeps unread counts while the chat panel is closed. */}
        {panel !== "chat" && !info.guest && (
          <ChatCounter
            departmentId={department.id}
            onNew={() => setUnread((n) => n + 1)}
          />
        )}
      </div>

      {/* Controls */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-[#0b0d12] px-4 py-3">
        <Round
          on={micOn}
          onClick={onToggleMic}
          label={micOn ? "Matikan mikrofon" : "Nyalakan mikrofon"}
        >
          {micOn ? (
            <IMic className="h-5 w-5" />
          ) : (
            <IMicOff className="h-5 w-5" />
          )}
        </Round>
        <Round
          on={camOn}
          onClick={onToggleCamera}
          label={
            camOn
              ? "Matikan kamera (berhenti bekerja)"
              : "Nyalakan kamera (mulai bekerja)"
          }
        >
          {camOn ? (
            <IVideo className="h-5 w-5" />
          ) : (
            <IVideoOff className="h-5 w-5" />
          )}
        </Round>
        {info.room && (
          <Round
            on={!sharing}
            onClick={() => void toggleShare()}
            label={sharing ? "Berhenti berbagi layar" : "Bagikan layar"}
          >
            <IScreenShare className="h-5 w-5" />
          </Round>
        )}
        <span className="mx-1 h-8 w-px bg-white/10" />
        <PanelButton
          active={panel === "people"}
          onClick={() => setPanel(panel === "people" ? null : "people")}
          label="Orang"
        >
          <IUsers className="h-5 w-5" />
        </PanelButton>
        <PanelButton
          active={panel === "chat"}
          badge={unread}
          onClick={() => {
            setPanel(panel === "chat" ? null : "chat");
            setUnread(0);
          }}
          label="Diskusi"
        >
          <IChat className="h-5 w-5" />
        </PanelButton>
        <span className="mx-1 h-8 w-px bg-white/10" />
        <button
          type="button"
          onClick={onLeave}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-red-500 px-5 text-sm font-semibold text-white hover:bg-red-600"
        >
          <IPhoneOff className="h-5 w-5" />
          Keluar
        </button>
        {canEnd && (
          <button
            type="button"
            onClick={() => void end()}
            className="inline-flex h-12 items-center rounded-full px-4 text-sm font-semibold text-red-300 ring-1 ring-red-400/40 hover:bg-red-500/10"
          >
            Akhiri sesi
          </button>
        )}
      </div>
    </div>
  );
}

function Pill({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${className}`}
    >
      {children}
    </span>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${active ? "bg-white text-ink-900" : "text-white/70 hover:text-white"}`}
    >
      {children}
    </button>
  );
}

function PanelButton({
  active,
  onClick,
  label,
  badge = 0,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full transition ${active ? "bg-white text-ink-900" : "bg-white/10 text-white hover:bg-white/20"}`}
    >
      {children}
      {badge > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

/** Counts new department messages while the chat panel is closed. */
function ChatCounter({
  departmentId,
  onNew,
}: {
  departmentId: string;
  onNew: () => void;
}) {
  const { supabase, me } = usePortal();
  useEffect(() => {
    const channel = supabase
      .channel(channelTopic(`work-chat-count-${departmentId}`))
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "portal_work_messages",
          filter: `department_id=eq.${departmentId}`,
        },
        (payload) => {
          if ((payload.new as { author_id?: string }).author_id !== me.id)
            onNew();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, departmentId, me.id, onNew]);
  return null;
}

// Video ------------------------------------------------------------------------------------------------------------

function LiveGrid() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const screens = tracks.filter(
    (t) => t.source === Track.Source.ScreenShare && isTrackReference(t),
  );
  const cams = tracks.filter((t) => t.source === Track.Source.Camera);
  if (screens.length > 0) {
    return (
      <div className="flex h-full flex-col gap-3 lg:flex-row">
        <div className="min-h-0 flex-1">
          <LiveTile trackRef={screens[0]} className="h-full" />
        </div>
        <div
          className="flex shrink-0 gap-3 overflow-auto lg:w-60 lg:flex-col"
          data-lenis-prevent
        >
          {cams.map((t) => (
            <LiveTile
              key={`${t.participant.identity}-cam`}
              trackRef={t}
              className="aspect-video w-48 shrink-0 lg:w-full"
              compact
            />
          ))}
        </div>
        <RoomAudioRenderer />
      </div>
    );
  }
  return (
    <>
      <FitGrid count={cams.length}>
        {cams.map((t) => (
          <LiveTile
            key={`${t.participant.identity}-cam`}
            trackRef={t}
            className="aspect-video w-full"
          />
        ))}
      </FitGrid>
      <RoomAudioRenderer />
    </>
  );
}

/** 16:9 tiles in a grid that always fits the space it is given (container query units). */
function FitGrid({ count, children }: { count: number; children: ReactNode }) {
  const cols = gridColumns(count);
  const rows = Math.max(1, Math.ceil(count / cols));
  const gap = 12;
  return (
    <div className="flex h-full w-full items-center justify-center overflow-hidden [container-type:size]">
      <div
        className="grid"
        style={{
          gap,
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          width: `min(100cqw, calc((100cqh - ${(rows - 1) * gap}px) * ${16 * cols} / ${9 * rows} + ${(cols - 1) * gap}px))`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function LiveTile({
  trackRef,
  className = "",
  compact = false,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  className?: string;
  compact?: boolean;
}) {
  const { person } = usePortal();
  const participant = trackRef.participant;
  const screen = trackRef.source === Track.Source.ScreenShare;
  const speaking = useIsSpeaking(participant);
  const micMuted = useIsMuted({
    participant,
    source: Track.Source.Microphone,
    publication: participant.getTrackPublication(Track.Source.Microphone),
  });
  const videoOn =
    isTrackReference(trackRef) &&
    !trackRef.publication.isMuted &&
    (trackRef.publication.isSubscribed || participant.isLocal);
  const p = person(participant.identity);
  const name = p?.name ?? participant.name ?? "Peserta";
  return (
    <div
      className={`relative isolate overflow-hidden rounded-2xl bg-[#1c2028] ring-2 transition ${speaking && !screen ? "ring-brand-400" : "ring-transparent"} ${className}`}
    >
      {videoOn && isTrackReference(trackRef) ? (
        <VideoTrack
          trackRef={trackRef}
          className={`h-full w-full ${screen ? "object-contain" : "object-cover"} ${participant.isLocal && !screen ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2">
          <Avatar
            person={{
              id: participant.identity,
              name,
              avatar: p?.avatar ?? null,
            }}
            size={compact ? "md" : "xl"}
          />
          {!screen && !compact && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
              Kamera mati
            </span>
          )}
        </div>
      )}
      <span className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-xs font-semibold">
        {screen && (
          <IScreenShare className="h-3.5 w-3.5 shrink-0 text-brand-300" />
        )}
        {!screen && micMuted && (
          <IMicOff className="h-3.5 w-3.5 shrink-0 text-red-400" />
        )}
        <span className="truncate">
          {screen
            ? `${name} berbagi layar`
            : participant.isLocal
              ? `${name} (Anda)`
              : name}
        </span>
      </span>
    </div>
  );
}

/** Without a video server: my own camera plus everyone else in the room as an avatar with their camera state. */
function LocalGrid({
  cam,
  camOn,
  presence,
}: {
  cam: LocalVideoTrack | null;
  camOn: boolean;
  presence: Presence[];
}) {
  const { me, person } = usePortal();
  const others = presence.filter((p) => p.user_id !== me.id);
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="min-h-0 flex-1">
        <FitGrid count={others.length + 1}>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#1c2028]">
            {camOn && cam ? (
              <LocalVideo track={cam} />
            ) : (
              <div className="flex h-full items-center justify-center">
                <Avatar
                  person={{ id: me.id, name: me.name, avatar: me.avatar }}
                  size="xl"
                />
              </div>
            )}
            <span className="absolute bottom-2 left-2 rounded-lg bg-black/50 px-2 py-1 text-xs font-semibold">
              {me.name} (Anda)
            </span>
          </div>
          {others.map((p) => {
            const who = person(p.user_id);
            return (
              <div
                key={p.user_id}
                className="relative flex aspect-video flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl bg-[#1c2028]"
              >
                <Avatar person={who} size="xl" />
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.camera_on ? "bg-emerald-500/20 text-emerald-200" : "bg-amber-500/20 text-amber-200"}`}
                >
                  {p.camera_on ? "Kamera menyala · bekerja" : "Kamera mati"}
                </span>
                <span className="absolute bottom-2 left-2 rounded-lg bg-black/50 px-2 py-1 text-xs font-semibold">
                  {who?.name ?? "?"}
                </span>
              </div>
            );
          })}
        </FitGrid>
      </div>
      <p className="shrink-0 text-center text-xs text-white/50">
        Video rekan tampil setelah server video (LiveKit) diatur. Absen dan
        rekaman Anda tetap berjalan.
      </p>
    </div>
  );
}

// People -----------------------------------------------------------------------------------------------------------

function People({
  departmentId,
  session,
  presence,
  guests,
  memberIds,
  leaderIds,
  inviteIds,
  runs,
  onChanged,
  onSession,
}: {
  departmentId: string;
  session: WorkSession | null;
  presence: Presence[];
  guests: string[];
  memberIds: string[];
  leaderIds: string[];
  inviteIds: string[];
  runs: boolean;
  onChanged: () => void;
  onSession: (patch: Partial<WorkSession>) => void;
}) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const [invitee, setInvitee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inRoom = new Set(presence.map((p) => p.user_id));
  const absent = memberIds.filter((id) => !inRoom.has(id));
  const role = (id: string) => {
    const p = person(id);
    if (p?.rank === "founder") return "Executive Lead";
    if (id === session?.host_id) return "Host";
    if (leaderIds.includes(id)) return "Pimpinan";
    if (guests.includes(id)) return "Tamu";
    return null;
  };

  const invite = async () => {
    if (!session || !invitee) return;
    setError(null);
    const res = await inviteToWorkSession(session.id, invitee, true);
    if (res.error) return setError(res.error);
    setInvitee("");
    onChanged();
  };

  return (
    <div
      className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4"
      data-lenis-prevent
    >
      {runs && session && (
        <div className="space-y-2 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
          <p className="text-xs font-semibold text-white/60">
            Host: {person(session.host_id ?? "")?.name ?? "-"}
          </p>
          <div className="flex flex-wrap gap-2">
            {session.host_id !== me.id && (
              <button
                type="button"
                onClick={async () => {
                  const { error: err } = await supabase.rpc(
                    "portal_work_take_host",
                    { p_session: session.id },
                  );
                  if (err) return setError(workError(err));
                  onSession({ host_id: me.id });
                }}
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
              >
                Ambil alih host
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                const title = prompt("Judul sesi kerja", session.title ?? "");
                if (title === null) return;
                const { error: err } = await supabase.rpc(
                  "portal_work_set_title",
                  {
                    p_session: session.id,
                    p_title: title.trim().slice(0, 120),
                  },
                );
                if (err) return setError(workError(err));
                onSession({ title: title.trim().slice(0, 120) });
              }}
              className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              Ubah judul
            </button>
          </div>
        </div>
      )}

      <section>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
          Di ruangan · {presence.length}
        </h3>
        <ul className="space-y-2">
          {presence.map((p) => {
            const r = role(p.user_id);
            const founder = person(p.user_id)?.rank === "founder";
            return (
              <li key={p.user_id} className="flex items-center gap-2.5">
                <Avatar person={person(p.user_id)} size="sm" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold">
                    {person(p.user_id)?.name ?? "?"}
                    {p.user_id === me.id && (
                      <span className="ml-1 text-xs text-white/50">(Anda)</span>
                    )}
                  </span>
                  <span className="block truncate text-[11px] text-white/50">
                    {r && (
                      <span className="mr-1.5 font-semibold text-brand-300">
                        {r}
                      </span>
                    )}
                    masuk {formatTime(p.joined_at, tz)}
                  </span>
                </span>
                {founder ? null : p.camera_on ? (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                    Bekerja
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                    Kamera mati
                  </span>
                )}
                {runs && guests.includes(p.user_id) && session && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm("Keluarkan tamu ini dari sesi?")) return;
                      const res = await inviteToWorkSession(
                        session.id,
                        p.user_id,
                        false,
                      );
                      if (res.error) setError(res.error);
                      onChanged();
                    }}
                    className="text-white/50 hover:text-red-300"
                    aria-label="Keluarkan"
                  >
                    <IX className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {absent.length > 0 && (
        <section>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
            Belum masuk · {absent.length}
          </h3>
          <ul className="space-y-2">
            {absent.map((id) => (
              <li key={id} className="flex items-center gap-2.5 opacity-70">
                <Avatar person={person(id)} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {person(id)?.name ?? "?"}
                </span>
                {leaderIds.includes(id) && (
                  <span className="text-[11px] font-semibold text-brand-300">
                    Pimpinan
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {runs && session && (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
            <IUserPlus className="h-3.5 w-3.5" />
            Undang dari departemen lain
          </h3>
          <div className="flex gap-2">
            <select
              value={invitee}
              onChange={(e) => setInvitee(e.target.value)}
              className="min-w-0 flex-1 rounded-2xl bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 outline-none [&>option]:text-ink-900"
            >
              <option value="">Pilih pegawai…</option>
              {inviteIds
                .filter((id) => !guests.includes(id))
                .map((id) => (
                  <option key={id} value={id}>
                    {person(id)?.name ?? "?"}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!invitee}
              onClick={() => void invite()}
              className="rounded-full bg-brand-500 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Undang
            </button>
          </div>
          {guests.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {guests.map((id) => (
                <li key={id} className="flex items-center gap-2 text-sm">
                  <Avatar person={person(id)} size="xs" />
                  <span className="min-w-0 flex-1 truncate">
                    {person(id)?.name ?? "?"}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await inviteToWorkSession(
                        session.id,
                        id,
                        false,
                      );
                      if (res.error) setError(res.error);
                      onChanged();
                    }}
                    className="text-xs font-semibold text-white/60 hover:text-red-300"
                  >
                    Cabut
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-white/40">
            Tamu bisa masuk ruangan ini selama sesi berlangsung, tapi tidak
            melihat tugas dan diskusi departemen.
          </p>
        </section>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <p className="sr-only">{departmentId}</p>
    </div>
  );
}
