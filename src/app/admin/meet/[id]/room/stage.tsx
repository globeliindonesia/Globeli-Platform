"use client";

import {
  RoomAudioRenderer,
  isTrackReference,
  useAudioPlayback,
  useDataChannel,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useMediaDeviceSelect,
  useParticipants,
  useRoomContext,
  useSpeakingParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { RoomEvent, Track, type Participant, type RemoteParticipant } from "livekit-client";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  IChat,
  ICopy,
  IGear,
  IHand,
  ILayoutGrid,
  ILayoutSpeaker,
  IList,
  ILock,
  IMic,
  IMicOff,
  IMore,
  IPhoneOff,
  IRecord,
  IScreenShare,
  ISmile,
  IUsers,
  IVideo,
  IVideoOff,
  IVolume,
  IX,
} from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useNow } from "@/components/portal/time";
import { MEET_DATA_TOPIC, MEETING_ROLE_LABELS, formatClock, gridColumns, type MeetingRole } from "@/lib/portal/meet";
import { endMeeting } from "../../actions";
import { MeetingTime } from "../../meet-ui";
import { MeetingChat } from "../../meeting-chat";
import { Minutes } from "../../minutes";
import type { RoomMeeting } from "./meet-room";
import { PanelButton, PeoplePanel } from "./people-panel";
import { guestIsWaiting, useRecording, usePresence, useRoomGuests, useRoomMembers } from "./room-state";
import { Tile, participantName } from "./tiles";

type Panel = "chat" | "people" | "notes" | "info" | null;
type DataMessage = { t: "hand"; up: boolean } | { t: "react"; e: string } | { t: "lower" } | { t: "rec-stop" };

const REACTIONS = ["👍", "👏", "😂", "❤️", "🎉", "🙏", "😮", "🔥"];
// LiveKit TrackSource numbers (protocol): what the token lets this member publish.
const SOURCE = { camera: 1, mic: 2, screen: 3 } as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function Stage({ meeting, role: roleProp, isOwner, startMuted }: { meeting: RoomMeeting; role: MeetingRole; isOwner: boolean; startMuted: boolean }) {
  const room = useRoomContext();
  const { me, person } = usePortal();
  const members = useRoomMembers(meeting.id);
  usePresence(meeting.id);
  const participants = useParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const speakers = useSpeakingParticipants();
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled, localParticipant } = useLocalParticipant();
  const perms = useLocalParticipantPermissions();
  const { canPlayAudio, startAudio } = useAudioPlayback(room);

  const myRole = members.find((m) => m.user_id === me.id)?.role ?? roleProp;
  const canLead = myRole === "host" || myRole === "cohost";
  const canManage = canLead || isOwner;
  const canSetRoles = myRole === "host" || isOwner;
  const guests = useRoomGuests(meeting.id, canManage);
  const guestNow = useNow(15_000);
  const waitingGuests = guests.filter((g) => guestIsWaiting(g, guestNow));
  const allowed = (n: number) => !!perms?.canPublish && (perms.canPublishSources.length === 0 || perms.canPublishSources.includes(n));
  const canShareScreen = useState(() => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia)[0];

  const names = useCallback(
    (id: string) => {
      const p = id === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(id);
      return p?.name || person(id)?.name || "Peserta";
    },
    [room, person],
  );

  // Toasts ---------------------------------------------------------------------------------------------------------
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const toastSeq = useRef(0);
  const toast = useCallback((text: string) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-3), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  // Hands, reactions, stop requests over the data channel ----------------------------------------------------------
  const [hands, setHands] = useState<Set<string>>(() => new Set());
  const [reactions, setReactions] = useState<{ id: number; e: string; name: string; drift: number }[]>([]);
  const myHand = hands.has(me.id);
  const myHandRef = useRef(myHand);
  useEffect(() => {
    myHandRef.current = myHand;
  }, [myHand]);
  const setHand = useCallback((identity: string, up: boolean) => {
    setHands((h) => {
      if (h.has(identity) === up) return h;
      const next = new Set(h);
      if (up) next.add(identity);
      else next.delete(identity);
      return next;
    });
  }, []);
  const showReaction = useCallback((e: string, name: string) => {
    const id = ++toastSeq.current;
    setReactions((r) => [...r.slice(-12), { id, e, name, drift: Math.round(Math.random() * 60 - 30) }]);
    setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 3200);
  }, []);

  const recordingRef = useRef<{ iRecord: boolean; finish: () => Promise<void> } | null>(null);
  const { send } = useDataChannel(MEET_DATA_TOPIC, (msg) => {
    const from = msg.from?.identity;
    if (!from) return;
    let data: DataMessage;
    try {
      data = JSON.parse(decoder.decode(msg.payload)) as DataMessage;
    } catch {
      return;
    }
    if (data.t === "hand") {
      setHand(from, data.up);
      if (data.up && canManage) toast(`${names(from)} mengangkat tangan`);
    } else if (data.t === "react" && REACTIONS.includes(data.e)) {
      showReaction(data.e, names(from));
    } else if (data.t === "lower") {
      setHand(me.id, false);
      toast(`${names(from)} menurunkan tangan Anda`);
    } else if (data.t === "rec-stop" && recordingRef.current?.iRecord) {
      void recordingRef.current.finish();
    }
  });
  const broadcast = useCallback(
    (data: DataMessage, to?: string[]) => {
      void send(encoder.encode(JSON.stringify(data)), { reliable: true, destinationIdentities: to }).catch(() => undefined);
    },
    [send],
  );
  const toggleHand = () => {
    const up = !myHand;
    setHand(me.id, up);
    broadcast({ t: "hand", up });
  };
  const react = (e: string) => {
    showReaction(e, me.name);
    broadcast({ t: "react", e });
  };

  // Join / leave notices; late joiners learn about raised hands.
  useEffect(() => {
    const joined = (p: RemoteParticipant) => {
      toast(`${participantName(p, person(p.identity)?.name)} bergabung`);
      if (myHandRef.current) broadcast({ t: "hand", up: true }, [p.identity]);
    };
    const left = (p: RemoteParticipant) => {
      toast(`${participantName(p, person(p.identity)?.name)} keluar`);
      setHand(p.identity, false);
    };
    const rights = (prev: unknown, p: Participant) => {
      if (prev && p.isLocal) toast("Izin Anda di rapat ini diperbarui host.");
    };
    room.on(RoomEvent.ParticipantConnected, joined).on(RoomEvent.ParticipantDisconnected, left).on(RoomEvent.ParticipantPermissionsChanged, rights);
    return () => {
      room.off(RoomEvent.ParticipantConnected, joined).off(RoomEvent.ParticipantDisconnected, left).off(RoomEvent.ParticipantPermissionsChanged, rights);
    };
  }, [room, toast, broadcast, setHand, person]);

  // Recording ------------------------------------------------------------------------------------------------------
  const recording = useRecording({ meetingId: meeting.id, room, members, names });
  useEffect(() => {
    recordingRef.current = { iRecord: recording.iRecord, finish: recording.finish };
  }, [recording.iRecord, recording.finish]);
  const stopRecording = async () => {
    const active = recording.active;
    if (!active) return;
    // The recorder's browser uploads its last part before closing, so ask it to stop when it is in the room.
    if (!recording.iRecord && active.requested_by && room.remoteParticipants.has(active.requested_by)) {
      broadcast({ t: "rec-stop" }, [active.requested_by]);
      toast("Rekaman dihentikan.");
      return;
    }
    await recording.stop();
  };

  // Media controls -------------------------------------------------------------------------------------------------
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (kind: "mic" | "camera" | "screen") => {
    setBusy(kind);
    try {
      if (kind === "mic") await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
      else if (kind === "camera") await localParticipant.setCameraEnabled(!isCameraEnabled);
      else
        await localParticipant.setScreenShareEnabled(!isScreenShareEnabled, {
          audio: true,
          selfBrowserSurface: "exclude",
          surfaceSwitching: "include",
          systemAudio: "include",
        });
    } catch (e) {
      const name = (e as Error).name;
      if (name !== "NotAllowedError" || kind !== "screen") {
        toast(
          kind === "screen"
            ? "Layar tidak bisa dibagikan."
            : name === "NotAllowedError"
              ? "Izinkan akses kamera dan mikrofon di browser."
              : kind === "mic"
                ? "Mikrofon tidak bisa dinyalakan."
                : "Kamera tidak bisa dinyalakan.",
        );
      }
    } finally {
      setBusy(null);
    }
  };

  // Leaving -------------------------------------------------------------------------------------------------------
  const [leaving, setLeaving] = useState(false);
  const [leaveMenu, setLeaveMenu] = useState(false);
  const leave = async () => {
    setLeaving(true);
    await recording.finish().catch(() => undefined);
    await room.disconnect();
  };
  const endForAll = async () => {
    if (!confirm("Akhiri rapat untuk semua peserta?")) return;
    setLeaving(true);
    await recording.finish().catch(() => undefined);
    const res = await endMeeting(meeting.id);
    if (res.error) {
      setLeaving(false);
      toast(res.error);
      return;
    }
    // LiveKit closes the room for everyone; this is a fallback if that call was not possible.
    setTimeout(() => void room.disconnect(), 1500);
  };

  // Layout ---------------------------------------------------------------------------------------------------------
  const [layout, setLayout] = useState<"grid" | "speaker">("grid");
  const [pinned, setPinned] = useState<string | null>(null);
  const keyOf = (t: TrackReferenceOrPlaceholder) => `${t.participant.identity}:${t.source}`;
  const cameras = tracks.filter((t) => t.source === Track.Source.Camera);
  const screens = tracks.filter((t) => t.source === Track.Source.ScreenShare && isTrackReference(t));
  const loudest = speakers.find((p) => !p.isLocal) ?? null;
  const [lastSpeaker, setLastSpeaker] = useState<string | null>(null);
  if (loudest && loudest.identity !== lastSpeaker) setLastSpeaker(loudest.identity);
  const focus: TrackReferenceOrPlaceholder | null =
    tracks.find((t) => pinned && keyOf(t) === pinned) ??
    screens[0] ??
    (layout === "speaker"
      ? (cameras.find((t) => t.participant.identity === lastSpeaker) ?? cameras.find((t) => !t.participant.isLocal) ?? cameras[0] ?? null)
      : null);
  const others = focus ? tracks.filter((t) => keyOf(t) !== keyOf(focus)) : tracks;
  const pin = (t: TrackReferenceOrPlaceholder) => () => setPinned((cur) => (cur === keyOf(t) ? null : keyOf(t)));

  // Panels ---------------------------------------------------------------------------------------------------------
  const [panel, setPanel] = useState<Panel>(null);
  const [unread, setUnread] = useState(0);
  const panelRef = useRef(panel);
  useEffect(() => {
    panelRef.current = panel;
  }, [panel]);
  const openPanel = (p: Panel) => {
    setPanel((cur) => (cur === p ? null : p));
    if (p === "chat") setUnread(0);
  };
  const waiting = members.filter((m) => m.admission === "waiting");
  const [menu, setMenu] = useState<"more" | "react" | "devices" | null>(null);

  const now = useNow(1000);
  const startedAt = meeting.started_at ? Date.parse(meeting.started_at) : null;
  const recordingOn = recording.active?.status === "recording";
  const cols = gridColumns(others.length);
  const rows = Math.max(1, Math.ceil(others.length / cols));

  return (
    <div className="flex h-full flex-col">
      <RoomAudioRenderer />

      {/* Top bar */}
      <header className="flex items-center gap-3 px-3 pt-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 truncate text-sm font-bold sm:text-base">
            {meeting.locked && <ILock className="h-4 w-4 shrink-0 text-amber-300" />}
            <span className="truncate">{meeting.title}</span>
          </h1>
          <p className="text-xs text-white/50">
            {startedAt ? formatClock(now - startedAt) : "00:00"} · {participants.length} orang · {MEETING_ROLE_LABELS[myRole]}
          </p>
        </div>
        {recordingOn && (
          <span className="flex items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-xs font-bold text-red-300 ring-1 ring-red-400/30">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            REC
          </span>
        )}
        {recording.active?.status === "consent" && (
          <span className="hidden rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200 ring-1 ring-amber-300/30 sm:inline">
            Menunggu persetujuan rekaman
          </span>
        )}
      </header>

      {/* Banners */}
      <div className="space-y-2 px-3 pt-2 sm:px-5">
        {!canPlayAudio && (
          <Banner tone="amber">
            Browser menahan suara rapat.
            <button type="button" onClick={() => void startAudio()} className="ml-2 font-bold underline">
              Aktifkan suara
            </button>
          </Banner>
        )}
        {canManage && waiting.length > 0 && panel !== "people" && (
          <Banner tone="brand">
            {waiting.length === 1 ? `${person(waiting[0].user_id)?.name ?? "Seseorang"} menunggu di ruang tunggu.` : `${waiting.length} orang menunggu di ruang tunggu.`}
            <button type="button" onClick={() => openPanel("people")} className="ml-2 font-bold underline">
              Lihat
            </button>
          </Banner>
        )}
        {canManage && waitingGuests.length > 0 && panel !== "people" && (
          <Banner tone="brand">
            {waitingGuests.length === 1 ? `Tamu luar ${waitingGuests[0].name} menunggu izin masuk.` : `${waitingGuests.length} tamu luar menunggu izin masuk.`}
            <button type="button" onClick={() => openPanel("people")} className="ml-2 font-bold underline">
              Lihat
            </button>
          </Banner>
        )}
        {recording.iRecord && recording.active?.status === "consent" && (
          <Banner tone="amber">
            {recording.declined.length > 0
              ? `${recording.declined.map(names).join(", ")} menolak direkam. Rekaman tidak bisa dimulai.`
              : `Menunggu persetujuan rekaman: ${recording.waitingFor.length} orang belum menjawab${
                  recording.waitingFor.length ? ` (${recording.waitingFor.map(names).join(", ")})` : ""
                }.`}
            <button type="button" onClick={() => void recording.cancel()} className="ml-2 font-bold underline">
              Batalkan
            </button>
          </Banner>
        )}
        {recording.iRecord && recordingOn && (
          <Banner tone="red">
            Anda sedang merekam. Biarkan tab ini terbuka; rekaman tersimpan otomatis setiap 3 menit
            {recording.uploaded > 0 ? ` (${recording.uploaded} bagian tersimpan)` : ""}.
          </Banner>
        )}
        {recording.error && (
          <Banner tone="red">
            {recording.error}
            <button type="button" onClick={recording.clearError} className="ml-2 font-bold underline">
              Tutup
            </button>
          </Banner>
        )}
      </div>

      {/* Stage + side panel */}
      <div className="flex min-h-0 flex-1 gap-3 p-3 sm:px-5">
        <main className="relative min-h-0 min-w-0 flex-1">
          {focus ? (
            <div className="flex h-full flex-col gap-3 lg:flex-row">
              {focus.source === Track.Source.ScreenShare ? (
                <Tile trackRef={focus} pinned={pinned === keyOf(focus)} onPin={pin(focus)} className="min-h-0 flex-1" />
              ) : (
                <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center [container-type:size]">
                  <Tile
                    trackRef={focus}
                    hand={hands.has(focus.participant.identity)}
                    pinned={pinned === keyOf(focus)}
                    onPin={pin(focus)}
                    className="aspect-video w-[min(100cqw,calc(100cqh*16/9))]"
                  />
                </div>
              )}
              {others.length > 0 && (
                <div className="flex shrink-0 gap-2 overflow-x-auto lg:w-56 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
                  {others.map((t) => (
                    <Tile
                      key={keyOf(t)}
                      trackRef={t}
                      compact
                      hand={hands.has(t.participant.identity)}
                      pinned={pinned === keyOf(t)}
                      onPin={pin(t)}
                      className="aspect-video w-40 shrink-0 lg:w-full"
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="h-full overflow-y-auto lg:overflow-hidden">
              <div
                className={`grid gap-2 sm:gap-3 lg:h-full lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))] lg:[grid-template-rows:repeat(var(--rows),minmax(0,1fr))] ${
                  others.length <= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"
                }`}
                style={{ "--cols": cols, "--rows": rows } as CSSProperties}
              >
                {others.map((t) => (
                  // Each cell is a size container so the tile keeps 16:9 and fits the cell on large screens.
                  <div key={keyOf(t)} className="flex min-h-0 min-w-0 items-center justify-center lg:[container-type:size]">
                    <Tile
                      trackRef={t}
                      compact={others.length > 6}
                      hand={hands.has(t.participant.identity)}
                      onPin={pin(t)}
                      className="aspect-video w-full lg:w-[min(100cqw,calc(100cqh*16/9))]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Floating reactions */}
          <div className="pointer-events-none absolute bottom-4 left-4 h-40 w-40">
            {reactions.map((r) => (
              <span key={r.id} className="float-up absolute bottom-0 left-4 text-4xl" style={{ "--drift": `${r.drift}px` } as CSSProperties} title={r.name}>
                {r.e}
              </span>
            ))}
          </div>
        </main>

        <aside
          className={
            panel
              ? "fixed inset-0 z-[85] flex flex-col bg-[#13161d] lg:static lg:z-auto lg:w-[360px] lg:shrink-0 lg:overflow-hidden lg:rounded-[24px] lg:ring-1 lg:ring-white/10"
              : "hidden"
          }
        >
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="font-bold">
              {panel === "chat" ? "Chat & file" : panel === "people" ? "Peserta" : panel === "notes" ? "Notulen" : "Info rapat"}
            </h2>
            <button type="button" onClick={() => setPanel(null)} aria-label="Tutup panel" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
              <IX className="h-5 w-5" />
            </button>
          </div>
          {/* Chat stays mounted so new messages are counted while it is closed. */}
          <div className={panel === "chat" ? "min-h-0 flex-1" : "hidden"}>
            <MeetingChat
              meetingId={meeting.id}
              canWrite={meeting.chat_enabled || canLead}
              dark
              className="h-full"
              onNew={(m) => {
                if (m.sender_id !== me.id && panelRef.current !== "chat") setUnread((n) => n + 1);
              }}
            />
          </div>
          {panel && panel !== "chat" && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" data-lenis-prevent>
              {panel === "people" && (
                <PeoplePanel
                  meetingId={meeting.id}
                  members={members}
                  guests={guests}
                  participants={participants}
                  hands={hands}
                  canManage={canManage}
                  canSetRoles={canSetRoles}
                  locked={meeting.locked}
                  chatEnabled={meeting.chat_enabled}
                  onToast={toast}
                />
              )}
              {panel === "notes" && (
                <Minutes
                  meetingId={meeting.id}
                  summary={meeting.summary}
                  summaryUpdatedAt={meeting.summary_updated_at}
                  summaryBy={meeting.summary_updated_by}
                  members={members.map((m) => m.user_id)}
                  canManage={canManage}
                  dark
                />
              )}
              {panel === "info" && <Info meeting={meeting} hostName={person(meeting.host_id)?.name ?? "-"} />}
            </div>
          )}
        </aside>
      </div>

      {/* Controls */}
      <footer className="relative flex items-center justify-center gap-2 px-3 pt-1 pb-4 sm:gap-3">
        <Control
          label={isMicrophoneEnabled ? "Matikan mikrofon" : "Nyalakan mikrofon"}
          off={!isMicrophoneEnabled}
          disabled={busy === "mic" || (!allowed(SOURCE.mic) && !isMicrophoneEnabled)}
          onClick={() => void toggle("mic")}
        >
          {isMicrophoneEnabled ? <IMic className="h-5 w-5" /> : <IMicOff className="h-5 w-5" />}
        </Control>
        <Control
          label={isCameraEnabled ? "Matikan kamera" : "Nyalakan kamera"}
          off={!isCameraEnabled}
          disabled={busy === "camera" || (!allowed(SOURCE.camera) && !isCameraEnabled)}
          onClick={() => void toggle("camera")}
        >
          {isCameraEnabled ? <IVideo className="h-5 w-5" /> : <IVideoOff className="h-5 w-5" />}
        </Control>
        {canShareScreen && (
          <Control
            label={isScreenShareEnabled ? "Berhenti berbagi layar" : "Bagikan layar"}
            active={isScreenShareEnabled}
            disabled={busy === "screen" || (!allowed(SOURCE.screen) && !isScreenShareEnabled)}
            onClick={() => void toggle("screen")}
            className="hidden sm:flex"
          >
            <IScreenShare className="h-5 w-5" />
          </Control>
        )}
        <Control label={myHand ? "Turunkan tangan" : "Angkat tangan"} active={myHand} onClick={toggleHand}>
          <IHand className="h-5 w-5" />
        </Control>
        <div className="relative hidden sm:block">
          <Control label="Reaksi" active={menu === "react"} onClick={() => setMenu((m) => (m === "react" ? null : "react"))}>
            <ISmile className="h-5 w-5" />
          </Control>
          {menu === "react" && (
            <div className="absolute bottom-14 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-[#1c2028] p-1.5 shadow-2xl ring-1 ring-white/10">
              {REACTIONS.map((e) => (
                <button key={e} type="button" onClick={() => react(e)} className="h-10 w-10 rounded-full text-xl transition hover:scale-110 hover:bg-white/10">
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>
        {canLead && (
          <Control
            label={recordingOn ? "Hentikan rekaman" : recording.active ? "Menunggu persetujuan rekaman" : "Rekam rapat"}
            active={!!recording.active}
            tone={recordingOn ? "red" : undefined}
            onClick={() => {
              if (recordingOn) {
                if (confirm("Hentikan rekaman?")) void stopRecording();
              } else if (recording.active) {
                if (confirm("Batalkan permintaan rekaman?")) void recording.cancel();
              } else if (confirm("Minta persetujuan semua peserta untuk merekam rapat ini?")) {
                void recording.request();
              }
            }}
            className="hidden sm:flex"
          >
            <IRecord className="h-5 w-5" />
          </Control>
        )}
        <span className="mx-1 hidden h-8 w-px bg-white/10 sm:block" />
        <Control label="Chat" active={panel === "chat"} badge={unread} onClick={() => openPanel("chat")}>
          <IChat className="h-5 w-5" />
        </Control>
        <Control label="Peserta" active={panel === "people"} badge={canManage ? waiting.length + waitingGuests.length : 0} onClick={() => openPanel("people")}>
          <IUsers className="h-5 w-5" />
        </Control>
        <Control label="Notulen" active={panel === "notes"} onClick={() => openPanel("notes")} className="hidden sm:flex">
          <IList className="h-5 w-5" />
        </Control>
        <div className="relative">
          <Control label="Lainnya" active={menu === "more"} onClick={() => setMenu((m) => (m === "more" ? null : "more"))}>
            <IMore className="h-5 w-5" />
          </Control>
          {menu === "more" && (
            <Menu onClose={() => setMenu(null)} align="right">
              <div className="flex flex-wrap gap-1 p-2 sm:hidden">
                {REACTIONS.map((e) => (
                  <button key={e} type="button" onClick={() => react(e)} className="h-9 w-9 rounded-full text-lg hover:bg-white/10">
                    {e}
                  </button>
                ))}
              </div>
              {canShareScreen && (
                <MenuItem className="sm:hidden" onClick={() => void toggle("screen")} disabled={!allowed(SOURCE.screen) && !isScreenShareEnabled}>
                  <IScreenShare className="h-4 w-4" /> {isScreenShareEnabled ? "Berhenti berbagi layar" : "Bagikan layar"}
                </MenuItem>
              )}
              {canLead && (
                <MenuItem
                  className="sm:hidden"
                  onClick={() => {
                    if (recordingOn) void stopRecording();
                    else if (recording.active) void recording.cancel();
                    else void recording.request();
                  }}
                >
                  <IRecord className="h-4 w-4" /> {recordingOn ? "Hentikan rekaman" : recording.active ? "Batalkan permintaan rekaman" : "Rekam rapat"}
                </MenuItem>
              )}
              <MenuItem className="sm:hidden" onClick={() => openPanel("notes")}>
                <IList className="h-4 w-4" /> Notulen
              </MenuItem>
              <MenuItem onClick={() => setLayout((l) => (l === "grid" ? "speaker" : "grid"))}>
                {layout === "grid" ? <ILayoutSpeaker className="h-4 w-4" /> : <ILayoutGrid className="h-4 w-4" />}
                {layout === "grid" ? "Tampilan pembicara" : "Tampilan grid"}
              </MenuItem>
              <MenuItem onClick={() => setMenu("devices")}>
                <IGear className="h-4 w-4" /> Kamera, mikrofon & speaker
              </MenuItem>
              <MenuItem onClick={() => openPanel("info")}>
                <IVolume className="h-4 w-4" /> Info rapat
              </MenuItem>
              {canManage && hands.size > 0 && (
                <MenuItem
                  onClick={() => {
                    const ids = [...hands].filter((id) => id !== me.id);
                    if (ids.length) broadcast({ t: "lower" }, ids);
                    setHands(new Set());
                  }}
                >
                  <IHand className="h-4 w-4" /> Turunkan semua tangan
                </MenuItem>
              )}
            </Menu>
          )}
          {menu === "devices" && <Devices onClose={() => setMenu(null)} />}
        </div>
        <div className="relative">
          <button
            type="button"
            disabled={leaving}
            onClick={() => (canManage ? setLeaveMenu((v) => !v) : void leave())}
            className="flex h-12 items-center gap-2 rounded-full bg-red-500 px-5 text-sm font-bold text-white transition hover:bg-red-600 disabled:opacity-60"
          >
            <IPhoneOff className="h-5 w-5" />
            <span className="hidden sm:inline">{leaving ? "Keluar…" : "Keluar"}</span>
          </button>
          {leaveMenu && canManage && (
            <Menu onClose={() => setLeaveMenu(false)} align="end">
              <MenuItem onClick={() => void leave()}>Keluar dari rapat</MenuItem>
              <MenuItem onClick={() => void endForAll()} danger>
                Akhiri rapat untuk semua
              </MenuItem>
            </Menu>
          )}
        </div>
      </footer>

      {/* Toasts */}
      <div className="pointer-events-none fixed top-16 left-1/2 z-[88] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="pop-in rounded-2xl bg-[#1c2028]/95 px-4 py-2.5 text-center text-sm font-medium shadow-2xl ring-1 ring-white/10 backdrop-blur">
            {t.text}
          </div>
        ))}
      </div>

      {startMuted && <MutedHint />}

      {recording.active && recording.myAnswer === undefined && !recording.iRecord && (
        <ConsentModal
          live={recordingOn}
          requester={recording.active.requested_by ? names(recording.active.requested_by) : "Host"}
          onAnswer={async (accept) => {
            await recording.answer(accept);
            if (!accept && recordingOn) await leave();
          }}
        />
      )}
    </div>
  );
}

function MutedHint() {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOpen(false), 6000);
    return () => clearTimeout(t);
  }, []);
  if (!open) return null;
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[88] -translate-x-1/2 rounded-2xl bg-[#1c2028]/95 px-4 py-2.5 text-sm shadow-2xl ring-1 ring-white/10">
      Host mengatur mikrofon mati saat bergabung. Nyalakan saat ingin bicara.
    </div>
  );
}

function Banner({ tone, children }: { tone: "amber" | "brand" | "red"; children: ReactNode }) {
  const cls =
    tone === "amber"
      ? "bg-amber-400/10 text-amber-100 ring-amber-300/25"
      : tone === "red"
        ? "bg-red-500/10 text-red-100 ring-red-400/25"
        : "bg-brand-500/10 text-brand-100 ring-brand-400/25";
  return <div className={`rounded-2xl px-4 py-2 text-sm ring-1 ${cls}`}>{children}</div>;
}

function Control({
  label,
  onClick,
  children,
  off = false,
  active = false,
  disabled = false,
  tone,
  badge = 0,
  className = "",
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  off?: boolean;
  active?: boolean;
  disabled?: boolean;
  tone?: "red";
  badge?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
        off
          ? "bg-red-500/90 text-white hover:bg-red-500"
          : tone === "red"
            ? "bg-red-500/20 text-red-300 ring-1 ring-red-400/40"
            : active
              ? "bg-brand-500 text-white"
              : "bg-white/10 text-white hover:bg-white/20"
      } ${className}`}
    >
      {children}
      {badge > 0 && (
        <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#0b0d12]">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

/** align: center over the button; right = right-aligned on phones, centered from sm; end = always right-aligned. */
function Menu({ children, onClose, align = "center" }: { children: ReactNode; onClose: () => void; align?: "center" | "right" | "end" }) {
  return (
    <>
      <button type="button" aria-label="Tutup menu" className="fixed inset-0 z-[89] cursor-default" onClick={onClose} />
      <div
        className={`absolute bottom-14 z-[90] w-64 overflow-hidden rounded-2xl bg-[#1c2028] py-1 shadow-2xl ring-1 ring-white/10 ${
          align === "end" ? "right-0" : align === "right" ? "right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2" : "left-1/2 -translate-x-1/2"
        }`}
        onClick={onClose}
      >
        {children}
      </div>
    </>
  );
}

function MenuItem({
  onClick,
  children,
  danger = false,
  disabled = false,
  className = "",
}: {
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium transition hover:bg-white/10 disabled:opacity-40 ${
        danger ? "text-red-300" : "text-white/90"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function DeviceSelect({ kind, label }: { kind: MediaDeviceKind; label: string }) {
  const room = useRoomContext();
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind, room });
  if (devices.length === 0) return null;
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-white/60">{label}</span>
      <select
        value={activeDeviceId}
        onChange={(e) => void setActiveMediaDevice(e.target.value)}
        className="w-full rounded-xl bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 outline-none [&>option]:text-ink-900"
      >
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Devices({ onClose }: { onClose: () => void }) {
  return (
    <>
      <button type="button" aria-label="Tutup" className="fixed inset-0 z-[89] cursor-default" onClick={onClose} />
      <div className="absolute right-0 bottom-14 z-[90] w-[min(88vw,320px)] space-y-3 rounded-2xl bg-[#1c2028] p-4 shadow-2xl ring-1 ring-white/10">
        <p className="text-sm font-bold">Perangkat</p>
        <DeviceSelect kind="audioinput" label="Mikrofon" />
        <DeviceSelect kind="videoinput" label="Kamera" />
        <DeviceSelect kind="audiooutput" label="Speaker" />
      </div>
    </>
  );
}

function Info({ meeting, hostName }: { meeting: RoomMeeting; hostName: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-lg font-bold">{meeting.title}</p>
        <p className="mt-1 text-white/60">
          <MeetingTime m={meeting} />
        </p>
        <p className="mt-1 text-white/60">Host: {hostName}</p>
      </div>
      {meeting.agenda && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/50">Agenda</p>
          <p className="mt-1 whitespace-pre-line text-white/85">{meeting.agenda}</p>
        </div>
      )}
      <ul className="space-y-1 text-white/70">
        <li>Ruang tunggu: {meeting.waiting_room ? "aktif" : "tidak"}</li>
        <li>Berbagi layar: {meeting.screen_share === "hosts" ? "hanya host & co-host" : "semua peserta"}</li>
        <li>Chat peserta: {meeting.chat_enabled ? "aktif" : "mati"}</li>
        <li>Rapat {meeting.locked ? "dikunci" : "terbuka untuk undangan"}</li>
      </ul>
      <PanelButton
        onClick={() => {
          void navigator.clipboard.writeText(`${window.location.origin}/admin/meet/${meeting.id}/room`).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        <ICopy className="h-3.5 w-3.5" /> {copied ? "Tautan disalin" : "Salin tautan rapat"}
      </PanelButton>
      <p className="text-xs text-white/40">Hanya akun yang diundang yang bisa masuk. Rekaman hanya bisa dibuka Executive Lead dan akun yang diberi akses Executive Lead.</p>
    </div>
  );
}

function ConsentModal({ live, requester, onAnswer }: { live: boolean; requester: string; onAnswer: (accept: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const answer = (accept: boolean) => {
    setBusy(true);
    void onAnswer(accept).finally(() => setBusy(false));
  };
  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="pop-in w-full max-w-md rounded-[28px] bg-[#1c2028] p-6 text-center shadow-2xl ring-1 ring-white/10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/15 text-red-400">
          <IRecord className="h-7 w-7" />
        </span>
        <h2 className="mt-4 text-xl font-bold">{live ? "Rapat ini sedang direkam" : `${requester} ingin merekam rapat ini`}</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          Video, suara dan layar yang dibagikan akan terekam. Rekaman tersimpan di Meeting Storage dan hanya bisa dibuka Executive Lead serta akun yang
          diberi akses Executive Lead. Rekaman baru dimulai setelah semua peserta setuju.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" disabled={busy} onClick={() => answer(true)} className="btn-accent">
            Setuju direkam
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => answer(false)}
            className="rounded-full px-5 py-2.5 text-sm font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10"
          >
            {live ? "Tolak & keluar" : "Tidak setuju"}
          </button>
        </div>
      </div>
    </div>
  );
}
