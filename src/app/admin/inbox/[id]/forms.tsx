"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { Inquiry } from "@/types/database";
import { INQUIRY_STATUSES, INQUIRY_STATUS_LABELS } from "../labels";
import { replyInquiry, updateInquiryStatus, type ReplyState } from "./actions";

export function ReplyForm({ inquiry }: { inquiry: Pick<Inquiry, "id" | "contact" | "contact_channel"> }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(replyInquiry, {});
  const [channel, setChannel] = useState<"email" | "whatsapp" | "note">(inquiry.contact_channel);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  const options = [
    inquiry.contact_channel === "email"
      ? { key: "email" as const, label: "Kirim email" }
      : { key: "whatsapp" as const, label: "Balas di WhatsApp" },
    { key: "note" as const, label: "Catatan internal" },
  ];

  return (
    <form
      ref={form}
      action={action}
      onSubmit={(e) => {
        // WhatsApp: open the chat with the text now (popup must come from the click), then log it.
        if (channel !== "whatsapp") return;
        const body = new FormData(e.currentTarget).get("body");
        if (typeof body !== "string" || !body.trim()) return;
        window.open(`https://wa.me/${inquiry.contact.replace(/\D/g, "")}?text=${encodeURIComponent(body.trim())}`, "_blank", "noopener");
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={inquiry.id} />
      <input type="hidden" name="channel" value={channel} />
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => setChannel(o.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              channel === o.key ? "bg-ink-900 text-white" : "bg-white text-ink-700 ring-1 ring-silver-200 hover:bg-silver-100"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <textarea
        name="body"
        required
        rows={5}
        maxLength={4000}
        placeholder={channel === "note" ? "Catatan untuk tim (tidak dikirim ke pengunjung)…" : "Tulis balasan…"}
        className="input resize-y"
      />
      <p className="hint">
        {channel === "email" && `Dikirim ke ${inquiry.contact} dan tersimpan di riwayat.`}
        {channel === "whatsapp" && "WhatsApp terbuka di tab baru dengan teks ini; kirim dari sana. Balasan tersimpan di riwayat."}
        {channel === "note" && "Hanya terlihat oleh tim."}
      </p>
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm font-medium text-emerald-700">Tersimpan.</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Menyimpan…" : channel === "email" ? "Kirim email" : channel === "whatsapp" ? "Buka WhatsApp & simpan" : "Simpan catatan"}
      </button>
    </form>
  );
}

export function InquiryStatusForm({ inquiry }: { inquiry: Pick<Inquiry, "id" | "status" | "staff_notes"> }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(updateInquiryStatus, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={inquiry.id} />
      <label className="block">
        <span className="label">Status</span>
        <select name="status" defaultValue={inquiry.status} className="input">
          {INQUIRY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {INQUIRY_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">Catatan tim</span>
        <textarea name="staff_notes" rows={3} maxLength={2000} defaultValue={inquiry.staff_notes ?? ""} className="input resize-y" />
      </label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm font-medium text-emerald-700">Tersimpan.</p>}
      <button type="submit" disabled={pending} className="btn-secondary">
        {pending ? "Menyimpan…" : "Simpan status"}
      </button>
    </form>
  );
}
