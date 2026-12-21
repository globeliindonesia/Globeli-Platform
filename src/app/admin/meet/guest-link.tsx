"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ICheck, ICopy, ILink, IUndo, IX } from "@/components/portal/icons";
import { TimeAgo } from "@/components/portal/time";
import { useMounted } from "@/components/portal/use-mounted";
import { GUEST_STATUS_LABELS, type MeetingStatus } from "@/lib/portal/meet";
import { admitGuests, removeGuest, setGuestLink } from "./actions";

export type GuestRow = { id: string; name: string; email: string | null; status: string; created_at: string; joined_at: string | null };

const STATUS_STYLE: Record<string, string> = {
  waiting: "bg-amber-50 text-amber-800 ring-amber-200",
  admitted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  denied: "bg-red-50 text-red-700 ring-red-200",
  removed: "bg-red-50 text-red-700 ring-red-200",
  left: "bg-silver-50 text-silver-600 ring-silver-200",
};

/**
 * Guest link of a Public Meeting (hosts, co-hosts and the Executive Lead): people outside the company, e.g. a job
 * candidate, open it, fill in their name and wait until someone here admits them.
 */
export function GuestLinkPanel({ meetingId, token, status, guests }: { meetingId: string; token: string | null; status: MeetingStatus; guests: GuestRow[] }) {
  const router = useRouter();
  const mounted = useMounted();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const open = status === "approved" || status === "live";
  const url = token && mounted ? `${window.location.origin}/meet/${token}` : null;

  const run = (fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      router.refresh();
    });

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Tidak bisa menyalin. Salin link secara manual.");
    }
  };

  return (
    <div className={`space-y-4 ${pending ? "opacity-70" : ""}`}>
      {!open && !token && (
        <p className="text-sm text-silver-600">
          {status === "pending" ? "Link tamu bisa dibuat setelah rapat disetujui Executive Lead." : "Rapat ini sudah selesai atau dibatalkan."}
        </p>
      )}
      {open && !token && (
        <div className="space-y-3">
          <p className="text-sm text-silver-600">
            Untuk interview atau tamu dari luar perusahaan. Tamu tidak perlu akun: mereka membuka link, mengisi nama, lalu menunggu sampai Anda
            izinkan masuk.
          </p>
          <button type="button" onClick={() => run(() => setGuestLink(meetingId, "enable"))} disabled={pending} className="btn-accent !py-2.5 text-sm">
            <ILink className="h-4 w-4" /> Buat link tamu
          </button>
        </div>
      )}
      {token && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-2xl bg-silver-50 p-2 pl-4 ring-1 ring-silver-200">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-800">{url ?? "…"}</span>
            <button type="button" onClick={copy} disabled={!url} className="btn-primary !px-3 !py-2 text-xs">
              {copied ? <ICheck className="h-4 w-4" /> : <ICopy className="h-4 w-4" />}
              {copied ? "Tersalin" : "Salin"}
            </button>
          </div>
          <p className="text-xs text-silver-500">
            Siapa pun yang memegang link ini bisa meminta masuk, tapi hanya bisa bergabung setelah diizinkan host, co-host atau Executive Lead.
            Tamu hanya bisa menyalakan kamera dan mikrofon.
          </p>
          <div className="flex flex-wrap gap-2">
            {open && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (confirm("Buat link baru? Link lama langsung tidak berlaku.")) run(() => setGuestLink(meetingId, "rotate"));
                }}
                className="btn-secondary !py-2 text-xs"
              >
                <IUndo className="h-3.5 w-3.5" /> Ganti link
              </button>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (confirm("Matikan link tamu? Tamu yang masih menunggu akan ditolak.")) run(() => setGuestLink(meetingId, "disable"));
              }}
              className="btn-secondary !py-2 text-xs !text-red-700"
            >
              <IX className="h-3.5 w-3.5" /> Matikan link
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm font-medium text-red-700">{error}</p>}

      {guests.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Tamu ({guests.length})</h3>
          <ul className="space-y-2">
            {guests.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-silver-200">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink-900">{g.name}</p>
                  <p className="truncate text-xs text-silver-500">
                    {g.email ? `${g.email} · ` : ""}meminta masuk <TimeAgo value={g.created_at} />
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${STATUS_STYLE[g.status] ?? STATUS_STYLE.left}`}>
                  {GUEST_STATUS_LABELS[g.status] ?? g.status}
                </span>
                {open && g.status === "waiting" && (
                  <>
                    <button type="button" disabled={pending} onClick={() => run(() => admitGuests(meetingId, [g.id], true))} className="btn-accent !px-3 !py-1.5 text-xs">
                      Izinkan
                    </button>
                    <button type="button" disabled={pending} onClick={() => run(() => admitGuests(meetingId, [g.id], false))} className="btn-secondary !px-3 !py-1.5 text-xs">
                      Tolak
                    </button>
                  </>
                )}
                {open && g.status === "admitted" && (
                  <button type="button" disabled={pending} onClick={() => run(() => removeGuest(meetingId, g.id))} className="btn-secondary !px-3 !py-1.5 text-xs !text-red-700">
                    Keluarkan
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
