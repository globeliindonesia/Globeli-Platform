"use client";

import { useActionState } from "react";
import { reviewContactChange, type ReviewState } from "./actions";

export function ReviewForm({ id, kind, canReview }: { id: string; kind: "email" | "phone"; canReview: boolean }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewContactChange, {});
  if (!canReview) return <p className="text-xs text-silver-500">Hanya staf dengan izin kelola pelanggan yang bisa menyetujui.</p>;
  const what = kind === "email" ? "email" : "nomor HP";
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <button
        name="decision"
        value="approve"
        disabled={pending}
        onClick={(e) => {
          if (!confirm(`Setujui ganti ${what}? Data lama akan diganti.`)) e.preventDefault();
        }}
        className="btn-primary px-4 py-2 text-xs"
      >
        Setujui
      </button>
      <button
        name="decision"
        value="reject"
        disabled={pending}
        onClick={(e) => {
          if (!confirm(`Tolak pengajuan ganti ${what} ini?`)) e.preventDefault();
        }}
        className="btn-secondary px-4 py-2 text-xs"
      >
        Tolak
      </button>
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
