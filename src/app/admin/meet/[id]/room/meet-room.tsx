"use client";

import { LiveKitRoom, useMediaDevices, usePreviewTracks } from "@livekit/components-react";
import { DisconnectReason, Room, ScreenSharePresets, Track, VideoPresets, type LocalVideoTrack } from "livekit-client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/portal/avatar";
import { IArrowLeft, IDoor, IMic, IMicOff, IRecord, IShield, IVideo, IVideoOff } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useMounted } from "@/components/portal/use-mounted";
import { meetError, type MeetingRole, type MeetingStatus } from "@/lib/portal/meet";
import { channelTopic } from "@/lib/portal/shared";
import { joinMeeting, startMeeting, type JoinResult } from "../../actions";
import { MeetingTime } from "../../meet-ui";
import { Stage } from "./stage";

export type RoomMeeting = {
  id: string;
  title: string;
  agenda: string;
  status: MeetingStatus;
  starts_at: string;
  ends_at: string;
  host_id: string | null;
  started_at: string | null;
  waiting_room: boolean;
  chat_enabled: boolean;
  screen_share: string;
  locked: boolean;
  summary: string;
  summary_updated_at: string | null;
  summary_updated_by: string | null;
};

type Admitted = Extract<JoinResult, { status: "admitted" }>;

type Phase =
  | { kind: "lobby" }
  | { kind: "joining" }
  | { kind: "not_started" }
  | { kind: "waiting" }
  | { kind: "consent" }
  | { kind: "connected"; room: Room; join: Admitted }
  | { kind: "off" }
  | { kind: "left"; title: string; text: string; rejoin: boolean };

type Choices = { mic: boolean; cam: boolean; audioId: string; videoId: string };

const ROOM_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  publishDefaults: {
    simulcast: true,
    red: true,
    dtx: true,
    screenShareEncoding: ScreenSharePresets.h1080fps15.encoding,
  },
};

function stored(): Choices {
  try {
    const v = JSON.parse(localStorage.getItem("bl_meet_devices") ?? "{}") as Partial<Choices>;
    return { mic: v.mic ?? true, cam: v.cam ?? true, audioId: v.audioId ?? "", videoId: v.videoId ?? "" };
  } catch {
    return { mic: true, cam: true, audioId: "", videoId: "" };
  }
}

export function MeetRoom({
  meeting: initialMeeting,
  myRole,
  isOwner,
  videoEnabled,
}: {
  meeting: RoomMeeting;
  myRole: MeetingRole;
  isOwner: boolean;
  videoEnabled: boolean;
}) {
  const { supabase, me } = usePortal();
  const [meeting, setMeeting] = useState(initialMeeting);
  const [role, setRole] = useState(myRole);
  const [phase, setPhase] = useState<Phase>(() => (videoEnabled ? { kind: "lobby" } : { kind: "off" }));
  const [choices, setChoices] = useState<Choices>({ mic: true, cam: true, audioId: "", videoId: "" });
  const [error, setError] = useState<string | null>(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    const saved = stored();
    // Device choices live in localStorage, which only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoices(saved);
  }, []);
  useEffect(() => {
    localStorage.setItem("bl_meet_devices", JSON.stringify(choices));
  }, [choices]);

  const join = useCallback(async () => {
    setError(null);
    setPhase({ kind: "joining" });
    const res = await joinMeeting(meeting.id);
    switch (res.status) {
      case "admitted":
        setPhase({ kind: "connected", room: new Room(ROOM_OPTIONS), join: res });
        break;
      case "not_started":
      case "waiting":
      case "consent_required":
        setPhase({ kind: res.status === "consent_required" ? "consent" : res.status });
        break;
      case "removed":
        setPhase({ kind: "left", title: "Anda dikeluarkan dari rapat", text: "Host atau co-host mengeluarkan Anda. Anda bisa masuk lagi kalau host mengizinkan.", rejoin: false });
        break;
      case "locked":
        setPhase({ kind: "left", title: "Rapat dikunci", text: "Host mengunci rapat ini sehingga tidak ada yang bisa masuk lagi.", rejoin: true });
        break;
      case "livekit_off":
        setPhase({ kind: "off" });
        break;
      default:
        setPhase({ kind: "lobby" });
        setError(res.error);
    }
  }, [meeting.id]);

  // Live meeting row (started / ended / settings) and my own membership (admitted, denied, removed, role).
  useEffect(() => {
    const channel = supabase
      .channel(channelTopic(`meet-room-${meeting.id}`))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_meetings", filter: `id=eq.${meeting.id}` }, (payload) => {
        const row = payload.new as RoomMeeting;
        setMeeting((m) => ({ ...m, ...row }));
        if (row.status === "live" && phaseRef.current.kind === "not_started") void join();
        if ((row.status === "ended" || row.status === "cancelled") && phaseRef.current.kind !== "connected") {
          setPhase({ kind: "left", title: "Rapat telah selesai", text: "Terima kasih. Notulen, chat dan file rapat tersimpan di halaman rapat.", rejoin: false });
        }
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "portal_meeting_members", filter: `meeting_id=eq.${meeting.id}` },
        (payload) => {
          const row = payload.new as { user_id: string; admission: string; role: MeetingRole };
          if (row.user_id !== me.id) return;
          setRole(row.role);
          const kind = phaseRef.current.kind;
          if (kind === "waiting" && row.admission === "admitted") void join();
          if (kind === "waiting" && row.admission === "denied") {
            setPhase({ kind: "left", title: "Permintaan masuk ditolak", text: "Host tidak mengizinkan Anda masuk ke rapat ini.", rejoin: false });
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, meeting.id, me.id, join]);

  const onDisconnected = useCallback((reason?: DisconnectReason) => {
    if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
      setPhase({ kind: "left", title: "Anda dikeluarkan dari rapat", text: "Host atau co-host mengeluarkan Anda dari rapat ini.", rejoin: false });
    } else if (reason === DisconnectReason.ROOM_DELETED) {
      setPhase({ kind: "left", title: "Rapat telah diakhiri", text: "Host mengakhiri rapat untuk semua. Notulen, chat dan file tersimpan di halaman rapat.", rejoin: false });
    } else if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
      setPhase({ kind: "left", title: "Anda bergabung dari tempat lain", text: "Akun Anda masuk ke rapat ini dari tab atau perangkat lain.", rejoin: true });
    } else if (reason === DisconnectReason.CLIENT_INITIATED) {
      setPhase({ kind: "left", title: "Anda keluar dari rapat", text: "Anda bisa masuk lagi selama rapat masih berlangsung.", rejoin: true });
    } else {
      setPhase({ kind: "left", title: "Koneksi terputus", text: "Periksa koneksi internet Anda, lalu masuk lagi.", rejoin: true });
    }
  }, []);

  const canLead = role === "host" || role === "cohost";

  if (phase.kind === "connected") {
    const { join: j } = phase;
    const muted = j.muteOnJoin && j.role === "participant";
    return (
      <Shell dark>
        <LiveKitRoom
          room={phase.room}
          serverUrl={j.url}
          token={j.token}
          connect
          audio={choices.mic && j.rights.canSpeak && !muted ? (choices.audioId ? { deviceId: choices.audioId } : true) : false}
          video={choices.cam && j.rights.canVideo ? (choices.videoId ? { deviceId: choices.videoId, resolution: VideoPresets.h720.resolution } : true) : false}
          onDisconnected={onDisconnected}
          onError={(e) => setError(e.message)}
          className="h-full"
        >
          <Stage meeting={meeting} role={role} isOwner={isOwner} startMuted={muted} />
        </LiveKitRoom>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-6 sm:px-6">
        <Link href={`/admin/meet/${meeting.id}`} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
          <IArrowLeft className="h-4 w-4" />
          Halaman rapat
        </Link>
        <div className="flex flex-1 items-center py-6">
          {phase.kind === "off" ? (
            <Notice icon={<IVideoOff className="h-7 w-7" />} title="Video meeting belum diaktifkan">
              Server video (LiveKit) belum diatur. Jadwal, persetujuan, chat, file dan notulen tetap bisa dipakai di halaman rapat. Managing Director perlu
              mengisi pengaturan LiveKit di Vercel.
            </Notice>
          ) : phase.kind === "left" ? (
            <Notice icon={<IDoor className="h-7 w-7" />} title={phase.title}>
              {phase.text}
              <span className="mt-5 flex flex-wrap justify-center gap-2">
                {phase.rejoin && meeting.status === "live" && (
                  <button type="button" onClick={() => setPhase({ kind: "lobby" })} className="btn-accent">
                    Masuk lagi
                  </button>
                )}
                <Link href={`/admin/meet/${meeting.id}`} className="btn-secondary">
                  Ke halaman rapat
                </Link>
              </span>
            </Notice>
          ) : phase.kind === "consent" ? (
            <ConsentGate meetingId={meeting.id} onAccepted={() => void join()} onDeclined={() => setPhase({ kind: "lobby" })} />
          ) : (
            <Lobby
              meeting={meeting}
              choices={choices}
              setChoices={setChoices}
              canLead={canLead}
              phase={phase.kind}
              error={error}
              onJoin={() => void join()}
              onStart={async () => {
                setError(null);
                const res = await startMeeting(meeting.id);
                if (res.error) return setError(res.error);
                void join();
              }}
            />
          )}
        </div>
      </div>
    </Shell>
  );
}

/** Full-screen layer on document.body, above the portal shell (whose layout can create its own stacking context). */
function Shell({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  const mounted = useMounted();
  if (!mounted) return <div className="fixed inset-0 z-[80] bg-[#0b0d12]" />;
  return createPortal(
    <div
      className={`fixed inset-0 z-[80] overflow-y-auto text-white ${dark ? "bg-[#0b0d12]" : "bg-[radial-gradient(ellipse_at_top,#1f2430,#0b0d12_70%)]"}`}
      data-lenis-prevent
    >
      {children}
    </div>,
    document.body,
  );
}

function Notice({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-white">{icon}</span>
      <h1 className="mt-5 text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/70">{children}</p>
    </div>
  );
}

function PreviewVideo({ track, mirrored }: { track: LocalVideoTrack | undefined; mirrored: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <video ref={ref} muted playsInline className={`h-full w-full object-cover ${mirrored ? "-scale-x-100" : ""}`} />;
}

function Lobby({
  meeting,
  choices,
  setChoices,
  canLead,
  phase,
  error,
  onJoin,
  onStart,
}: {
  meeting: RoomMeeting;
  choices: Choices;
  setChoices: (c: Choices) => void;
  canLead: boolean;
  phase: "lobby" | "joining" | "not_started" | "waiting";
  error: string | null;
  onJoin: () => void;
  onStart: () => Promise<void>;
}) {
  const { me } = usePortal();
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const tracks = usePreviewTracks(
    {
      audio: choices.mic ? (choices.audioId ? { deviceId: choices.audioId } : true) : false,
      video: choices.cam ? (choices.videoId ? { deviceId: choices.videoId } : true) : false,
    },
    (e) => setDeviceError(e.name === "NotAllowedError" ? "Izinkan akses kamera dan mikrofon di browser Anda." : "Kamera atau mikrofon tidak bisa dibuka."),
  );
  const video = tracks?.find((t) => t.kind === Track.Kind.Video) as LocalVideoTrack | undefined;
  const mics = useMediaDevices({ kind: "audioinput" });
  const cams = useMediaDevices({ kind: "videoinput" });
  const [starting, setStarting] = useState(false);
  const busy = phase === "joining" || starting;

  return (
    <div className="grid w-full items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div className="relative aspect-video overflow-hidden rounded-[28px] bg-[#1c2028] ring-1 ring-white/10">
          {choices.cam && video ? (
            <PreviewVideo track={video} mirrored />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Avatar person={{ id: me.id, name: me.name, avatar: me.avatar }} size="2xl" />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent p-4">
            <RoundToggle on={choices.mic} onClick={() => setChoices({ ...choices, mic: !choices.mic })} label={choices.mic ? "Matikan mikrofon" : "Nyalakan mikrofon"}>
              {choices.mic ? <IMic className="h-5 w-5" /> : <IMicOff className="h-5 w-5" />}
            </RoundToggle>
            <RoundToggle on={choices.cam} onClick={() => setChoices({ ...choices, cam: !choices.cam })} label={choices.cam ? "Matikan kamera" : "Nyalakan kamera"}>
              {choices.cam ? <IVideo className="h-5 w-5" /> : <IVideoOff className="h-5 w-5" />}
            </RoundToggle>
          </div>
          <span className="absolute top-3 left-3 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold">{me.name}</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-white/60">Mikrofon</span>
            <select
              value={choices.audioId}
              onChange={(e) => setChoices({ ...choices, audioId: e.target.value })}
              className="w-full rounded-2xl bg-white/10 px-3 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none [&>option]:text-ink-900"
            >
              <option value="">Bawaan sistem</option>
              {mics.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Mikrofon"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-white/60">Kamera</span>
            <select
              value={choices.videoId}
              onChange={(e) => setChoices({ ...choices, videoId: e.target.value })}
              className="w-full rounded-2xl bg-white/10 px-3 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none [&>option]:text-ink-900"
            >
              <option value="">Bawaan sistem</option>
              {cams.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Kamera"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {deviceError && <p className="mt-3 text-sm font-medium text-amber-300">{deviceError}</p>}
      </div>

      <div className="text-center lg:text-left">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-400">b&apos;OrderLink Meet</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{meeting.title}</h1>
        <p className="mt-2 text-sm text-white/70">
          <MeetingTime m={meeting} />
        </p>
        {phase === "waiting" ? (
          <div className="mt-8 rounded-[24px] bg-white/5 p-5 ring-1 ring-white/10">
            <span className="mx-auto flex h-10 w-10 animate-pulse items-center justify-center rounded-full bg-brand-500/20 text-brand-300 lg:mx-0">
              <IDoor className="h-5 w-5" />
            </span>
            <p className="mt-3 font-semibold">Menunggu izin host…</p>
            <p className="mt-1 text-sm text-white/60">Host atau co-host akan segera mengizinkan Anda masuk. Halaman ini otomatis masuk begitu diizinkan.</p>
          </div>
        ) : phase === "not_started" ? (
          <div className="mt-8 rounded-[24px] bg-white/5 p-5 ring-1 ring-white/10">
            <p className="font-semibold">Rapat belum dimulai</p>
            <p className="mt-1 text-sm text-white/60">Tunggu di sini. Anda otomatis masuk begitu host memulai rapat.</p>
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-center gap-3 lg:items-start">
            {canLead && meeting.status === "approved" ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setStarting(true);
                  await onStart();
                  setStarting(false);
                }}
                className="btn-accent !px-8 !py-3.5 text-base"
              >
                {busy ? "Memulai…" : "Mulai rapat"}
              </button>
            ) : (
              <button type="button" disabled={busy || meeting.status === "pending"} onClick={onJoin} className="btn-accent !px-8 !py-3.5 text-base">
                {busy ? "Menghubungkan…" : "Gabung sekarang"}
              </button>
            )}
            {meeting.status === "pending" && <p className="text-sm text-amber-300">Rapat belum disetujui Managing Director atau kepala departemen.</p>}
            {meeting.waiting_room && !canLead && <p className="text-xs text-white/50">Ruang tunggu aktif: host akan mengizinkan Anda masuk.</p>}
            {canLead && (
              <p className="flex items-center gap-1.5 text-xs text-white/50">
                <IShield className="h-3.5 w-3.5" />
                Anda {meeting.host_id === me.id ? "host" : "co-host"} rapat ini.
              </p>
            )}
            {error && <p className="text-sm font-medium text-red-400">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function RoundToggle({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${on ? "bg-white/15 text-white hover:bg-white/25" : "bg-red-500 text-white hover:bg-red-600"}`}
    >
      {children}
    </button>
  );
}

/** Someone joining while the meeting is being recorded must agree first. */
function ConsentGate({ meetingId, onAccepted, onDeclined }: { meetingId: string; onAccepted: () => void; onDeclined: () => void }) {
  const { supabase } = usePortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accept = async () => {
    setBusy(true);
    setError(null);
    const { data } = await supabase.from("portal_meeting_recordings").select("id").eq("meeting_id", meetingId).eq("status", "recording").maybeSingle();
    if (data) {
      const { error: err } = await supabase.rpc("portal_meet_record_consent", { p_recording: data.id, p_accept: true });
      if (err) {
        setBusy(false);
        return setError(meetError(err));
      }
    }
    onAccepted();
  };
  return (
    <div className="mx-auto max-w-md text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15 text-red-400">
        <IRecord className="h-8 w-8" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">Rapat ini sedang direkam</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/70">
        Video, suara dan layar yang dibagikan ikut terekam. Rekaman disimpan di Meeting Storage yang hanya bisa dibuka Managing Director dan akun yang
        diberi akses oleh Managing Director. Setujui untuk bergabung.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" disabled={busy} onClick={() => void accept()} className="btn-accent">
          Setuju & gabung
        </button>
        <button type="button" onClick={onDeclined} className="rounded-full px-5 py-2.5 text-sm font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10">
          Tidak setuju
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}
