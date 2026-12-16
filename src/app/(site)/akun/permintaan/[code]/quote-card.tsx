"use client";

import { useActionState, useState } from "react";
import { formatIDR, parseIDR } from "@/lib/money";
import { acceptQuote, declineQuote, type FormState } from "../../loyalty-actions";

/** Quote waiting for the customer: accept (optionally paying part with wallet balance) or decline. */
export function QuoteDecision({ requestId, total, balance }: { requestId: string; total: number; balance: number }) {
  const [state, accept, accepting] = useActionState<FormState, FormData>(acceptQuote, {});
  const [declineState, decline, declining] = useActionState<FormState, FormData>(declineQuote, {});
  const maxWallet = Math.min(balance, total);
  const [useWallet, setUseWallet] = useState(maxWallet > 0);
  const [amount, setAmount] = useState(String(maxWallet));
  const walletAmount = useWallet ? Math.min(parseIDR(amount) ?? 0, maxWallet) : 0;
  const [confirmDecline, setConfirmDecline] = useState(false);

  return (
    <div className="space-y-4">
      <form action={accept} className="space-y-4">
        <input type="hidden" name="request_id" value={requestId} />
        {maxWallet > 0 && (
          <div className="rounded-2xl bg-silver-50 p-4 ring-1 ring-silver-200">
            <label className="flex items-center gap-3 text-sm font-semibold text-ink-900">
              <input type="checkbox" name="use_wallet" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} className="h-4 w-4 accent-[#f05a00]" />
              Pakai Saldo Borderlink (tersedia {formatIDR(balance)})
            </label>
            {useWallet && (
              <label className="mt-3 block">
                <span className="label">Jumlah saldo dipakai</span>
                <input name="wallet_amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" />
              </label>
            )}
          </div>
        )}
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-silver-600">Total penawaran</dt>
            <dd className="font-semibold text-ink-900">{formatIDR(total)}</dd>
          </div>
          {walletAmount > 0 && (
            <div className="flex justify-between">
              <dt className="text-silver-600">Saldo dipakai</dt>
              <dd className="font-semibold text-emerald-700">−{formatIDR(walletAmount)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-silver-200 pt-2 text-base">
            <dt className="font-semibold text-ink-900">Perlu ditransfer</dt>
            <dd className="font-display font-bold text-ink-900">{formatIDR(total - walletAmount)}</dd>
          </div>
        </dl>
        <button type="submit" disabled={accepting || declining} className="btn-accent w-full justify-center py-3">
          {accepting ? "Memproses…" : "Setujui penawaran"}
        </button>
        {state.error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{state.error}</p>}
      </form>
      <form action={decline}>
        <input type="hidden" name="request_id" value={requestId} />
        {confirmDecline ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-silver-600">Batalkan pesanan ini?</span>
            <button type="submit" disabled={declining} className="font-semibold text-red-600 hover:text-red-700">
              {declining ? "…" : "Ya, batalkan"}
            </button>
            <button type="button" onClick={() => setConfirmDecline(false)} className="font-semibold text-silver-600">
              Tidak
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDecline(true)} className="text-sm font-semibold text-silver-600 hover:text-ink-900">
            Tolak penawaran
          </button>
        )}
        {declineState.error && <p className="mt-2 text-sm text-red-600">{declineState.error}</p>}
      </form>
    </div>
  );
}
