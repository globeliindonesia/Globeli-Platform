"use client";

import { VideoTrack, isTrackReference, useConnectionQualityIndicator, useIsMuted, useIsSpeaking, type TrackReferenceOrPlaceholder } from "@livekit/components-react";
import { ConnectionQuality, Track, type Participant } from "livekit-client";
import { Avatar } from "@/components/portal/avatar";
import { IHand, IMicOff, IPin, IScreenShare, ISignal } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { MEETING_ROLE_LABELS, parseMeta } from "@/lib/portal/meet";

export function participantName(p: Participant, fallback?: string | null) {
  return p.name || fallback || "Peserta";
}

function Quality({ participant }: { participant: Participant }) {
  const { quality } = useConnectionQualityIndicator({ participant });
  if (quality === ConnectionQuality.Excellent || quality === ConnectionQuality.Unknown) return null;
  const poor = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
  return (
    <span
      title={poor ? "Koneksi buruk" : "Koneksi sedang"}
      className={`flex h-6 w-6 items-center justify-center rounded-full bg-black/50 ${poor ? "text-red-400" : "text-amber-300"}`}
    >
      <ISignal className="h-3.5 w-3.5" />
    </span>
  );
}

/** One person (camera or avatar) or one shared screen. */
export function Tile({
  trackRef,
  hand = false,
  pinned = false,
  onPin,
  compact = false,
  className = "",
}: {
  trackRef: TrackReferenceOrPlaceholder;
  hand?: boolean;
  pinned?: boolean;
  onPin?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const { person } = usePortal();
  const participant = trackRef.participant;
  const screen = trackRef.source === Track.Source.ScreenShare;
  const speaking = useIsSpeaking(participant);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone, publication: participant.getTrackPublication(Track.Source.Microphone) });
  const videoOn = isTrackReference(trackRef) && !trackRef.publication.isMuted && (trackRef.publication.isSubscribed || participant.isLocal);
  const p = person(participant.identity);
  const name = participantName(participant, p?.name);
  const meta = parseMeta(participant.metadata);

  return (
    <div
      className={`group relative isolate overflow-hidden rounded-2xl bg-[#1c2028] ring-2 transition ${
        speaking && !screen ? "ring-brand-400" : "ring-transparent"
      } ${className}`}
    >
      {videoOn && isTrackReference(trackRef) ? (
        <VideoTrack
          trackRef={trackRef}
          data-meet-identity={participant.identity}
          data-meet-source={trackRef.source}
          className={`h-full w-full ${screen ? "object-contain" : "object-cover"} ${participant.isLocal && !screen ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Avatar person={{ id: participant.identity, name, avatar: p?.avatar ?? null }} size={compact ? "md" : "xl"} />
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/60 to-transparent p-2">
        <span className="flex min-w-0 items-center gap-1.5 rounded-lg bg-black/45 px-2 py-1 text-xs font-semibold">
          {screen && <IScreenShare className="h-3.5 w-3.5 shrink-0 text-brand-300" />}
          {!screen && micMuted && <IMicOff className="h-3.5 w-3.5 shrink-0 text-red-400" />}
          <span className="truncate">
            {screen ? `${name} berbagi layar` : participant.isLocal ? `${name} (Anda)` : name}
          </span>
          {!screen && meta.guest && !compact && <span className="shrink-0 rounded bg-sky-400/25 px-1 text-[10px] text-sky-100">Tamu</span>}
          {!screen && meta.role !== "participant" && !compact && (
            <span className="shrink-0 rounded bg-brand-500/25 px-1 text-[10px] text-brand-200">{MEETING_ROLE_LABELS[meta.role]}</span>
          )}
        </span>
        {!screen && <Quality participant={participant} />}
      </div>

      {hand && !screen && (
        <span className="absolute top-2 left-2 flex h-8 w-8 animate-bounce items-center justify-center rounded-full bg-amber-400 text-ink-900 shadow-lg" title="Angkat tangan">
          <IHand className="h-4 w-4" />
        </span>
      )}
      {onPin && (
        <button
          type="button"
          onClick={onPin}
          title={pinned ? "Lepas sematan" : "Sematkan"}
          className={`absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 ${
            pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          <IPin className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
