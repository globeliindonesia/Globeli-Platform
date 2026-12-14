"use client";

import { useActionState } from "react";
import { reviewEmailChange, type ReviewState } from "./actions";

export function ReviewForm({ id, canReview }: { id: string; canReview: boolean }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewEmailChange, {});
  if (!canReview) return <p className="text-xs text-silver-500">Hanya admin yang bisa menyetujui.</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button name="decision" value="approve" disabled={pending} className="btn-primary px-4 py-2 text-xs">
        Setujui
      </button>
      <button
        name="decision"
        value="reject"
        disabled={pending}
        onClick={(e) => {
          if (!confirm("Tolak pengajuan ganti email ini?")) e.preventDefault();
        }}
        className="btn-secondary px-4 py-2 text-xs"
      >
        Tolak
      </button>
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
