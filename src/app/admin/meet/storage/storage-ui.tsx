"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IDownload, IPause, IPlay, ITrash, IUserPlus, IX } from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { PeoplePicker } from "@/components/portal/people-picker";
import { usePortal } from "@/components/portal/portal-context";
import { formatClock } from "@/lib/portal/meet";
import { deleteRecording, grantStorage } from "../actions";

export function HostName({ id }: { id: string | null }) {
  const { person } = usePortal();
  return <>{person(id)?.name ?? "Host"}</>;
}

/** Managing Director: who else may open Meeting Storage. */
export function StorageAccess({ granted }: { granted: string[] }) {
  const { person, people } = usePortal();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const founders = people.filter((p) => p.rank === "founder").map((p) => p.id);

  const run = (ids: string[], grant: boolean) =>
    startTransition(async () => {
      setError(null);
      for (const id of ids) {
        const res = await grantStorage(id, grant);
        if (res.error) {
          setError(res.error);
          break;
        }
      }
      setOpen(false);
      setPicked([]);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      {granted.length === 0 ? (
        <p className="text-sm text-silver-600">Belum ada akun lain yang diberi akses.</p>
      ) : (
        <ul className="space-y-1">
          {granted.map((id) => {
            const p = person(id);
            return (
              <li key={id} className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
                <Avatar person={p} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink-900">{p?.name ?? "Akun dihapus"}</span>
                  <span className="block truncate text-xs text-silver-500">{p?.position ?? p?.code ?? ""}</span>
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Cabut akses Meeting Storage dari ${p?.name ?? "akun ini"}?`)) run([id], false);
                  }}
                  title="Cabut akses"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-silver-500 hover:bg-red-50 hover:text-red-600"
                >
                  <IX className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary w-full justify-center">
        <IUserPlus className="h-4 w-4" />
        Beri akses
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Beri akses Meeting Storage"
        footer={
          <button type="button" disabled={pending || picked.length === 0} onClick={() => run(picked, true)} className="btn-accent">
            {pending ? "Menyimpan…" : `Beri akses${picked.length ? ` (${picked.length})` : ""}`}
          </button>
        }
      >
        <p className="mb-3 text-sm text-silver-600">Akun yang dipilih bisa memutar dan mengunduh semua rekaman rapat.</p>
        <PeoplePicker selected={picked} onChange={setPicked} exclude={[...granted, ...founders]} />
      </Modal>
    </div>
  );
}

export type PlayerSegment = { url: string; download: string; seconds: number; size: number };

/** Plays the recording's parts back to back as one timeline. */
export function RecordingPlayer({ segments, title }: { segments: PlayerSegment[]; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [index, setIndex] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const autoplay = useRef(false);
  const seekTo = useRef<number | null>(null);
  const offsets = segments.reduce<number[]>((acc, s, i) => [...acc, i === 0 ? 0 : acc[i - 1] + segments[i - 1].seconds], []);
  const total = segments.reduce((s, x) => s + x.seconds, 0);
  const position = (offsets[index] ?? 0) + time;

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.load();
  }, [index]);

  const go = (seconds: number) => {
    const t = Math.max(0, Math.min(seconds, total - 0.1));
    let i = offsets.findIndex((o, k) => t >= o && t < o + segments[k].seconds);
    if (i === -1) i = segments.length - 1;
    autoplay.current = playing;
    if (i === index && video.current) {
      video.current.currentTime = t - offsets[i];
    } else {
      seekTo.current = t - offsets[i];
      setIndex(i);
      setTime(t - offsets[i]);
    }
  };

  if (segments.length === 0) return <p className="rounded-[24px] bg-silver-50 p-8 text-center text-sm text-silver-600">Rekaman ini tidak punya file.</p>;

  return (
    <div className="overflow-hidden rounded-[28px] bg-ink-900 text-white shadow-xl">
      <div className="relative aspect-video bg-black">
        <video
          ref={video}
          src={segments[index].url}
          playsInline
          preload="auto"
          className="h-full w-full"
          onClick={() => (video.current?.paused ? void video.current.play() : video.current?.pause())}
          onLoadedMetadata={() => {
            const el = video.current;
            if (!el) return;
            if (seekTo.current !== null) {
              el.currentTime = seekTo.current;
              seekTo.current = null;
            }
            if (autoplay.current) void el.play().catch(() => undefined);
          }}
          onTimeUpdate={() => setTime(video.current?.currentTime ?? 0)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            if (index < segments.length - 1) {
              autoplay.current = true;
              setTime(0);
              setIndex(index + 1);
            } else setPlaying(false);
          }}
        />
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (video.current?.paused ? void video.current.play() : video.current?.pause())}
            aria-label={playing ? "Jeda" : "Putar"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink-900 transition hover:scale-105"
          >
            {playing ? <IPause className="h-5 w-5" /> : <IPlay className="h-5 w-5" />}
          </button>
          <span className="w-28 shrink-0 font-mono text-xs text-white/70">
            {formatClock(position * 1000)} / {formatClock(total * 1000)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(total, 1)}
            step={0.5}
            value={Math.min(position, total)}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="Posisi rekaman"
            className="h-1.5 flex-1 cursor-pointer accent-[#ff7401]"
          />
        </div>
        {segments.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {segments.map((s, i) => (
              <button
                key={s.url}
                type="button"
                onClick={() => go(offsets[i])}
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] ring-1 transition ${
                  i === index ? "bg-white text-ink-900 ring-white" : "text-white/70 ring-white/20 hover:bg-white/10"
                }`}
                title={`Bagian ${i + 1}`}
              >
                {formatClock(offsets[i] * 1000)}
              </button>
            ))}
          </div>
        )}
        <p className="sr-only">{title}</p>
      </div>
    </div>
  );
}

export function SegmentDownloads({ segments }: { segments: PlayerSegment[] }) {
  return (
    <ul className="space-y-1.5">
      {segments.map((s, i) => (
        <li key={s.download}>
          <a href={s.download} className="flex items-center gap-3 rounded-2xl px-3 py-2 text-sm ring-1 ring-silver-200 transition hover:bg-silver-50">
            <IDownload className="h-4 w-4 text-silver-500" />
            <span className="flex-1 font-semibold text-ink-900">Bagian {i + 1}</span>
            <span className="text-xs text-silver-500">{formatClock(s.seconds * 1000)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function DeleteRecording({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Hapus rekaman ini untuk selamanya? File tidak bisa dikembalikan.")) return;
          startTransition(async () => {
            const res = await deleteRecording(id);
            if (res.error) setError(res.error);
            else router.push("/admin/meet/storage");
          });
        }}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-60"
      >
        <ITrash className="h-4 w-4" />
        {pending ? "Menghapus…" : "Hapus rekaman"}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
