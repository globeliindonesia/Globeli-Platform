"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useLocalParticipant,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { DisconnectReason, Room, Track, VideoPresets } from "livekit-client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { IClock, IDoor, IMic, IMicOff, IPhoneOff, IShield, IVideo, IVideoOff } from "@/components/portal/icons";
import { useMounted } from "@/components/portal/use-mounted";
import { formatHM, formatWeekdayDMY } from "@/lib/date-format";
import { gridColumns } from "@/lib/portal/meet";
import { guestStatus, joinAsGuest, leaveAsGuest, requestToJoin } from "./actions";

type Info = { title: string; starts_at: string; ends_at: string; status: string; host_name: string } | null;
type Saved = { guestId: string; secret: string; name: string };
type Joined = { url: string; token: string; muteOnJoin: boolean; title: string };

type Phase =
  | { kind: "form" }
  | { kind: "waiting"; admitted: boolean }
  | { kind: "joining" }
  | { kind: "connected"; room: Room; join: Joined }
  | { kind: "done"; title: string; text: string; rejoin: boolean };

const ROOM_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  publishDefaults: { simulcast: true, red: true, dtx: true },
};

const storeKey = (token: string) => `bl_meet_guest:${token}`;

function readSaved(token: string): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(token)) ?? "null") as Saved | null;
    return v && typeof v.guestId === "string" && typeof v.secret === "string" ? v : null;
  } catch {
    return null;
  }
}

export function GuestRoom({ token, info, videoEnabled }: { token: string; info: Info; videoEnabled: boolean }) {
  const mounted = useMounted();
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [saved, setSaved] = useState<Saved | null>(null);
  const [choices, setChoices] = useState({ mic: true, cam: true });
  const [error, setError] = useState<string | null>(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // A guest who already asked (same browser) goes straight back to waiting.
  useEffect(() => {
    const s = readSaved(token);
    if (!s) return;
    // localStorage only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(s);
    setPhase({ kind: "waiting", admitted: false });
  }, [token]);

  const forget = useCallback(() => {
    localStorage.removeItem(storeKey(token));
    setSaved(null);
  }, [token]);

  const connect = useCallback(async (s: Saved) => {
    setPhase({ kind: "joining" });
    const res = await joinAsGuest(s.guestId, s.secret);
    if (res.ok) {
      setPhase({ kind: "connected", room: new Room(ROOM_OPTIONS), join: res });
      return;
    }
    if (res.reason === "livekit_off") {
      setPhase({ kind: "done", title: "Video belum aktif", text: "Ruang video sedang tidak tersedia. Hubungi pengundang Anda.", rejoin: true });
    } else if (res.reason === "error") {
      setError(res.error ?? "Gagal masuk. Coba lagi.");
      setPhase({ kind: "waiting", admitted: true });
    } else {
      setPhase({ kind: "waiting", admitted: res.reason === "not_live" });
    }
  }, []);

  // Waiting: heartbeat + status every 5 s (every 15 s once in the room, to notice removal or the end of the meeting).
  useEffect(() => {
    if (!saved || (phase.kind !== "waiting" && phase.kind !== "connected")) return;
    const inRoom = phase.kind === "connected";
    let alive = true;
    const tick = async () => {
      const st = await guestStatus(saved.guestId, saved.secret);
      if (!alive) return;
      if (!st) {
        forget();
        setPhase({ kind: "form" });
        return;
      }
      if (st.meetingStatus === "ended" || st.meetingStatus === "cancelled" || st.meetingStatus === "rejected") {
        forget();
        if (inRoom) return; // the room's own disconnect shows the message
        setPhase({ kind: "done", title: "Rapat sudah selesai", text: "Terima kasih sudah bergabung.", rejoin: false });
        return;
      }
      if (st.status === "denied" || st.status === "removed") {
        forget();
        if (inRoom) return;
        setPhase({
          kind: "done",
          title: st.status === "denied" ? "Permintaan ditolak" : "Anda dikeluarkan",
          text: st.status === "denied" ? "Host tidak mengizinkan Anda masuk ke rapat ini." : "Host mengeluarkan Anda dari rapat.",
          rejoin: false,
        });
        return;
      }
      if (!inRoom && st.status === "admitted" && st.meetingStatus === "live" && phaseRef.current.kind === "waiting") {
        void connect(saved);
        return;
      }
      if (!inRoom) setPhase({ kind: "waiting", admitted: st.status === "admitted" });
    };
    void tick();
    const id = setInterval(() => void tick(), inRoom ? 15_000 : 5_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [saved, phase.kind, connect, forget]);

  const submit = async (fd: FormData) => {
    setError(null);
    const name = String(fd.get("name") ?? "");
    const email = String(fd.get("email") ?? "");
    const consent = fd.get("consent") === "on";
    const res = await requestToJoin(token, name, email, consent);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const s = { guestId: res.guestId, secret: res.secret, name: name.trim() };
    localStorage.setItem(storeKey(token), JSON.stringify(s));
    setSaved(s);
    setPhase({ kind: "waiting", admitted: false });
  };

  const cancel = async () => {
    if (saved) await leaveAsGuest(saved.guestId, saved.secret);
    forget();
    setPhase({ kind: "done", title: "Permintaan dibatalkan", text: "Anda bisa membuka link ini lagi kapan saja selama rapat masih berlangsung.", rejoin: true });
  };

  const onDisconnected = (reason?: DisconnectReason) => {
    if (phaseRef.current.kind !== "connected") return;
    if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
      forget();
      setPhase({ kind: "done", title: "Anda dikeluarkan", text: "Host mengeluarkan Anda dari rapat.", rejoin: false });
    } else if (reason === DisconnectReason.ROOM_DELETED) {
      forget();
      setPhase({ kind: "done", title: "Rapat sudah selesai", text: "Host mengakhiri rapat. Terima kasih sudah bergabung.", rejoin: false });
    } else {
      setPhase({ kind: "done", title: "Anda keluar dari rapat", text: "Anda bisa masuk lagi selama rapat masih berlangsung.", rejoin: Boolean(saved) });
    }
  };

  // ---------------------------------------------------------------------------------------------------------------

  if (phase.kind === "connected") {
    const j = phase.join;
    return (
      <div className="fixed inset-0 bg-[#0b0d12] text-white">
        <LiveKitRoom
          room={phase.room}
          serverUrl={j.url}
          token={j.token}
          connect
          audio={choices.mic && !j.muteOnJoin}
          video={choices.cam ? { resolution: VideoPresets.h720.resolution } : false}
          onDisconnected={onDisconnected}
          onError={(e) => setError(e.message)}
          className="h-full"
        >
          <GuestStage
            title={j.title}
            onLeave={async () => {
              if (saved) await leaveAsGuest(saved.guestId, saved.secret);
              await phase.room.disconnect();
            }}
          />
        </LiveKitRoom>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0b0d12] text-white">
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-6 sm:px-6">
        <header className="flex items-center justify-between gap-3">
          <Image src="/brand/logo-wordmark-white.png" alt="b'OrderLink" width={150} height={30} className="h-7 w-auto" priority />
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">Public Meeting</span>
        </header>

        <main className="flex flex-1 items-center py-8">
          {!info ? (
            <Notice title="Link tidak berlaku" text="Link rapat ini salah, sudah diganti, atau dimatikan. Minta link baru kepada pengundang Anda." />
          ) : info.status === "closed" || info.status === "ended" ? (
            <Notice title={info.status === "ended" ? "Rapat sudah selesai" : "Rapat tidak tersedia"} text="Rapat ini sudah selesai atau dibatalkan." />
          ) : !videoEnabled ? (
            <Notice title="Video belum aktif" text="Ruang video sedang tidak tersedia. Hubungi pengundang Anda." />
          ) : phase.kind === "done" ? (
            <Notice title={phase.title} text={phase.text}>
              {phase.rejoin && (
                <button
                  type="button"
                  onClick={() => {
                    const s = readSaved(token);
                    setSaved(s);
                    setPhase(s ? { kind: "waiting", admitted: false } : { kind: "form" });
                  }}
                  className="btn-accent mt-6"
                >
                  Masuk lagi
                </button>
              )}
            </Notice>
          ) : (
            <div className="grid w-full items-center gap-8 lg:grid-cols-[1.15fr_1fr]">
              <Preview cam={choices.cam} mic={choices.mic} setChoices={setChoices} active={mounted && phase.kind !== "joining"} name={saved?.name ?? ""} />
              <section className="rounded-[28px] bg-white/[0.04] p-6 ring-1 ring-white/10 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">Undangan rapat</p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight">{info.title}</h1>
                <p className="mt-2 flex items-center gap-2 text-sm text-white/70">
                  <IClock className="h-4 w-4 shrink-0" />
                  {mounted ? <MeetingWhen startsAt={info.starts_at} endsAt={info.ends_at} /> : "…"}
                </p>
                <p className="mt-1 text-sm text-white/60">Pengundang: {info.host_name}</p>

                {phase.kind === "form" ? (
                  <form action={submit} className="mt-6 space-y-4">
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-semibold">Nama lengkap</span>
                      <input name="name" required minLength={2} maxLength={80} autoComplete="name" className="input !bg-white !text-ink-900" placeholder="Nama Anda" />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-semibold">
                        Email <span className="font-normal text-white/50">(opsional)</span>
                      </span>
                      <input name="email" type="email" maxLength={200} autoComplete="email" className="input !bg-white !text-ink-900" placeholder="nama@email.com" />
                    </label>
                    <label className="flex items-start gap-3 rounded-2xl bg-white/[0.04] p-3 text-sm text-white/80 ring-1 ring-white/10">
                      <input name="consent" type="checkbox" required className="mt-0.5 h-4 w-4 accent-[#FF7401]" />
                      <span>Saya setuju rapat ini dapat direkam oleh b&apos;OrderLink untuk keperluan internal.</span>
                    </label>
                    {error && <p className="rounded-2xl bg-red-500/15 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/30">{error}</p>}
                    <SubmitButton />
                  </form>
                ) : (
                  <div className="mt-6 space-y-4">
                    <div className="flex items-center gap-3 rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10">
                      <span className="relative flex h-3 w-3">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60" />
                        <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-500" />
                      </span>
                      <p className="text-sm">
                        {phase.kind === "joining"
                          ? "Menghubungkan ke ruang rapat…"
                          : phase.admitted
                            ? "Anda sudah diizinkan. Menunggu host memulai rapat…"
                            : "Menunggu host mengizinkan Anda masuk…"}
                      </p>
                    </div>
                    <p className="text-xs text-white/50">Biarkan halaman ini tetap terbuka. Anda otomatis masuk begitu diizinkan.</p>
                    {error && <p className="rounded-2xl bg-red-500/15 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/30">{error}</p>}
                    {phase.kind === "waiting" && (
                      <button type="button" onClick={() => void cancel()} className="text-sm font-semibold text-white/70 underline hover:text-white">
                        Batalkan permintaan
                      </button>
                    )}
                  </div>
                )}
                <p className="mt-6 flex items-start gap-2 text-xs text-white/45">
                  <IShield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Anda bergabung sebagai tamu. Hanya kamera dan mikrofon Anda yang dibagikan, dan host bisa mengeluarkan tamu kapan saja.
                </p>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-accent w-full justify-center">
      <IDoor className="h-4 w-4" />
      {pending ? "Mengirim…" : "Minta masuk"}
    </button>
  );
}

function MeetingWhen({ startsAt, endsAt }: { startsAt: string; endsAt: string }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <span>
      {formatWeekdayDMY(startsAt, zone)} · {formatHM(startsAt, zone)} - {formatHM(endsAt, zone)}
    </span>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md rounded-[28px] bg-white/[0.04] p-8 text-center ring-1 ring-white/10">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-white/70">{text}</p>
      {children}
    </div>
  );
}

/** Camera preview and the mic / camera choice before entering. */
function Preview({
  cam,
  mic,
  setChoices,
  active,
  name,
}: {
  cam: boolean;
  mic: boolean;
  setChoices: (fn: (c: { mic: boolean; cam: boolean }) => { mic: boolean; cam: boolean }) => void;
  active: boolean;
  name: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active || !cam) return;
    let stream: MediaStream | null = null;
    let alive = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 1280, height: 720 } })
      .then((s) => {
        if (!alive) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        setFailed(false);
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, cam]);

  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-[28px] bg-[#1c2028] ring-1 ring-white/10">
        {cam && !failed ? (
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/60">
            <IVideoOff className="h-8 w-8" />
            <p className="px-6 text-center text-sm">{failed && cam ? "Kamera tidak bisa dibuka. Izinkan akses kamera di browser." : "Kamera mati"}</p>
          </div>
        )}
        {name && <span className="absolute bottom-3 left-3 rounded-lg bg-black/50 px-2 py-1 text-xs font-semibold">{name}</span>}
      </div>
      <div className="mt-4 flex justify-center gap-3">
        <RoundButton on={mic} label={mic ? "Matikan mikrofon" : "Nyalakan mikrofon"} onClick={() => setChoices((c) => ({ ...c, mic: !c.mic }))}>
          {mic ? <IMic className="h-5 w-5" /> : <IMicOff className="h-5 w-5" />}
        </RoundButton>
        <RoundButton on={cam} label={cam ? "Matikan kamera" : "Nyalakan kamera"} onClick={() => setChoices((c) => ({ ...c, cam: !c.cam }))}>
          {cam ? <IVideo className="h-5 w-5" /> : <IVideoOff className="h-5 w-5" />}
        </RoundButton>
      </div>
    </div>
  );
}

function RoundButton({ on, onClick, label, children, danger = false }: { on: boolean; onClick: () => void; label: string; children: ReactNode; danger?: boolean }) {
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

// -----------------------------------------------------------------------------------------------------------------
// In the room

function GuestStage({ title, onLeave }: { title: string; onLeave: () => Promise<void> }) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const { isMicrophoneEnabled, isCameraEnabled, localParticipant } = useLocalParticipant();
  const [leaving, setLeaving] = useState(false);
  const screen = tracks.find((t) => t.source === Track.Source.ScreenShare && isTrackReference(t)) ?? null;
  const cameras = tracks.filter((t) => t.source === Track.Source.Camera);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-300">b&apos;OrderLink Public Meeting</p>
          <h1 className="truncate text-sm font-semibold">{title}</h1>
        </div>
        <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs text-white/70">Tamu</span>
      </div>

      <div className="min-h-0 flex-1 px-3 pb-3">
        {screen ? (
          <div className="flex h-full flex-col gap-3 lg:flex-row">
            <div className="min-h-0 flex-1">
              <GuestTile trackRef={screen} />
            </div>
            <div className="flex shrink-0 gap-3 overflow-auto lg:w-60 lg:flex-col">
              {cameras.map((t) => (
                <div key={`${t.participant.identity}:${t.source}`} className="aspect-video w-48 shrink-0 lg:w-full">
                  <GuestTile trackRef={t} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <FitGrid count={cameras.length}>
            {cameras.map((t) => (
              <div key={`${t.participant.identity}:${t.source}`} className="aspect-video">
                <GuestTile trackRef={t} />
              </div>
            ))}
          </FitGrid>
        )}
      </div>

      <div className="relative z-10 flex shrink-0 justify-center gap-3 bg-[#0b0d12] px-4 py-4">
        <RoundButton
          on={isMicrophoneEnabled}
          label={isMicrophoneEnabled ? "Matikan mikrofon" : "Nyalakan mikrofon"}
          onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => null)}
        >
          {isMicrophoneEnabled ? <IMic className="h-5 w-5" /> : <IMicOff className="h-5 w-5" />}
        </RoundButton>
        <RoundButton
          on={isCameraEnabled}
          label={isCameraEnabled ? "Matikan kamera" : "Nyalakan kamera"}
          onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => null)}
        >
          {isCameraEnabled ? <IVideo className="h-5 w-5" /> : <IVideoOff className="h-5 w-5" />}
        </RoundButton>
        <RoundButton
          on
          danger
          label="Keluar dari rapat"
          onClick={() => {
            if (leaving) return;
            setLeaving(true);
            void onLeave();
          }}
        >
          <IPhoneOff className="h-5 w-5" />
        </RoundButton>
      </div>
      <RoomAudioRenderer />
    </div>
  );
}

function FitGrid({ count, children }: { count: number; children: ReactNode }) {
  const cols = gridColumns(Math.max(1, count));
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

function GuestTile({ trackRef }: { trackRef: TrackReferenceOrPlaceholder }) {
  const participant = trackRef.participant;
  const screen = trackRef.source === Track.Source.ScreenShare;
  const speaking = useIsSpeaking(participant);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone, publication: participant.getTrackPublication(Track.Source.Microphone) });
  const videoOn = isTrackReference(trackRef) && !trackRef.publication.isMuted && (trackRef.publication.isSubscribed || participant.isLocal);
  const name = participant.name || "Peserta";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className={`relative h-full w-full overflow-hidden rounded-2xl bg-[#1c2028] ring-2 transition ${speaking && !screen ? "ring-brand-400" : "ring-transparent"}`}>
      {videoOn && isTrackReference(trackRef) ? (
        <VideoTrack
          trackRef={trackRef}
          className={`h-full w-full ${screen ? "object-contain" : "object-cover"} ${participant.isLocal && !screen ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-gradient text-2xl font-bold text-white">{initials || "?"}</span>
        </div>
      )}
      <span className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-xs font-semibold">
        {!screen && micMuted && <IMicOff className="h-3.5 w-3.5 shrink-0 text-red-400" />}
        <span className="truncate">{screen ? `${name} berbagi layar` : participant.isLocal ? `${name} (Anda)` : name}</span>
      </span>
    </div>
  );
}
