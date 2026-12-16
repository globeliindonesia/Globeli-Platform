"use client";

import { useActionState, useState } from "react";
import { formatIDR, parseIDR } from "@/lib/money";
import { recordPayment, saveQuote, type QuoteState } from "./actions";

function Feedback({ state }: { state: QuoteState }) {
  if (state.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state.ok) return <span className="text-sm text-emerald-700">{state.message ?? "Tersimpan."}</span>;
  return null;
}

/** All-in quote: total in rupiah + validity in days. Saving sets the status to "Penawaran dikirim". */
export function QuoteForm({ id, total, hasEmail, isGuest }: { id: string; total: number | null; hasEmail: boolean; isGuest: boolean }) {
  const [state, formAction, pending] = useActionState<QuoteState, FormData>(saveQuote, {});
  const [raw, setRaw] = useState(total ? String(total) : "");
  const parsed = parseIDR(raw);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <label className="block">
          <span className="label">Total all-in (Rp)</span>
          <input
            name="total"
            inputMode="numeric"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="1500000"
            className="input font-mono"
            required
          />
          <span className="hint">{parsed ? formatIDR(parsed) : "Harga barang + jasa + ongkir, dalam rupiah."}</span>
        </label>
        <label className="block">
          <span className="label">Berlaku (hari)</span>
          <input name="valid_days" type="number" min={0} max={60} defaultValue={3} className="input" />
          <span className="hint">0 = tanpa batas</span>
        </label>
      </div>
      {hasEmail && (
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" name="notify" defaultChecked className="size-4 accent-brand-600" />
          Kirim email penawaran ke pelanggan
        </label>
      )}
      {isGuest && (
        <p className="text-xs leading-relaxed text-silver-600">
          Pesanan tamu: pelanggan menyetujui lewat WhatsApp/email. Setelah setuju, ubah status ke &quot;Disetujui&quot; atau langsung catat
          pembayarannya.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-accent">
          {pending ? "Menyimpan…" : total ? "Perbarui penawaran" : "Kirim penawaran"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Records the transfer received; sets the status to "Lunas". */
export function PaymentForm({ id, due }: { id: string; due: number }) {
  const [state, formAction, pending] = useActionState<QuoteState, FormData>(recordPayment, {});
  const [raw, setRaw] = useState(String(due));
  const parsed = parseIDR(raw);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="label">Jumlah diterima (Rp)</span>
        <input name="amount" inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} className="input font-mono" required />
        <span className="hint">
          {parsed !== null ? formatIDR(parsed) : "Isi angka"}
          {parsed !== null && parsed !== due && ` · tagihan ${formatIDR(due)}`}
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Tandai lunas"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
