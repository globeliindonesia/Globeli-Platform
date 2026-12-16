"use client";

import { useActionState, useState } from "react";
import { IconCheck } from "@/components/site/icons";
import { WITHDRAWAL_METHODS } from "@/lib/loyalty-labels";
import { formatIDR, formatNumber, parseIDR } from "@/lib/money";
import {
  applyReferralCode,
  cancelTopup,
  convertPoints,
  requestTopup,
  requestWithdrawal,
  type FormState,
} from "./loyalty-actions";

function Feedback({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <p role="status" className="page-enter mt-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
        <IconCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} />
        {state.message}
      </p>
    );
  }
  return null;
}

/** Points → saldo. Shown once the customer has at least the minimum. */
export function ConvertForm({ points, min, value }: { points: number; min: number; value: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(convertPoints, {});
  const [amount, setAmount] = useState(String(points));
  const n = Number(amount.replace(/[^\d]/g, "") || "0");
  const valid = n >= min && n <= points;
  if (state.ok) return <Feedback state={state} />;
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="label">Jumlah poin</span>
        <div className="flex gap-2">
          <input
            name="points"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input"
            aria-describedby="convert-hint"
          />
          <button type="button" onClick={() => setAmount(String(points))} className="btn-secondary shrink-0 px-4">
            Semua
          </button>
        </div>
        <span id="convert-hint" className="hint block">
          Minimal {formatNumber(min)} poin. {valid ? `Anda dapat ${formatIDR(n * value)} saldo.` : `Maksimal ${formatNumber(points)} poin.`}
        </span>
      </label>
      <button type="submit" disabled={pending || !valid} className="btn-primary w-full justify-center py-3">
        {pending ? "Memproses…" : valid ? `Tukar ${formatNumber(n)} poin jadi ${formatIDR(n * value)}` : "Tukar ke saldo"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** New top-up request: amount → code to write in the transfer note. */
export function TopupForm({ min, max }: { min: number; max: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestTopup, {});
  const [amount, setAmount] = useState("");
  const presets = [50_000, 100_000, 250_000, 500_000].filter((v) => v >= min && v <= max);
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {presets.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setAmount(formatNumber(v))}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${
              parseIDR(amount) === v ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-700 ring-silver-300 hover:ring-ink-900"
            }`}
          >
            {formatIDR(v)}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">Jumlah top up</span>
        <input name="amount" inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} className="input" placeholder="100.000" />
        <span className="hint block">
          Minimal {formatIDR(min)}, maksimal {formatIDR(max)} per top up.
        </span>
      </label>
      <button type="submit" disabled={pending} className="btn-accent w-full justify-center py-3">
        {pending ? "Membuat…" : "Buat kode top up"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function CancelTopupButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(cancelTopup, {});
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="text-xs font-semibold text-silver-600 hover:text-red-600">
        {pending ? "…" : "Batalkan"}
      </button>
      {state.error && <span className="ml-2 text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

/** Referral code with copy + share buttons. */
export function ReferralShare({ code, link, message }: { code: string; link: string; message: string }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const copy = async (value: string, what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard blocked: the value stays visible to copy by hand */
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink-900 px-5 py-4 text-white">
        <span className="font-mono text-xl font-bold tracking-[0.14em] sm:text-2xl sm:tracking-[0.18em]">{code}</span>
        <button
          type="button"
          onClick={() => copy(code, "code")}
          className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/20"
        >
          {copied === "code" ? "Tersalin ✓" : "Salin kode"}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-accent justify-center"
        >
          Bagikan ke WhatsApp
        </a>
        <button type="button" onClick={() => copy(link, "link")} className="btn-secondary justify-center">
          {copied === "link" ? "Link tersalin ✓" : "Salin link undangan"}
        </button>
      </div>
      <p className="break-all text-xs text-silver-500">{link}</p>
    </div>
  );
}

export function ApplyCodeForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(applyReferralCode, {});
  if (state.ok) return <Feedback state={state} />;
  return (
    <form action={action}>
      <div className="flex gap-2">
        <input name="code" required maxLength={12} autoCapitalize="characters" className="input font-mono uppercase" placeholder="BL7KQ2XM" />
        <button type="submit" disabled={pending} className="btn-primary shrink-0">
          {pending ? "…" : "Pakai"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function WithdrawForm({ max, min, defaultName }: { max: number; min: number; defaultName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestWithdrawal, {});
  const [method, setMethod] = useState<keyof typeof WITHDRAWAL_METHODS>("bank");
  if (state.ok) return <Feedback state={state} />;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="method" value={method} />
      <div role="radiogroup" aria-label="Tujuan pencairan" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-silver-100 p-1.5">
        {(Object.keys(WITHDRAWAL_METHODS) as (keyof typeof WITHDRAWAL_METHODS)[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={method === m}
            onClick={() => setMethod(m)}
            className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${method === m ? "bg-white text-ink-900 shadow-sm" : "text-silver-600 hover:text-ink-900"}`}
          >
            {WITHDRAWAL_METHODS[m]}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">Jumlah</span>
        <input name="amount" inputMode="numeric" required defaultValue={String(max)} className="input" />
        <span className="hint block">
          Minimal {formatIDR(min)}, maksimal {formatIDR(max)}.
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{method === "bank" ? "Nama bank" : "E-wallet"}</span>
          <input name="provider" required maxLength={60} className="input" placeholder={method === "bank" ? "BCA, BRI, Mandiri…" : "GoPay, OVO, DANA…"} />
        </label>
        <label className="block">
          <span className="label">{method === "bank" ? "Nomor rekening" : "Nomor akun"}</span>
          <input name="account_number" inputMode="numeric" required maxLength={40} className="input" />
        </label>
      </div>
      <label className="block">
        <span className="label">Nama pemilik</span>
        <input name="account_name" required maxLength={120} defaultValue={defaultName} className="input" />
      </label>
      <button type="submit" disabled={pending} className="btn-accent w-full justify-center py-3">
        {pending ? "Mengirim…" : "Ajukan pencairan"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
