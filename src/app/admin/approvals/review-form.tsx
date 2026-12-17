"use client";

import { useState } from "react";
import { Feedback, useFormAction } from "@/components/portal/form-ui";
import { ICheck, IX } from "@/components/portal/icons";
import { reviewProfileChange } from "../profile/actions";

export function ReviewForm({ id, name }: { id: string; name: string }) {
  const { state, pending, run } = useFormAction(reviewProfileChange);
  const [note, setNote] = useState("");
  const submit = (decision: "approve" | "reject") => {
    if (decision === "reject" && !note.trim() && !confirm(`Tolak pengajuan ${name} tanpa catatan?`)) return;
    const fd = new FormData();
    fd.set("id", id);
    fd.set("decision", decision);
    fd.set("note", note);
    run(fd);
  };
  if (state.ok) return <Feedback state={state} />;
  return (
    <div className="space-y-3">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        className="input"
        placeholder="Catatan untuk pegawai (opsional)"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => submit("approve")} className="btn-primary">
          <ICheck className="h-4 w-4" />
          Setujui
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => submit("reject")}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
        >
          <IX className="h-4 w-4" />
          Tolak
        </button>
        <Feedback state={state} />
      </div>
    </div>
  );
}
