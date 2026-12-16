"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OtpCard } from "@/components/site/otp-card";
import { PhoneField } from "@/components/site/phone-field";
import { MAX_PHONES, formatPhone, toE164, type SupportedCountry } from "@/lib/intl-formats";
import { Field, FormAlert, PasswordInput, PasswordStrength } from "../masuk/fields";
import { VerifyCard } from "./verifikasi/verify-card";
import {
  addPhone,
  cancelEmailChange,
  cancelPhoneChange,
  changePassword,
  confirmEmailChange,
  confirmPhoneChange,
  removePhone,
  setPrimaryPhone,
  startEmailChange,
  startPhoneChange,
} from "./account-actions";
import { VerifiedBadge } from "./profile-editor";

type Phone = { id: string; phone: string; primary: boolean; verified: boolean };
type PendingChange = { value: string; created_at: string } | null;

export function ContactSettings({
  email,
  emailVerified,
  pendingEmail,
  pendingPhone,
  phones,
  provider,
  config,
}: {
  email: string;
  emailVerified: boolean;
  pendingEmail: PendingChange;
  pendingPhone: PendingChange;
  phones: Phone[];
  /** customers.signup_provider: "email" = email / phone + password, else google / facebook. */
  provider: string;
  config: { email: boolean; phone: boolean };
}) {
  return (
    <div className="space-y-10">
      <SignInMethod provider={provider} />
      <EmailBox email={email} verified={emailVerified} pending={pendingEmail} available={config.email} />
      <PhoneManager phones={phones} pending={pendingPhone} available={config.phone} />
      {provider === "email" && <PasswordBox />}
    </div>
  );
}

/* ------------------------------------------------------------------ Sign-in method */

function SignInMethod({ provider }: { provider: string }) {
  const social = provider === "google" ? "Google" : provider === "facebook" ? "Facebook" : null;
  return (
    <div className="flex items-start gap-4 rounded-2xl bg-ink-900 px-5 py-4 text-white">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold">
        {social ? social.charAt(0) : "@"}
      </span>
      <div className="min-w-0 text-sm">
        <p className="font-semibold">Cara masuk: {social ?? "email atau nomor HP + password"}</p>
        <p className="mt-0.5 text-white/70">
          {social
            ? `Akun ini selalu masuk lewat ${social}. Data diri, email, dan nomor HP tetap bisa diatur di halaman ini.`
            : "Masuk dengan email atau nomor HP terverifikasi, lalu password dan kode OTP."}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Shared bits */

function PendingBanner({ text, onCancel }: { text: React.ReactNode; onCancel: () => Promise<unknown> }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <div className="page-enter mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">
      <span>{text}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            await onCancel();
            router.refresh();
          })
        }
        className="font-semibold underline underline-offset-4"
      >
        {busy ? "Membatalkan…" : "Batalkan"}
      </button>
    </div>
  );
}

function StepHint({ step }: { step: 1 | 2 }) {
  return (
    <ol className="mb-4 flex flex-wrap gap-2 text-xs font-semibold">
      {["Isi data baru", "Verifikasi OTP", "Persetujuan admin"].map((label, i) => (
        <li
          key={label}
          className={`rounded-full px-3 py-1 ${i + 1 === step ? "bg-ink-900 text-white" : i + 1 < step ? "bg-emerald-50 text-emerald-700" : "bg-silver-100 text-silver-500"}`}
        >
          {i + 1}. {label}
        </li>
      ))}
    </ol>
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
  pending: PendingChange;
  available: boolean;
}) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [newEmail, setNewEmail] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function next(e: React.FormEvent) {
    e.preventDefault();
    const v = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setError("Isi email baru yang valid.");
    if (v === email.toLowerCase()) return setError("Email baru sama dengan email saat ini.");
    setError(null);
    setNewEmail(v);
    setStep(2);
  }

  return (
    <div>
      <h3 className="font-display text-lg font-bold text-ink-900">Email</h3>
      <p className="mt-1 text-sm text-silver-600">
        Satu email per akun. Untuk ganti email, verifikasi email baru dengan kode OTP, lalu admin menyetujuinya.
      </p>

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

      {pending ? (
        <PendingBanner
          text={
            <>
              Email baru <b>{pending.value}</b> sudah terverifikasi dan menunggu persetujuan admin.
            </>
          }
          onCancel={cancelEmailChange}
        />
      ) : step === 1 ? (
        <form onSubmit={next} className="page-enter mt-3 space-y-3 rounded-2xl border border-silver-200 bg-white p-5">
          <StepHint step={1} />
          <Field label="Email baru">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
              className="input"
              maxLength={200}
              autoComplete="email"
              autoFocus
            />
          </Field>
          <Field label="Alasan" optional>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input"
              maxLength={500}
              placeholder="Contoh: email lama sudah tidak aktif"
            />
          </Field>
          <FormAlert message={error ?? undefined} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-accent">
              Kirim kode ke email baru
            </button>
            <button type="button" onClick={() => setStep(0)} className="btn-secondary">
              Batal
            </button>
          </div>
        </form>
      ) : step === 2 ? (
        <div className="page-enter mt-3">
          <div className="rounded-2xl border border-silver-200 bg-white p-5 pb-1">
            <StepHint step={2} />
          </div>
          <div className="-mt-1">
            <OtpCard
              kind="email"
              title="Email baru"
              target={newEmail}
              verified={false}
              available={available}
              autoSend
              unavailableText="Verifikasi email sedang disiapkan. Ganti email bisa dilakukan setelah fitur ini aktif."
              todoLabel="Menunggu kode"
              doneLabel="Terkirim ke admin"
              onSend={() => startEmailChange(newEmail)}
              onVerify={async (code) => {
                const res = await confirmEmailChange(newEmail, reason, code);
                if (res.ok) setStep(0);
                return res;
              }}
            />
          </div>
          <button type="button" onClick={() => setStep(1)} className="mt-3 text-sm font-semibold text-silver-600 hover:text-ink-900">
            ← Ubah email baru
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setStep(1)} className="mt-3 text-sm font-semibold text-brand-600 hover:text-brand-700">
          Ganti email
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Phones */

function PhoneManager({ phones, pending, available }: { phones: Phone[]; pending: PendingChange; available: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ country: SupportedCountry; number: string }>({ country: "ID", number: "" });
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const canRemove = phones.length > 1;

  const run = (fn: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res && res.error) setError(res.error);
      setConfirmRemove(null);
      router.refresh();
    });

  const removeButton = (p: Phone) =>
    confirmRemove === p.id ? (
      <span className="page-enter flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-silver-600">Hapus {formatPhone(p.phone)}?</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => removePhone(p.id))}
          className="rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
        >
          Ya, hapus
        </button>
        <button type="button" onClick={() => setConfirmRemove(null)} className="rounded-full px-3 py-1.5 font-semibold text-silver-600 hover:bg-white">
          Batal
        </button>
      </span>
    ) : (
      <button
        type="button"
        disabled={busy}
        onClick={() => setConfirmRemove(p.id)}
        className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
      >
        Hapus
      </button>
    );

  return (
    <div>
      <h3 className="font-display text-lg font-bold text-ink-900">Nomor HP</h3>
      <p className="mt-1 text-sm text-silver-600">
        Maksimal {MAX_PHONES} nomor. Nomor baru diverifikasi dengan kode OTP. Punya dua nomor? Hapus salah satunya kapan
        saja. Kalau hanya satu nomor, penggantiannya perlu persetujuan admin.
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
              {canRemove && <div className="mt-2 flex justify-end px-2">{removeButton(p)}</div>}
            </div>
          ) : (
            <div key={p.id} className="rounded-2xl bg-silver-50 px-5 py-4 ring-1 ring-silver-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-900">{formatPhone(p.phone)}</span>
                  {p.primary && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">Utama</span>}
                  <VerifiedBadge verified />
                </span>
                <span className="flex flex-wrap items-center gap-1">
                  {!p.primary && confirmRemove !== p.id && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => setPrimaryPhone(p.id))}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-silver-600 hover:bg-white hover:text-ink-900"
                    >
                      Jadikan utama
                    </button>
                  )}
                  {canRemove && removeButton(p)}
                </span>
              </div>
            </div>
          ),
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-600">
          {error}
        </p>
      )}

      {pending ? (
        <PendingBanner
          text={
            <>
              Nomor baru <b>{formatPhone(pending.value)}</b> sudah terverifikasi dan menunggu persetujuan admin.
            </>
          }
          onCancel={cancelPhoneChange}
        />
      ) : (
        <>
          {phones.length < MAX_PHONES &&
            (adding ? (
              <div className="page-enter mt-4 rounded-2xl border border-silver-200 bg-white p-5">
                <span className="label">Nomor baru</span>
                <PhoneField name="new_phone" value={draft} onChange={setDraft} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !draft.number.trim()}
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
                    {busy ? "Menyimpan…" : "Simpan & kirim kode"}
                  </button>
                  <button type="button" onClick={() => setAdding(false)} className="btn-secondary">
                    Batal
                  </button>
                </div>
              </div>
            ) : null)}
          {phones.length === 1 && <PhoneChange current={phones[0]} available={available} />}
          {phones.length < MAX_PHONES && !adding && (
            <button type="button" onClick={() => setAdding(true)} className="mt-4 mr-5 text-sm font-semibold text-brand-600 hover:text-brand-700">
              + Tambah nomor HP
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Single-number accounts: new number → OTP → request for the admin. */
function PhoneChange({ current, available }: { current: Phone; available: boolean }) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [draft, setDraft] = useState<{ country: SupportedCountry; number: string }>({ country: "ID", number: "" });
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const e164 = toE164(draft.country, draft.number);

  if (step === 0) {
    return (
      <button type="button" onClick={() => setStep(1)} className="mt-4 mr-5 text-sm font-semibold text-ink-800 hover:text-ink-900">
        Ganti nomor <span className="font-normal text-silver-500">(perlu persetujuan admin)</span>
      </button>
    );
  }

  if (step === 1) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!e164) return setError("Nomor HP belum sesuai format negara yang dipilih.");
          if (e164 === current.phone) return setError("Nomor baru sama dengan nomor saat ini.");
          setError(null);
          setStep(2);
        }}
        className="page-enter mt-4 space-y-3 rounded-2xl border border-silver-200 bg-white p-5"
      >
        <StepHint step={1} />
        <p className="text-sm text-silver-600">
          Ganti <b className="text-ink-900">{formatPhone(current.phone)}</b> dengan nomor baru:
        </p>
        <div>
          <span className="label">Nomor baru</span>
          <PhoneField name="change_phone" value={draft} onChange={setDraft} />
        </div>
        <Field label="Alasan" optional>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="input"
            maxLength={500}
            placeholder="Contoh: nomor lama hilang"
          />
        </Field>
        <FormAlert message={error ?? undefined} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-accent">
            Lanjut verifikasi nomor baru
          </button>
          <button type="button" onClick={() => setStep(0)} className="btn-secondary">
            Batal
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="page-enter mt-4">
      <div className="rounded-2xl border border-silver-200 bg-white p-5 pb-1">
        <StepHint step={2} />
      </div>
      <div className="-mt-1">
        <OtpCard
          kind="phone"
          title="Nomor baru"
          target={formatPhone(e164)}
          verified={false}
          available={available}
          unavailableText="Verifikasi nomor HP sedang disiapkan. Ganti nomor bisa dilakukan setelah fitur ini aktif."
          todoLabel="Menunggu kode"
          doneLabel="Terkirim ke admin"
          onSend={(via) => startPhoneChange(draft.country, draft.number, via)}
          onVerify={async (code) => {
            const res = await confirmPhoneChange(draft.country, draft.number, reason, code);
            if (res.ok) setStep(0);
            return res;
          }}
        />
      </div>
      <button type="button" onClick={() => setStep(1)} className="mt-3 text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Ubah nomor baru
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ Password */

function PasswordBox() {
  const [open, setOpen] = useState(false);
  const [state, action, busy] = useActionState(changePassword, {});
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [, start] = useTransition();
  const err = state.fieldErrors ?? {};
  const done = state.ok && !busy;

  return (
    <div>
      <h3 className="font-display text-lg font-bold text-ink-900">Password</h3>
      <p className="mt-1 text-sm text-silver-600">
        Dipakai saat masuk dengan email atau nomor HP. Lupa password? Keluar, lalu pilih &quot;Lupa password&quot; di halaman masuk.
      </p>
      {done && !open && <div className="mt-3"><FormAlert tone="info" message="Password baru tersimpan." /></div>}
      {open ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(() => action(fd));
          }}
          className="page-enter mt-4 space-y-4 rounded-2xl border border-silver-200 bg-white p-5"
        >
          <Field label="Password saat ini" error={err.current_password}>
            <PasswordInput
              name="current_password"
              value={current}
              onChange={setCurrent}
              autoComplete="current-password"
              invalid={Boolean(err.current_password)}
            />
          </Field>
          <Field label="Password baru" error={err.new_password}>
            <PasswordInput name="new_password" value={next} onChange={setNext} autoComplete="new-password" invalid={Boolean(err.new_password)} />
            <PasswordStrength value={next} />
          </Field>
          <Field label="Ulangi password baru" error={err.new_password_confirm}>
            <PasswordInput
              name="new_password_confirm"
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
              invalid={Boolean(err.new_password_confirm)}
            />
          </Field>
          <FormAlert message={state.error} />
          <FormAlert tone="info" message={done ? "Password baru tersimpan." : undefined} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? "Menyimpan…" : "Simpan password"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setCurrent("");
                setNext("");
                setConfirm("");
              }}
              className="btn-secondary"
            >
              {done ? "Tutup" : "Batal"}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-semibold text-brand-600 hover:text-brand-700">
          Ganti password
        </button>
      )}
    </div>
  );
}
