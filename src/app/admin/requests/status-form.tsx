"use client";

import { useActionState } from "react";
import { REQUEST_STATUS_LABELS, REQUEST_STATUSES } from "@/lib/requests";
import type { RequestStatus } from "@/types/database";
import { updateRequestStatus, type StatusFormState } from "./actions";

export function StatusForm({
  id,
  status,
  staffNotes,
}: {
  id: string;
  status: RequestStatus;
  staffNotes: string | null;
}) {
  const [state, formAction, pending] = useActionState<StatusFormState, FormData>(updateRequestStatus, {});

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="label">Status</span>
        <select name="status" defaultValue={status} className="input">
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {REQUEST_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">Catatan internal</span>
        <textarea name="staff_notes" defaultValue={staffNotes ?? ""} className="input min-h-[72px]" maxLength={2000} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        {state.ok && <span className="text-sm text-emerald-700">Tersimpan.</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
