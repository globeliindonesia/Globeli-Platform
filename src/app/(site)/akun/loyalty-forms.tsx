"use client";

import { useActionState, useState } from "react";
import { IconCheck } from "@/components/site/icons";
import { WITHDRAWAL_METHODS } from "@/lib/loyalty-labels";
import { formatIDR } from "@/lib/money";
import { applyReferralCode, redeemReward, requestWithdrawal, type FormState } from "./loyalty-actions";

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

/** "Tukar" on a reward card; asks for the target number first when the reward is pulsa / paket data. */
export function RedeemForm({
  rewardId,
  cost,
  points,
  needsPhone,
  defaultPhone,
  available,
}: {
  rewardId: string;
  cost: number;
  points: number;
  needsPhone: boolean;
  defaultPhone: string;
  available: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(redeemReward, {});
  const [open, setOpen] = useState(false);
  const short = points < cost;

  if (state.ok) return <Feedback state={state} />;
  if (!available) return <p className="mt-4 text-sm font-semibold text-silver-500">Stok habis</p>;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!open && needsPhone) {
          e.preventDefault();
          setOpen(true);
        }
      }}
      className="mt-4"
    >
      <input type="hidden" name="reward_id" value={rewardId} />
      {needsPhone && open && (
        <label className="page-enter mb-3 block">
          <span className="label">Nomor HP tujuan (Indonesia)</span>
          <input name="target_phone" inputMode="tel" defaultValue={defaultPhone} required className="input" placeholder="0812 3456 7890" />
        </label>
      )}
      <button type="submit" disabled={pending || short} className={short ? "btn-secondary w-full justify-center" : "btn-primary w-full justify-center"}>
        {short ? `Kurang ${cost - points} poin` : pending ? "Memproses…" : needsPhone && !open ? "Tukar" : "Tukar sekarang"}
      </button>
      <Feedback state={state} />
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
