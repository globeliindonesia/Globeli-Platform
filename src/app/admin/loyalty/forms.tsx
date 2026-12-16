"use client";

import { useActionState, useState } from "react";
import { formatIDR, parseIDR } from "@/lib/money";
import type { LoyaltySettings } from "@/types/database";
import { adjustBalance, reviewTopup, reviewWithdrawal, saveLoyaltySettings, type LoyaltyFormState } from "./actions";

function Feedback({ state }: { state: LoyaltyFormState }) {
  if (state.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state.ok) return <span className="text-sm text-emerald-700">{state.message ?? "Tersimpan."}</span>;
  return null;
}

function RupiahInput({ name, label, hint, initial }: { name: string; label: string; hint?: string; initial: number }) {
  const [raw, setRaw] = useState(String(initial));
  const parsed = parseIDR(raw);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input name={name} inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} className="input font-mono" required />
      <span className="hint">
        {parsed !== null ? formatIDR(parsed) : "Isi angka"}
        {hint ? ` · ${hint}` : ""}
      </span>
    </label>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-2xl border border-silver-200 bg-white p-4">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-brand-600" />
      <span>
        <span className="block text-sm font-semibold text-ink-900">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-silver-600">{hint}</span>}
      </span>
    </label>
  );
}

function PointsInput({ name, label, hint, initial }: { name: string; label: string; hint?: string; initial: number }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input name={name} inputMode="numeric" defaultValue={String(initial)} className="input pr-14 font-mono" required />
        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-silver-500">poin</span>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="text-xs font-semibold uppercase tracking-[0.18em] text-silver-500">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function SettingsForm({ settings }: { settings: LoyaltySettings }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(saveLoyaltySettings, {});
  return (
    <form action={formAction} className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2">
        <Toggle
          name="points_enabled"
          label="Poin aktif"
          hint="Bonus daftar dan poin belanja diberikan. Poin yang sudah ada tetap bisa dipakai saat nonaktif."
          defaultChecked={settings.points_enabled}
        />
        <Toggle
          name="referral_enabled"
          label="Program referral aktif"
          hint="Kode baru tidak bisa dipakai dan bonus ajak teman berhenti saat nonaktif."
          defaultChecked={settings.referral_enabled}
        />
      </div>
      <Group title="Nilai poin">
        <RupiahInput name="point_value_idr" label="Nilai 1 poin" hint="untuk potongan harga dan tukar ke saldo" initial={settings.point_value_idr} />
        <PointsInput
          name="min_points_to_convert"
          label="Minimal tukar ke saldo"
          hint="Sebagai potongan harga, poin selalu bisa dipakai tanpa minimum."
          initial={settings.min_points_to_convert}
        />
      </Group>
      <Group title="Cara dapat poin">
        <RupiahInput name="idr_per_point" label="Belanja per 1 poin" hint="dari total setelah potongan poin" initial={settings.idr_per_point} />
        <PointsInput name="signup_bonus_points" label="Bonus daftar akun" hint="Sekali, saat profil lengkap." initial={settings.signup_bonus_points} />
        <PointsInput
          name="referral_purchase_bonus_points"
          label="Bonus ajak teman"
          hint="Untuk pengajak, saat pesanan pertama teman selesai."
          initial={settings.referral_purchase_bonus_points}
        />
      </Group>
      <Group title="Saldo">
        <RupiahInput name="topup_min_idr" label="Top up minimal" initial={settings.topup_min_idr} />
        <RupiahInput name="topup_max_idr" label="Top up maksimal" hint="per pengajuan" initial={settings.topup_max_idr} />
        <RupiahInput name="min_withdrawal_idr" label="Minimum pencairan saldo" initial={settings.min_withdrawal_idr} />
      </Group>
      <div className="flex flex-wrap items-center gap-3 border-t border-silver-200 pt-6">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Simpan pengaturan"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Confirm (with the amount that actually arrived) or reject a pending top-up. */
export function TopupReviewForm({ id, amount }: { id: string; amount: number }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(reviewTopup, {});
  const [raw, setRaw] = useState(String(amount));
  const parsed = parseIDR(raw);
  if (state.ok) return <p className="text-sm font-semibold text-emerald-700">{state.message}</p>;
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="label">Jumlah yang masuk</span>
        <input name="amount" inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} className="input font-mono" />
        <span className="hint">
          {parsed !== null ? formatIDR(parsed) : "Isi angka"}
          {parsed !== null && parsed !== amount ? " · berbeda dari pengajuan" : ""}
        </span>
      </label>
      <textarea name="note" maxLength={600} className="input min-h-[60px] text-sm" placeholder="Catatan untuk pelanggan (wajib bila menolak)" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" name="decision" value="confirm" disabled={pending} className="btn-primary">
          Konfirmasi, masukkan ke saldo
        </button>
        <button type="submit" name="decision" value="reject" disabled={pending} className="btn-secondary">
          Tolak
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Paid / reject buttons for a pending withdrawal. */
export function WithdrawalReviewForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(reviewWithdrawal, {});
  if (state.ok) return <p className="text-sm font-semibold text-emerald-700">{state.message}</p>;
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <textarea
        name="note"
        maxLength={600}
        className="input min-h-[60px] text-sm"
        placeholder="Catatan untuk pelanggan: nomor referensi transfer, atau alasan penolakan"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" name="decision" value="paid" disabled={pending} className="btn-primary">
          Sudah ditransfer
        </button>
        <button type="submit" name="decision" value="reject" disabled={pending} className="btn-secondary">
          Tolak (saldo kembali)
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Manual correction of a customer's wallet or points. */
export function AdjustForm({ customerId }: { customerId: string }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(adjustBalance, {});
  const [kind, setKind] = useState<"wallet" | "points">("wallet");
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="customer_id" value={customerId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="inline-flex rounded-full bg-silver-100 p-1 text-sm font-semibold">
        {(["wallet", "points"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`rounded-full px-4 py-1.5 ${kind === k ? "bg-white text-ink-900 shadow-sm" : "text-silver-600"}`}
          >
            {k === "wallet" ? "Saldo" : "Poin"}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <select name="sign" className="input" defaultValue="plus">
          <option value="plus">Tambah</option>
          <option value="minus">Kurangi</option>
        </select>
        <input name="amount" inputMode="numeric" className="input font-mono" placeholder={kind === "wallet" ? "Jumlah rupiah" : "Jumlah poin"} required />
      </div>
      <input name="note" maxLength={300} className="input" placeholder="Alasan (terlihat oleh pelanggan)" required />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Simpan penyesuaian"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
