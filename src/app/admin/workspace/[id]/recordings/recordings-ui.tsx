"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IDownload, IPlay, IShield, ITrash, IX } from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { usePortal } from "@/components/portal/portal-context";
import { useTimeZone } from "@/components/portal/time";
import { formatHM } from "@/lib/date-format";
import { formatBytes } from "@/lib/portal/shared";
import { WORK_RECORDINGS_BUCKET, durationLabel, workError } from "@/lib/portal/work";

export type RecordingFile = { id: string; path: string; started_at: string; seconds: number; size_bytes: number; mime: string; expires_at: string };

/** Executive Lead: removes files past the 30-day limit from storage, then their rows (runs once when the page opens). */
export function PurgeExpired() {
  const { supabase } = usePortal();
  const router = useRouter();
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void (async () => {
      let removed = 0;
      for (let round = 0; round < 5; round++) {
        const { data } = await supabase.rpc("portal_work_recordings_expired", { p_limit: 200 });
        if (!data || data.length === 0) break;
        const { error } = await supabase.storage.from(WORK_RECORDINGS_BUCKET).remove(data.map((r) => r.path));
        if (error) break;
        await supabase.rpc("portal_work_recordings_forget", { p_ids: data.map((r) => r.id) });
        removed += data.length;
        if (data.length < 200) break;
      }
      if (removed > 0) router.refresh();
    })();
  }, [supabase, router]);
  return null;
}

async function signedUrl(supabase: ReturnType<typeof usePortal>["supabase"], path: string, download?: string): Promise<string | null> {
  const { data } = await supabase.storage.from(WORK_RECORDINGS_BUCKET).createSignedUrl(path, 3600, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}

/** One person's files of one session: play them in order, download each, delete (Executive Lead). */
export function PersonRecordings({ userId, files, canDelete, sessionLabel }: { userId: string; files: RecordingFile[]; canDelete: boolean; sessionLabel: string }) {
  const { supabase, person } = usePortal();
  const tz = useTimeZone();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = person(userId);
  const total = files.reduce((s, f) => s + f.seconds, 0);
  const size = files.reduce((s, f) => s + f.size_bytes, 0);
  const first = files[0];
  const last = files[files.length - 1];

  const remove = async () => {
    if (!confirm(`Hapus ${files.length} file rekaman ${who?.name ?? "pegawai ini"} di sesi ini? Tidak bisa dibatalkan.`)) return;
    setBusy(true);
    const { error } = await supabase.storage.from(WORK_RECORDINGS_BUCKET).remove(files.map((f) => f.path));
    if (error) {
      setBusy(false);
      return alert("Gagal menghapus file. Coba lagi.");
    }
    const { error: err } = await supabase.rpc("portal_work_recordings_forget", { p_ids: files.map((f) => f.id) });
    setBusy(false);
    if (err) return alert(workError(err));
    router.refresh();
  };

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <Avatar person={who} size="sm" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-ink-900">{who?.name ?? "Pegawai"}</span>
        <span className="block text-xs text-silver-500">
          {formatHM(first.started_at, tz)}-{formatHM(new Date(new Date(last.started_at).getTime() + last.seconds * 1000), tz)} · {durationLabel(total)} · {files.length} file ·{" "}
          {formatBytes(size)}
        </span>
      </span>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-800">
        <IPlay className="h-3.5 w-3.5" />
        Putar
      </button>
      {canDelete && (
        <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-full p-1.5 text-silver-500 hover:bg-red-50 hover:text-red-600" aria-label="Hapus rekaman" title="Hapus rekaman">
          <ITrash className="h-4 w-4" />
        </button>
      )}
      {open && <Player files={files} title={`${who?.name ?? "Pegawai"} · ${sessionLabel}`} onClose={() => setOpen(false)} />}
    </li>
  );
}

function Player({ files, title, onClose }: { files: RecordingFile[]; title: string; onClose: () => void }) {
  const { supabase } = usePortal();
  const tz = useTimeZone();
  const [index, setIndex] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const file = files[index];

  useEffect(() => {
    let active = true;
    void signedUrl(supabase, file.path).then((u) => {
      if (!active) return;
      setUrl(u);
      setFailed(!u);
    });
    return () => {
      active = false;
    };
  }, [supabase, file.path]);

  const download = async (f: RecordingFile, n: number) => {
    const ext = f.mime === "video/mp4" ? "mp4" : "webm";
    const u = await signedUrl(supabase, f.path, `rekaman-${f.started_at.slice(0, 10)}-${n + 1}.${ext}`);
    if (u) window.location.assign(u);
  };

  return (
    <Modal open onClose={onClose} title={title} size="lg">
      <div className="space-y-3 p-5">
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
          {url && !failed ? (
            <video
              key={url}
              src={url}
              controls
              autoPlay
              playsInline
              className="h-full w-full"
              onEnded={() => {
                if (index < files.length - 1) {
                  setUrl(null);
                  setIndex(index + 1);
                }
              }}
              onError={() => setFailed(true)}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/70">{failed ? "File tidak bisa diputar di browser ini. Coba unduh." : "Memuat…"}</div>
          )}
        </div>
        <p className="text-xs text-silver-500">File diputar berurutan. Setiap file sekitar 5 menit.</p>
        <ol className="max-h-56 space-y-1 overflow-y-auto" data-lenis-prevent>
          {files.map((f, i) => (
            <li key={f.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${i === index ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-silver-50"}`}>
              <button
                type="button"
                onClick={() => {
                  setUrl(null);
                  setFailed(false);
                  setIndex(i);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <IPlay className="h-3.5 w-3.5 shrink-0 text-silver-500" />
                <span className="font-mono tabular-nums">{formatHM(f.started_at, tz)}</span>
                <span className="text-silver-500">· {durationLabel(f.seconds)}</span>
              </button>
              <button type="button" onClick={() => void download(f, i)} className="rounded-full p-1.5 text-silver-500 hover:bg-white hover:text-ink-900" aria-label="Unduh" title="Unduh">
                <IDownload className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}

/** Executive Lead: who else may watch work recordings. */
export function RecordingAccess({ granted, candidates }: { granted: string[]; candidates: string[] }) {
  const { supabase, person } = usePortal();
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const grant = async (userId: string, on: boolean) => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("portal_work_recording_grant", { p_user: userId, p_grant: on });
    setBusy(false);
    if (err) return setError(workError(err));
    setPick("");
    router.refresh();
  };
  return (
    <section className="card-float rounded-[24px] p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-bold text-ink-900">
        <IShield className="h-4 w-4 text-brand-600" />
        Akses rekaman
      </h2>
      <p className="mt-1 text-sm text-silver-600">Hanya Anda yang bisa membuka rekaman kerja. Izinkan pegawai tertentu bila perlu; mereka tidak bisa menghapus.</p>
      {granted.length > 0 && (
        <ul className="mt-3 space-y-2">
          {granted.map((id) => (
            <li key={id} className="flex items-center gap-2.5 text-sm">
              <Avatar person={person(id)} size="xs" />
              <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{person(id)?.name ?? "?"}</span>
              <button type="button" disabled={busy} onClick={() => void grant(id, false)} className="inline-flex items-center gap-1 text-xs font-semibold text-silver-600 hover:text-red-600">
                <IX className="h-3.5 w-3.5" />
                Cabut
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="input min-w-0 flex-1 py-2 text-sm">
          <option value="">Pilih pegawai…</option>
          {candidates
            .filter((id) => !granted.includes(id))
            .map((id) => (
              <option key={id} value={id}>
                {person(id)?.name ?? id}
              </option>
            ))}
        </select>
        <button type="button" disabled={!pick || busy} onClick={() => void grant(pick, true)} className="btn-primary px-4 py-2 text-sm">
          Izinkan
        </button>
      </div>
      {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
    </section>
  );
}
