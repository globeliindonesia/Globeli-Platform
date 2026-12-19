"use client";

import { LiveKitRoom, useMediaDevices } from "@livekit/components-react";
import { createLocalAudioTrack, createLocalVideoTrack, DisconnectReason, Room, Track, VideoPresets, type LocalAudioTrack, type LocalVideoTrack } from "livekit-client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/portal/avatar";
import { IArrowLeft, IDoor, IMic, IMicOff, IRecord, IShield, IVideo, IVideoOff } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useMounted } from "@/components/portal/use-mounted";
import { channelTopic, fireAndForget } from "@/lib/portal/shared";
import { WORK_PING_MS, WORK_RECORDINGS_BUCKET, workError } from "@/lib/portal/work";
import type { WorkSession } from "@/lib/portal/work-server";
import { joinWorkSession, startWorkSession } from "../../actions";
import { WorkRecorder, pickWorkMime, type WorkSegment } from "./work-recorder";
import { WorkStage } from "./work-stage";

export type RoomProps = {
  department: { id: string; name: string };
  initialSession: WorkSession | null;
  runs: boolean;
  member: boolean;
  isFounder: boolean;
  videoEnabled: boolean;
  memberIds: string[];
  leaderIds: string[];
  inviteIds: string[];
};

export type Joined = {
  tracked: boolean;
  runs: boolean;
  guest: boolean;
  media: { url: string; token: string } | null;
  room: Room | null;
};

export type RecState = { status: "off" | "recording" | "unsupported" | "error"; files: number; message?: string };

type Phase = { kind: "lobby" } | { kind: "joining" } | { kind: "in"; info: Joined } | { kind: "left"; title: string; text: string; rejoin: boolean };

const ROOM_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: true,
  publishDefaults: { simulcast: true, dtx: true, red: true },
};

function devicePrefs(): { cam: boolean; mic: boolean; camId: string; micId: string } {
  try {
    const v = JSON.parse(localStorage.getItem("bl_work_devices") ?? "{}") as Partial<{ mic: boolean; camId: string; micId: string }>;
    return { cam: true, mic: v.mic ?? true, camId: v.camId ?? "", micId: v.micId ?? "" };
  } catch {
    return { cam: true, mic: true, camId: "", micId: "" };
  }
}

/**
 * The department's work room. Camera on inside a live session = clocked in (and, for everyone but the Executive Lead,
 * recorded in the browser); camera off, leaving or a stopped heartbeat = clocked off. Video between members goes
 * through LiveKit when it is configured; without it the room still clocks, records and shows who is in.
 */
export function WorkRoom(props: RoomProps) {
  const { department, initialSession, runs, isFounder, videoEnabled } = props;
  const { supabase, me } = usePortal();
  const [session, setSession] = useState<WorkSession | null>(initialSession);
  const [phase, setPhase] = useState<Phase>({ kind: "lobby" });
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [camId, setCamId] = useState("");
  const [micId, setMicId] = useState("");
  const [cam, setCam] = useState<LocalVideoTrack | null>(null);
  const [mic, setMic] = useState<LocalAudioTrack | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clockedSince, setClockedSince] = useState<number | null>(null);
  const [rec, setRec] = useState<RecState>({ status: "off", files: 0 });
  const [videoLost, setVideoLost] = useState(false);

  const camRef = useRef<LocalVideoTrack | null>(null);
  const micRef = useRef<LocalAudioTrack | null>(null);
  const recorder = useRef<WorkRecorder | null>(null);
  const flushing = useRef(new Set<Promise<void>>());
  const phaseRef = useRef(phase);
  const sessionRef = useRef(session);
  useEffect(() => {
    phaseRef.current = phase;
    sessionRef.current = session;
  }, [phase, session]);

  useEffect(() => {
    const p = devicePrefs();
    // Device choices live in localStorage, which only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMicOn(p.mic);
    setCamId(p.camId);
    setMicId(p.micId);
  }, []);
  useEffect(() => {
    localStorage.setItem("bl_work_devices", JSON.stringify({ mic: micOn, camId, micId }));
  }, [micOn, camId, micId]);

  // Devices -----------------------------------------------------------------------------------------------------
  const openCamera = useCallback(async (): Promise<LocalVideoTrack | null> => {
    try {
      const track = await createLocalVideoTrack({ resolution: VideoPresets.h540.resolution, ...(camId ? { deviceId: camId } : { facingMode: "user" }) });
      camRef.current?.stop();
      camRef.current = track;
      setCam(track);
      setDeviceError(null);
      return track;
    } catch (e) {
      setDeviceError((e as Error).name === "NotAllowedError" ? "Izinkan akses kamera di browser Anda." : "Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera.");
      return null;
    }
  }, [camId]);

  const closeCamera = useCallback(async (room: Room | null) => {
    const track = camRef.current;
    camRef.current = null;
    setCam(null);
    if (!track) return;
    if (room && room.localParticipant.getTrackPublication(Track.Source.Camera)) {
      await room.localParticipant.unpublishTrack(track, true).catch(() => track.stop());
    } else {
      track.stop();
    }
  }, []);

  const openMic = useCallback(async (): Promise<LocalAudioTrack | null> => {
    try {
      const track = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(micId ? { deviceId: micId } : {}) });
      micRef.current?.stop();
      micRef.current = track;
      setMic(track);
      return track;
    } catch {
      setDeviceError((d) => d ?? "Mikrofon tidak bisa dibuka.");
      return null;
    }
  }, [micId]);

  // Lobby preview: open the devices (and reopen them when another device is picked).
  const inLobby = phase.kind === "lobby" || phase.kind === "joining";
  useEffect(() => {
    if (!inLobby || !camOn) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the camera (an external device) for the preview
    void openCamera();
  }, [inLobby, camOn, openCamera]);
  useEffect(() => {
    if (!inLobby) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the microphone (an external device) for the preview
    void openMic();
  }, [inLobby, openMic]);
  useEffect(() => {
    if (mic) void (micOn ? mic.unmute() : mic.mute());
  }, [mic, micOn]);

  // Recording + clock -------------------------------------------------------------------------------------------
  const upload = useCallback(
    async (seg: WorkSegment) => {
      const s = sessionRef.current;
      if (!s) return;
      const path = `${department.id}/${s.id}/${me.id}/${seg.startedAt}-${seg.index}.${seg.ext}`;
      let lastError: string | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { error: upErr } = await supabase.storage.from(WORK_RECORDINGS_BUCKET).upload(path, seg.blob, { contentType: seg.mime, upsert: true });
        if (!upErr) {
          const { error: rpcErr } = await supabase.rpc("portal_work_record_segment", {
            p_session: s.id,
            p_path: path,
            p_started_at: new Date(seg.startedAt).toISOString(),
            p_seconds: seg.seconds,
            p_size: seg.blob.size,
            p_mime: seg.mime,
          });
          if (!rpcErr) {
            setRec((r) => ({ ...r, files: r.files + 1 }));
            return;
          }
          lastError = rpcErr.message;
        } else {
          lastError = upErr.message;
        }
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
      throw new Error(lastError ?? "upload");
    },
    [supabase, department.id, me.id],
  );

  const startRecording = useCallback(
    (camera: LocalVideoTrack, info: Joined) => {
      if (!info.tracked || recorder.current) return;
      const mime = pickWorkMime();
      if (!mime) return setRec((r) => ({ ...r, status: "unsupported" }));
      const tracks = [camera.mediaStreamTrack, ...(micRef.current ? [micRef.current.mediaStreamTrack] : [])];
      const r = new WorkRecorder(new MediaStream(tracks), mime, upload, (message) => setRec((x) => ({ ...x, status: "error", message })));
      try {
        r.start();
        recorder.current = r;
        setRec((x) => ({ ...x, status: "recording", message: undefined }));
      } catch {
        setRec((x) => ({ ...x, status: "unsupported" }));
      }
    },
    [upload],
  );

  const stopRecording = useCallback(async () => {
    const r = recorder.current;
    recorder.current = null;
    if (!r) return;
    setRec((x) => ({ ...x, status: x.status === "recording" ? "off" : x.status }));
    const p = r.stop();
    flushing.current.add(p);
    await p.finally(() => flushing.current.delete(p));
  }, []);

  const clock = useCallback(
    async (on: boolean) => {
      const s = sessionRef.current;
      if (!s) return;
      const { error: err } = await supabase.rpc("portal_work_clock", { p_session: s.id, p_on: on });
      if (err) {
        setError(workError(err));
        return;
      }
      setClockedSince(on ? Date.now() : null);
    },
    [supabase],
  );

  // Leaving -----------------------------------------------------------------------------------------------------
  const shutdown = useCallback(
    async (room: Room | null, opts: { tellServer: boolean }) => {
      await Promise.race([stopRecording(), new Promise((r) => setTimeout(r, 10_000))]);
      await Promise.race([Promise.all([...flushing.current]), new Promise((r) => setTimeout(r, 10_000))]);
      const s = sessionRef.current;
      if (opts.tellServer && s) await supabase.rpc("portal_work_leave", { p_session: s.id });
      await room?.disconnect().catch(() => undefined);
      camRef.current?.stop();
      micRef.current?.stop();
      camRef.current = null;
      micRef.current = null;
      setCam(null);
      setMic(null);
      setClockedSince(null);
    },
    [supabase, stopRecording],
  );

  const leave = useCallback(
    async (title = "Anda keluar dari ruang kerja", text = "Anda tercatat keluar (clock off). Masuk lagi selama sesi masih berlangsung untuk lanjut bekerja.") => {
      const cur = phaseRef.current;
      const room = cur.kind === "in" ? cur.info.room : null;
      setPhase({ kind: "left", title, text, rejoin: true });
      await shutdown(room, { tellServer: true });
    },
    [shutdown],
  );

  const ended = useCallback(async () => {
    const cur = phaseRef.current;
    if (cur.kind !== "in") {
      setSession(null);
      return;
    }
    setPhase({ kind: "left", title: "Sesi kerja telah diakhiri", text: "Pimpinan mengakhiri sesi kerja. Absen Anda hari ini sudah tercatat.", rejoin: false });
    await shutdown(cur.info.room, { tellServer: false });
    setSession(null);
  }, [shutdown]);

  const removed = useCallback(async () => {
    const cur = phaseRef.current;
    if (cur.kind !== "in") return;
    setPhase({ kind: "left", title: "Undangan Anda dicabut", text: "Pimpinan departemen ini mengeluarkan Anda dari sesi kerja.", rejoin: false });
    await shutdown(cur.info.room, { tellServer: false });
  }, [shutdown]);

  // Session row: started / renamed / host changed / ended.
  useEffect(() => {
    const channel = supabase
      .channel(channelTopic(`work-session-${department.id}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_work_sessions", filter: `department_id=eq.${department.id}` }, (payload) => {
        const row = payload.new as (WorkSession & { status: string }) | undefined;
        if (!row?.id) return;
        const cur = sessionRef.current;
        if (row.status === "live") {
          if (!cur || cur.id === row.id) setSession({ id: row.id, department_id: row.department_id, title: row.title, host_id: row.host_id, started_by: row.started_by, started_at: row.started_at });
        } else if (cur && cur.id === row.id) {
          void ended();
        }
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, department.id, ended]);

  // Heartbeat while inside: keeps the clock running, notices an ended session, a withdrawn invitation or a dead camera.
  const inside = phase.kind === "in";
  useEffect(() => {
    if (!inside) return;
    const beat = async () => {
      const s = sessionRef.current;
      const cur = phaseRef.current;
      if (!s || cur.kind !== "in") return;
      const camera = camRef.current;
      if (camera && camera.mediaStreamTrack.readyState === "ended") {
        // The camera died (unplugged, taken by another app): that is a clock-off.
        await stopRecording();
        await closeCamera(cur.info.room);
        setCamOn(false);
        setError("Kamera terputus. Anda tercatat keluar sampai kamera dinyalakan lagi.");
      }
      const { data } = await supabase.rpc("portal_work_ping", { p_session: s.id, p_camera: Boolean(camRef.current) });
      if (data === "ended") void ended();
      if (data === "forbidden") void removed();
    };
    const timer = setInterval(() => void beat(), WORK_PING_MS);
    return () => clearInterval(timer);
  }, [inside, supabase, ended, removed, stopRecording, closeCamera]);

  // Leaving the page while inside: stop recording and tell the server (best effort; the sweep closes it otherwise).
  useEffect(() => {
    return () => {
      const cur = phaseRef.current;
      const s = sessionRef.current;
      void recorder.current?.stop();
      recorder.current = null;
      if (cur.kind === "in") {
        if (s) fireAndForget(supabase.rpc("portal_work_leave", { p_session: s.id }));
        void cur.info.room?.disconnect();
      }
      camRef.current?.stop();
      micRef.current?.stop();
    };
  }, [supabase]);

  // Joining -----------------------------------------------------------------------------------------------------
  const join = async (target: WorkSession | null = session) => {
    if (!target) return;
    setError(null);
    setPhase({ kind: "joining" });
    const res = await joinWorkSession(target.id);
    if ("error" in res) {
      setPhase({ kind: "lobby" });
      setError(res.error);
      if (res.ended) setSession(null);
      return;
    }
    const info: Joined = { tracked: res.tracked, runs: res.runs, guest: res.guest, media: res.media, room: res.media ? new Room(ROOM_OPTIONS) : null };
    setPhase({ kind: "in", info });
    setVideoLost(false);
    let camera = camRef.current;
    if (camOn && !camera) camera = await openCamera();
    if (camera) {
      await clock(true);
      startRecording(camera, info);
    } else {
      setCamOn(false);
    }
  };

  const start = async () => {
    setError(null);
    setPhase({ kind: "joining" });
    const res = await startWorkSession(department.id, "");
    if (res.error || !res.id) {
      setPhase({ kind: "lobby" });
      return setError(res.error ?? "Sesi gagal dimulai.");
    }
    const s: WorkSession = { id: res.id, department_id: department.id, title: "", host_id: me.id, started_by: me.id, started_at: new Date().toISOString() };
    setSession(s);
    sessionRef.current = s;
    await join(s);
  };

  // In-room controls -----------------------------------------------------------------------------------------------
  const toggleCamera = async () => {
    const cur = phaseRef.current;
    if (cur.kind !== "in") return setCamOn(!camOn);
    const room = cur.info.room;
    if (camOn) {
      setCamOn(false);
      await stopRecording();
      await closeCamera(room);
      await clock(false);
    } else {
      setCamOn(true);
      const camera = await openCamera();
      if (!camera) return setCamOn(false);
      if (room && room.state === "connected") await room.localParticipant.publishTrack(camera, { source: Track.Source.Camera, simulcast: true }).catch(() => undefined);
      await clock(true);
      startRecording(camera, cur.info);
    }
  };

  const toggleMic = async () => {
    if (!micRef.current) {
      const track = await openMic();
      const cur = phaseRef.current;
      if (track && cur.kind === "in" && cur.info.room?.state === "connected") {
        await cur.info.room.localParticipant.publishTrack(track, { source: Track.Source.Microphone }).catch(() => undefined);
      }
      setMicOn(true);
      return;
    }
    setMicOn(!micOn);
  };

  /** LiveKit connected: publish what is already open. */
  const onConnected = useCallback(async () => {
    const cur = phaseRef.current;
    const room = cur.kind === "in" ? cur.info.room : null;
    if (!room) return;
    if (micRef.current) await room.localParticipant.publishTrack(micRef.current, { source: Track.Source.Microphone }).catch(() => undefined);
    if (camRef.current) await room.localParticipant.publishTrack(camRef.current, { source: Track.Source.Camera, simulcast: true }).catch(() => undefined);
  }, []);

  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      if (phaseRef.current.kind !== "in" || reason === DisconnectReason.CLIENT_INITIATED) return;
      if (reason === DisconnectReason.ROOM_DELETED) return void ended();
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) return void removed();
      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        return void leave("Anda membuka ruang kerja di tempat lain", "Akun Anda masuk ke ruang kerja ini dari tab atau perangkat lain. Tutup salah satunya.");
      }
      // Video dropped but the clock and recording keep running locally.
      setVideoLost(true);
    },
    [ended, removed, leave],
  );

  const reconnectVideo = async () => {
    const cur = phaseRef.current;
    const s = sessionRef.current;
    if (cur.kind !== "in" || !s) return;
    const res = await joinWorkSession(s.id);
    if ("error" in res) return setError(res.error);
    setVideoLost(false);
    setPhase({ kind: "in", info: { ...cur.info, media: res.media, room: res.media ? new Room(ROOM_OPTIONS) : null } });
  };

  // Render ----------------------------------------------------------------------------------------------------------
  if (phase.kind === "in") {
    const { info } = phase;
    const stage = (
      <WorkStage
        {...props}
        session={session}
        info={info}
        cam={cam}
        camOn={camOn}
        micOn={micOn && Boolean(mic)}
        clockedSince={clockedSince}
        rec={rec}
        error={error}
        videoLost={videoLost}
        onDismissError={() => setError(null)}
        onToggleCamera={() => void toggleCamera()}
        onToggleMic={() => void toggleMic()}
        onLeave={() => void leave()}
        onReconnect={() => void reconnectVideo()}
        onSession={(patch) => setSession((s) => (s ? { ...s, ...patch } : s))}
      />
    );
    return (
      <Shell dark>
        {info.room && info.media ? (
          <LiveKitRoom
            key={info.media.token}
            room={info.room}
            serverUrl={info.media.url}
            token={info.media.token}
            connect
            audio={false}
            video={false}
            onConnected={() => void onConnected()}
            onDisconnected={onDisconnected}
            onError={() => setVideoLost(true)}
            className="h-full"
          >
            {stage}
          </LiveKitRoom>
        ) : (
          stage
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-6 sm:px-6">
        <Link href={`/admin/workspace/${department.id}`} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
          <IArrowLeft className="h-4 w-4" />
          {department.name}
        </Link>
        <div className="flex flex-1 items-center py-6">
          {phase.kind === "left" ? (
            <div className="mx-auto max-w-md text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                <IDoor className="h-7 w-7" />
              </span>
              <h1 className="mt-5 text-2xl font-bold">{phase.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-white/70">{phase.text}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {phase.rejoin && session && (
                  <button type="button" onClick={() => setPhase({ kind: "lobby" })} className="btn-accent">
                    Masuk lagi
                  </button>
                )}
                <Link href={`/admin/workspace/${department.id}`} className="btn-secondary">
                  Ke halaman departemen
                </Link>
              </div>
            </div>
          ) : (
            <Lobby
              department={department}
              session={session}
              runs={runs}
              isFounder={isFounder}
              videoEnabled={videoEnabled}
              cam={cam}
              camOn={camOn}
              micOn={micOn}
              camId={camId}
              micId={micId}
              busy={phase.kind === "joining"}
              deviceError={deviceError}
              error={error}
              onCam={() => {
                if (camOn) void closeCamera(null);
                setCamOn(!camOn);
              }}
              onMic={() => setMicOn(!micOn)}
              onCamId={setCamId}
              onMicId={setMicId}
              onJoin={() => void join()}
              onStart={() => void start()}
            />
          )}
        </div>
      </div>
    </Shell>
  );
}

/** Full-screen layer on document.body, above the portal shell. */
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

export function LocalVideo({ track, className = "" }: { track: LocalVideoTrack | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <video ref={ref} muted playsInline className={`h-full w-full -scale-x-100 object-cover ${className}`} />;
}

function Lobby({
  department,
  session,
  runs,
  isFounder,
  videoEnabled,
  cam,
  camOn,
  micOn,
  camId,
  micId,
  busy,
  deviceError,
  error,
  onCam,
  onMic,
  onCamId,
  onMicId,
  onJoin,
  onStart,
}: {
  department: { id: string; name: string };
  session: WorkSession | null;
  runs: boolean;
  isFounder: boolean;
  videoEnabled: boolean;
  cam: LocalVideoTrack | null;
  camOn: boolean;
  micOn: boolean;
  camId: string;
  micId: string;
  busy: boolean;
  deviceError: string | null;
  error: string | null;
  onCam: () => void;
  onMic: () => void;
  onCamId: (id: string) => void;
  onMicId: (id: string) => void;
  onJoin: () => void;
  onStart: () => void;
}) {
  const { me } = usePortal();
  const mics = useMediaDevices({ kind: "audioinput" });
  const cams = useMediaDevices({ kind: "videoinput" });
  const select = "w-full rounded-2xl bg-white/10 px-3 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none [&>option]:text-ink-900";
  return (
    <div className="grid w-full items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div className="relative aspect-video overflow-hidden rounded-[28px] bg-[#1c2028] ring-1 ring-white/10">
          {camOn && cam ? (
            <LocalVideo track={cam} />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Avatar person={{ id: me.id, name: me.name, avatar: me.avatar }} size="2xl" />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent p-4">
            <Round on={micOn} onClick={onMic} label={micOn ? "Matikan mikrofon" : "Nyalakan mikrofon"}>
              {micOn ? <IMic className="h-5 w-5" /> : <IMicOff className="h-5 w-5" />}
            </Round>
            <Round on={camOn} onClick={onCam} label={camOn ? "Matikan kamera" : "Nyalakan kamera"}>
              {camOn ? <IVideo className="h-5 w-5" /> : <IVideoOff className="h-5 w-5" />}
            </Round>
          </div>
          <span className="absolute top-3 left-3 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold">{me.name}</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-white/60">Kamera</span>
            <select value={camId} onChange={(e) => onCamId(e.target.value)} className={select}>
              <option value="">Bawaan sistem</option>
              {cams.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Kamera"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-white/60">Mikrofon</span>
            <select value={micId} onChange={(e) => onMicId(e.target.value)} className={select}>
              <option value="">Bawaan sistem</option>
              {mics.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Mikrofon"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {deviceError && <p className="mt-3 text-sm font-medium text-amber-300">{deviceError}</p>}
      </div>

      <div className="text-center lg:text-left">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-400">Ruang kerja · {department.name}</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{session ? session.title || "Sesi kerja hari ini" : "Sesi kerja belum dimulai"}</h1>
        <div className="mt-5 space-y-2.5 rounded-[24px] bg-white/5 p-5 text-left text-sm text-white/75 ring-1 ring-white/10">
          {isFounder ? (
            <p className="flex gap-2.5">
              <IShield className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
              Anda masuk sebagai Executive Lead: tidak tercatat absen dan tidak direkam. Anda bisa mengambil alih host bila pimpinan berhalangan.
            </p>
          ) : (
            <>
              <p className="flex gap-2.5">
                <IVideo className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                Kamera menyala = Anda tercatat <strong className="text-white">mulai bekerja</strong>. Kamera mati atau keluar ruangan = tercatat berhenti.
              </p>
              <p className="flex gap-2.5">
                <IRecord className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                Selama bekerja, kamera dan suara Anda direkam otomatis sebagai bukti kerja. Rekaman hanya bisa dibuka Executive Lead dan disimpan 30 hari.
              </p>
            </>
          )}
          {!videoEnabled && (
            <p className="flex gap-2.5 text-amber-200">
              <IVideoOff className="mt-0.5 h-4 w-4 shrink-0" />
              Server video belum diatur: absen dan rekaman tetap berjalan, tapi Anda belum bisa melihat video rekan.
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-col items-center gap-3 lg:items-start">
          {session ? (
            <button type="button" disabled={busy} onClick={onJoin} className="btn-accent !px-8 !py-3.5 text-base">
              {busy ? "Menghubungkan…" : isFounder ? "Masuk ruang kerja" : camOn ? "Masuk & mulai bekerja" : "Masuk (kamera mati)"}
            </button>
          ) : runs ? (
            <button type="button" disabled={busy} onClick={onStart} className="btn-accent !px-8 !py-3.5 text-base">
              {busy ? "Memulai…" : "Mulai sesi kerja"}
            </button>
          ) : (
            <div className="rounded-[20px] bg-white/5 px-5 py-4 text-sm text-white/70 ring-1 ring-white/10">
              Tunggu pimpinan memulai sesi. Halaman ini otomatis siap begitu sesi dimulai.
            </div>
          )}
          {session && !camOn && !isFounder && <p className="text-xs text-amber-300">Kamera mati: Anda belum tercatat bekerja sampai kamera dinyalakan.</p>}
          {error && <p className="text-sm font-medium text-red-400">{error}</p>}
        </div>
      </div>
    </div>
  );
}

export function Round({ on, onClick, label, children, danger = false }: { on: boolean; onClick: () => void; label: string; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
        danger ? "bg-red-500 text-white hover:bg-red-600" : on ? "bg-white/15 text-white hover:bg-white/25" : "bg-red-500 text-white hover:bg-red-600"
      }`}
    >
      {children}
    </button>
  );
}
