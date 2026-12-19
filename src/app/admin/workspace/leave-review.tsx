"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { AttachmentGallery, parseAttachments } from "@/components/portal/media";
import { usePortal } from "@/components/portal/portal-context";
import { TimeAgo } from "@/components/portal/time";
import type { Json } from "@/types/database";
import { LEAVE_KIND, dateRange, daysInclusive, workError, type LeaveKind } from "@/lib/portal/work";

export type LeaveForReview = {
  id: string;
  user_id: string;
  kind: string;
  start_date: string;
  end_date: string;
  reason: string;
  attachments: Json;
  created_at: string;
};

/** A pending leave request with approve / reject (reject asks for a note). Used on the schedule page and in Persetujuan. */
export function LeaveReviewCard({ leave, department }: { leave: LeaveForReview; department?: string | null }) {
  const { supabase, person } = usePortal();
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = person(leave.user_id);
  const files = parseAttachments(leave.attachments);

  const review = async (approve: boolean) => {
    if (!approve && !note.trim()) return setError("Tulis alasan penolakan.");
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("portal_leave_review", { p_id: leave.id, p_approve: approve, p_note: note.trim() });
    setBusy(false);
    if (err) return setError(workError(err));
    router.refresh();
  };

  return (
    <article className="rounded-[20px] bg-white p-4 ring-1 ring-silver-200">
      <div className="flex items-start gap-3">
        <Avatar person={who} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink-900">
            {who?.name ?? "Pegawai"}
            {department && <span className="ml-1.5 font-normal text-silver-500">· {department}</span>}
          </p>
          <p className="mt-0.5 text-sm text-ink-800">
            <span className="font-semibold text-sky-700">{LEAVE_KIND[leave.kind as LeaveKind] ?? leave.kind}</span> · {dateRange(leave.start_date, leave.end_date)} ·{" "}
            {daysInclusive(leave.start_date, leave.end_date)} hari
          </p>
          <p className="mt-1.5 whitespace-pre-line text-sm text-silver-700">{leave.reason}</p>
          {files.length > 0 && (
            <div className="mt-2">
              <AttachmentGallery items={files} compact />
            </div>
          )}
          <p className="mt-1.5 text-xs text-silver-500">
            Diajukan <TimeAgo value={leave.created_at} />
          </p>
        </div>
      </div>
      {rejecting && (
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          className="input mt-3"
          placeholder="Alasan penolakan (dikirim ke pegawai)"
          autoFocus
        />
      )}
      {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {rejecting ? (
          <>
            <button type="button" onClick={() => setRejecting(false)} className="btn-secondary px-4 py-2 text-sm">
              Batal
            </button>
            <button type="button" disabled={busy} onClick={() => void review(false)} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
              Tolak izin
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => setRejecting(true)} className="btn-secondary px-4 py-2 text-sm">
              Tolak
            </button>
            <button type="button" disabled={busy} onClick={() => void review(true)} className="btn-primary px-4 py-2 text-sm">
              Setujui
            </button>
          </>
        )}
      </div>
    </article>
  );
}
