"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PhoneField } from "@/components/site/phone-field";
import { MAX_PHONES, formatPhone, type SupportedCountry } from "@/lib/intl-formats";
import type { EmailChangeRequest } from "@/types/database";
import { VerifyCard } from "./verifikasi/verify-card";
import { addPhone, cancelEmailChange, confirmRemovePhone, removePhone, requestEmailChange, setPrimaryPhone } from "./account-actions";
import { VerifiedBadge } from "./profile-editor";

type Phone = { id: string; phone: string; primary: boolean; verified: boolean };

export function ContactSettings({
  email,
  emailVerified,
  pendingEmail,
  phones,
  config,
}: {
  email: string;
  emailVerified: boolean;
  pendingEmail: Pick<EmailChangeRequest, "new_email" | "created_at"> | null;
  phones: Phone[];
  config: { email: boolean; phone: boolean };
}) {
  return (
    <div className="space-y-10">
      <EmailBox email={email} verified={emailVerified} pending={pendingEmail} available={config.email} />
      <PhoneManager phones={phones} available={config.phone} />
    </div>
  );
}

/* ------------------------------------------------------------------ Email */

function EmailBox({
  email,
  verified,
  pending,
  available,
}: {
  email: string;
  verified: boolean;
  pending: { new_email: string; created_at: string } | null;
  available: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, busy] = useActionState(requestEmailChange, {});
  const [, start] = useTransition();
  const sent = state.ok && !busy;

  return (
    <div>
      <h3 className="font-display text-lg font-bold text-ink-900">Email</h3>
      <p className="mt-1 text-sm text-silver-600">Satu email per akun. Penggantian perlu persetujuan admin demi keamanan.</p>

      {verified ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-silver-50 px-5 py-4 ring-1 ring-silver-200">
          <span className="font-semibold text-ink-900">{email}</span>
          <VerifiedBadge verified />
        </div>
      ) : (
        <div className="mt-4">
          <VerifyCard kind="email" title="Email" target={email} verified={false} available={available} />
        </div>
      )}

      {pending || sent ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">
          <span>
            Pengajuan ganti ke <b>{pending?.new_email ?? "email baru"}</b> menunggu persetujuan admin.
          </span>
          <button
            type="button"
            onClick={() => start(async () => { await cancelEmailChange(); router.refresh(); })}
            className="font-semibold underline underline-offset-4"
          >
            Batalkan
          </button>
        </div>
      ) : open ? (
        <form action={action} className="page-enter mt-3 space-y-3 rounded-2xl border border-silver-200 bg-white p-5">
          <label className="block">
            <span className="label">Email baru</span>
            <input name="new_email" type="email" required className="input" maxLength={200} autoComplete="email" />
          </label>
          <label className="block">
            <span className="label">
              Alasan <span className="font-normal text-silver-500">(opsional)</span>
            </span>
            <input name="reason" className="input" maxLength={500} placeholder="Contoh: email lama sudah tidak aktif" />
          </label>
          {state.error && <p className="text-sm font-medium text-red-600">{state.error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? "Mengirim…" : "Ajukan ke admin"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Batal
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-semibold text-brand-600 hover:text-brand-700">
          Ajukan ganti email
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Phones */

function PhoneManager({ phones, available }: { phones: Phone[]; available: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ country: SupportedCountry; number: string }>({ country: "ID", number: "" });
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const run = (fn: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res && res.error) setError(res.error);
      router.refresh();
    });

  return (
    <div>
      <h3 className="font-display text-lg font-bold text-ink-900">Nomor HP</h3>
      <p className="mt-1 text-sm text-silver-600">
        Maksimal {MAX_PHONES} nomor. Nomor baru diverifikasi dengan kode OTP; menghapus nomor terverifikasi perlu kode dari email Anda.
      </p>

      <div className="mt-4 space-y-3">
        {phones.map((p) =>
          !p.verified ? (
            <div key={p.id}>
              <VerifyCard
                kind="phone"
                phoneId={p.id}
                title={p.primary ? "Nomor HP utama" : "Nomor HP cadangan"}
                target={formatPhone(p.phone)}
                verified={false}
                available={available}
                autoSend={p.id === justAdded}
              />
              <div className="mt-2 flex flex-wrap gap-3 px-2 text-sm">
                {!p.primary && (
                  <button type="button" disabled={pending} onClick={() => run(() => removePhone(p.id))} className="font-semibold text-red-600">
                    Hapus nomor ini
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div key={p.id} className="rounded-2xl bg-silver-50 px-5 py-4 ring-1 ring-silver-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-900">{formatPhone(p.phone)}</span>
                  {p.primary && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">Utama</span>}
                  <VerifiedBadge verified />
                </span>
                {!p.primary && (
                  <span className="flex gap-1">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => setPrimaryPhone(p.id))}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-silver-600 hover:bg-white hover:text-ink-900"
                    >
                      Jadikan utama
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          setError(null);
                          const res = await removePhone(p.id);
                          if (res.error) setError(res.error);
                          else if (res.needsCode) {
                            setRemoving(p.id);
                            setCode("");
                          } else router.refresh();
                        })
                      }
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Hapus
                    </button>
                  </span>
                )}
              </div>
              {removing === p.id && (
                <div className="page-enter mt-4 flex flex-wrap items-center gap-3 border-t border-silver-200 pt-4">
                  <span className="w-full text-sm text-silver-600">Masukkan kode 6 angka yang kami kirim ke email Anda.</span>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-label="Kode dari email"
                    className="input w-40 text-center font-mono text-lg font-bold tracking-[0.4em]"
                  />
                  <button
                    type="button"
                    disabled={pending || code.length !== 6}
                    onClick={() =>
                      run(async () => {
                        const res = await confirmRemovePhone(p.id, code);
                        if (res.ok) setRemoving(null);
                        return res;
                      })
                    }
                    className="btn-primary"
                  >
                    Hapus nomor
                  </button>
                  <button type="button" onClick={() => setRemoving(null)} className="btn-secondary">
                    Batal
                  </button>
                </div>
              )}
            </div>
          ),
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-600">
          {error}
        </p>
      )}

      {phones.length < MAX_PHONES &&
        (adding ? (
          <div className="page-enter mt-4 rounded-2xl border border-silver-200 bg-white p-5">
            <span className="label">Nomor baru</span>
            <PhoneField name="new_phone" value={draft} onChange={setDraft} />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pending || !draft.number.trim()}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const res = await addPhone(draft.country, draft.number);
                    if (res.error) return setError(res.error);
                    setJustAdded(res.id ?? null);
                    setAdding(false);
                    setDraft({ country: "ID", number: "" });
                    router.refresh();
                  })
                }
                className="btn-accent"
              >
                {pending ? "Menyimpan…" : "Simpan & kirim kode"}
              </button>
              <button type="button" onClick={() => setAdding(false)} className="btn-secondary">
                Batal
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="mt-4 text-sm font-semibold text-brand-600 hover:text-brand-700">
            + Tambah nomor HP
          </button>
        ))}
    </div>
  );
}
