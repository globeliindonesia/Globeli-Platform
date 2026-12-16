"use client";

import { useActionState, useState } from "react";
import { REWARD_CATEGORIES, REWARD_CATEGORY_LABELS } from "@/lib/loyalty-labels";
import { formatIDR, parseIDR } from "@/lib/money";
import type { LoyaltySettings, Reward } from "@/types/database";
import {
  adjustBalance,
  deleteReward,
  reviewRedemption,
  reviewWithdrawal,
  saveLoyaltySettings,
  saveReward,
  type LoyaltyFormState,
} from "./actions";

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

export function SettingsForm({ settings }: { settings: LoyaltySettings }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(saveLoyaltySettings, {});
  return (
    <form action={formAction} className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <Toggle name="points_enabled" label="Poin belanja aktif" hint="Poin diberikan saat pesanan selesai." defaultChecked={settings.points_enabled} />
        <Toggle
          name="referral_enabled"
          label="Program referral aktif"
          hint="Kode baru tidak bisa dipakai saat nonaktif."
          defaultChecked={settings.referral_enabled}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <RupiahInput name="idr_per_point" label="Belanja per 1 poin" hint="contoh: Rp10.000 = 1 poin" initial={settings.idr_per_point} />
        <RupiahInput name="min_withdrawal_idr" label="Minimum pencairan saldo" initial={settings.min_withdrawal_idr} />
        <RupiahInput
          name="referral_signup_bonus_idr"
          label="Bonus teman daftar"
          hint="untuk pengundang dan teman"
          initial={settings.referral_signup_bonus_idr}
        />
        <RupiahInput
          name="referral_purchase_bonus_idr"
          label="Bonus belanja pertama teman"
          hint="untuk pengundang dan teman"
          initial={settings.referral_purchase_bonus_idr}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Simpan pengaturan"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Create a reward (no `reward`) or edit one. */
export function RewardForm({ reward, onDone }: { reward?: Reward; onDone?: () => void }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(async (prev, fd) => {
    const res = await saveReward(prev, fd);
    if (res.ok && onDone) onDone();
    return res;
  }, {});
  const [delState, delAction, deleting] = useActionState<LoyaltyFormState, FormData>(deleteReward, {});

  return (
    <div className="space-y-3">
      <form action={formAction} className="grid gap-3 sm:grid-cols-6">
        {reward && <input type="hidden" name="id" value={reward.id} />}
        <label className="block sm:col-span-4">
          <span className="label">Nama hadiah</span>
          <input name="title" defaultValue={reward?.title} maxLength={120} className="input" required placeholder="Pulsa Rp25.000" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Kategori</span>
          <select name="category" defaultValue={reward?.category ?? "voucher"} className="input">
            {REWARD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {REWARD_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-6">
          <span className="label">Deskripsi (opsional)</span>
          <textarea name="description" defaultValue={reward?.description ?? ""} maxLength={600} className="input min-h-[64px]" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Harga (poin)</span>
          <input name="points_cost" type="number" min={1} defaultValue={reward?.points_cost ?? 100} className="input" required />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Stok</span>
          <input name="stock" type="number" min={0} defaultValue={reward?.stock ?? ""} className="input" placeholder="Tanpa batas" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Urutan</span>
          <input name="sort_order" type="number" defaultValue={reward?.sort_order ?? 0} className="input" />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-800 sm:col-span-3">
          <input type="checkbox" name="needs_phone" defaultChecked={reward?.needs_phone ?? false} className="size-4 accent-brand-600" />
          Minta nomor HP tujuan (pulsa / paket data)
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-800 sm:col-span-3">
          <input type="checkbox" name="is_active" defaultChecked={reward?.is_active ?? true} className="size-4 accent-brand-600" />
          Tampil di website
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? "Menyimpan…" : reward ? "Simpan" : "Tambah hadiah"}
          </button>
          <Feedback state={state} />
        </div>
      </form>
      {reward && (
        <form
          action={delAction}
          onSubmit={(e) => {
            if (!confirm(`Hapus hadiah "${reward.title}"? Riwayat penukaran tetap tersimpan.`)) e.preventDefault();
          }}
          className="flex items-center gap-3 border-t border-silver-200 pt-3"
        >
          <input type="hidden" name="id" value={reward.id} />
          <button type="submit" disabled={deleting} className="shrink-0 whitespace-nowrap text-sm font-semibold text-red-600 hover:underline">
            {deleting ? "Menghapus…" : "Hapus hadiah"}
          </button>
          <span className="text-xs text-silver-500">Atau matikan &quot;Tampil di website&quot; untuk menyembunyikan sementara.</span>
          <Feedback state={delState} />
        </form>
      )}
    </div>
  );
}

export function NewRewardForm() {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-accent">
        + Tambah hadiah
      </button>
    );
  }
  return (
    <div className="card-float rounded-[22px] p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="font-semibold text-ink-900">Hadiah baru</p>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-silver-600 hover:text-ink-900">
          Tutup
        </button>
      </div>
      <RewardForm key={key} onDone={() => setKey((k) => k + 1)} />
    </div>
  );
}

/** Approve / reject buttons for a pending redemption or withdrawal. */
export function ReviewForm({ id, kind }: { id: string; kind: "redemption" | "withdrawal" }) {
  const [state, formAction, pending] = useActionState<LoyaltyFormState, FormData>(
    kind === "redemption" ? reviewRedemption : reviewWithdrawal,
    {},
  );
  if (state.ok) return <p className="text-sm font-semibold text-emerald-700">{state.message}</p>;
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <textarea
        name="note"
        maxLength={600}
        className="input min-h-[60px] text-sm"
        placeholder={
          kind === "redemption"
            ? "Catatan untuk pelanggan: kode voucher, nomor referensi pulsa, atau alasan penolakan"
            : "Catatan untuk pelanggan: nomor referensi transfer, atau alasan penolakan"
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" name="decision" value={kind === "redemption" ? "fulfill" : "paid"} disabled={pending} className="btn-primary">
          {kind === "redemption" ? "Tandai terkirim" : "Sudah ditransfer"}
        </button>
        <button type="submit" name="decision" value="reject" disabled={pending} className="btn-secondary">
          {kind === "redemption" ? "Batalkan (poin kembali)" : "Tolak (saldo kembali)"}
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
