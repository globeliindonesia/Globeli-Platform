"use client";

import { useActionState, useState } from "react";
import { formatIDR, formatNumber, parseIDR } from "@/lib/money";
import { acceptQuote, declineQuote, type FormState } from "../../loyalty-actions";

const digits = (v: string) => Number(v.replace(/[^\d]/g, "") || "0");

/**
 * Quote waiting for the customer: accept (optionally using points as a discount and saldo) or decline.
 * The database caps both amounts again; a quote fully covered by points + saldo becomes "Lunas" at once.
 */
export function QuoteDecision({
  requestId,
  total,
  balance,
  points,
  pointValue,
}: {
  requestId: string;
  total: number;
  balance: number;
  points: number;
  pointValue: number;
}) {
  const [state, accept, accepting] = useActionState<FormState, FormData>(acceptQuote, {});
  const [declineState, decline, declining] = useActionState<FormState, FormData>(declineQuote, {});
  const [confirmDecline, setConfirmDecline] = useState(false);

  // Points first (discount), then saldo for the rest.
  const maxPoints = Math.max(0, Math.min(points, Math.floor(total / pointValue)));
  const [usePoints, setUsePoints] = useState(maxPoints > 0);
  const [pointsInput, setPointsInput] = useState(String(maxPoints));
  const pointsUsed = usePoints ? Math.min(digits(pointsInput), maxPoints) : 0;
  const discount = pointsUsed * pointValue;

  const maxWallet = Math.max(0, Math.min(balance, total - discount));
  const [useWallet, setUseWallet] = useState(balance > 0);
  const [walletInput, setWalletInput] = useState<string | null>(null);
  // Until the customer types an amount, saldo covers whatever the points leave.
  const walletUsed = useWallet ? Math.min(walletInput === null ? maxWallet : (parseIDR(walletInput) ?? 0), maxWallet) : 0;
  const remaining = total - discount - walletUsed;

  return (
    <div className="space-y-4">
      <form action={accept} className="space-y-4">
        <input type="hidden" name="request_id" value={requestId} />
        {maxPoints > 0 && (
          <div className="rounded-2xl bg-silver-50 p-4 ring-1 ring-silver-200">
            <label className="flex items-center gap-3 text-sm font-semibold text-ink-900">
              <input
                type="checkbox"
                name="use_points"
                checked={usePoints}
                onChange={(e) => setUsePoints(e.target.checked)}
                className="h-4 w-4 accent-[#f05a00]"
              />
              Pakai poin (punya {formatNumber(points)} poin, 1 poin = {formatIDR(pointValue)})
            </label>
            {usePoints && (
              <label className="mt-3 block">
                <span className="label">Jumlah poin dipakai</span>
                <input name="points_amount" inputMode="numeric" value={pointsInput} onChange={(e) => setPointsInput(e.target.value)} className="input" />
                <span className="hint block">Maksimal {formatNumber(maxPoints)} poin untuk pesanan ini.</span>
              </label>
            )}
          </div>
        )}
        {balance > 0 && (
          <div className="rounded-2xl bg-silver-50 p-4 ring-1 ring-silver-200">
            <label className="flex items-center gap-3 text-sm font-semibold text-ink-900">
              <input
                type="checkbox"
                name="use_wallet"
                checked={useWallet}
                onChange={(e) => setUseWallet(e.target.checked)}
                className="h-4 w-4 accent-[#f05a00]"
              />
              Pakai Saldo Borderlink (tersedia {formatIDR(balance)})
            </label>
            {useWallet && (
              <label className="mt-3 block">
                <span className="label">Jumlah saldo dipakai</span>
                <input
                  name="wallet_amount"
                  inputMode="numeric"
                  value={walletInput ?? String(maxWallet)}
                  onChange={(e) => setWalletInput(e.target.value)}
                  className="input"
                />
              </label>
            )}
          </div>
        )}
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-silver-600">Total penawaran</dt>
            <dd className="font-semibold text-ink-900">{formatIDR(total)}</dd>
          </div>
          {discount > 0 && (
            <div className="flex justify-between">
              <dt className="text-silver-600">Potongan {formatNumber(pointsUsed)} poin</dt>
              <dd className="font-semibold text-emerald-700">−{formatIDR(discount)}</dd>
            </div>
          )}
          {walletUsed > 0 && (
            <div className="flex justify-between">
              <dt className="text-silver-600">Saldo dipakai</dt>
              <dd className="font-semibold text-emerald-700">−{formatIDR(walletUsed)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-silver-200 pt-2 text-base">
            <dt className="font-semibold text-ink-900">Perlu ditransfer</dt>
            <dd className="font-display font-bold text-ink-900">{formatIDR(remaining)}</dd>
          </div>
        </dl>
        {remaining === 0 && <p className="text-sm text-emerald-700">Lunas dengan poin dan saldo. Tidak perlu transfer.</p>}
        <button type="submit" disabled={accepting || declining} className="btn-accent w-full justify-center py-3">
          {accepting ? "Memproses…" : remaining === 0 ? "Setujui & bayar" : "Setujui penawaran"}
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
