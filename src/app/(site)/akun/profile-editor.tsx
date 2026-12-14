"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { Customer, CustomerAddress, CustomerPhone } from "@/types/database";
import { IconArrowRight, IconCheck } from "@/components/site/icons";
import { PhoneField } from "@/components/site/phone-field";
import {
  ADDRESS_FORMATS,
  MAX_ADDRESSES,
  MAX_PHONES,
  SUPPORTED_COUNTRIES,
  formatAddress,
  isSupportedCountry,
  parseE164,
  toE164,
  type AddressKey,
  type SupportedCountry,
} from "@/lib/intl-formats";
import { saveProfile, type ProfileState } from "./actions";
import { AvatarUploader } from "./avatar-uploader";

type PhoneRow = { key: string; country: SupportedCountry; number: string };
type AddressRow = { key: string; id?: string; label: string; recipient_name: string; country: SupportedCountry } & Record<
  AddressKey,
  string
>;

const LABELS = ["Rumah", "Kantor", "Kos", "Apartemen"];
let seq = 0;
const newKey = () => `n${++seq}`;

function emptyAddress(recipient: string, label = "Rumah"): AddressRow {
  return {
    key: newKey(),
    label,
    recipient_name: recipient,
    country: "ID",
    address: "",
    address_line2: "",
    district: "",
    city: "",
    province: "",
    postal_code: "",
  };
}

export function ProfileEditor({
  mode,
  next = "/akun",
  customer,
  phones: savedPhones,
  addresses: savedAddresses,
}: {
  mode: "onboarding" | "edit";
  next?: string;
  customer: Customer;
  phones: CustomerPhone[];
  addresses: CustomerAddress[];
}) {
  const onboarding = mode === "onboarding";
  const [step, setStep] = useState(0);
  const [state, action, pending] = useActionState<ProfileState, FormData>(async (prev, fd) => {
    const res = await saveProfile(prev, fd);
    // Jump back to the step that has an error.
    if (res.fieldErrors && Object.keys(res.fieldErrors).some((k) => !k.startsWith("addresses"))) setStep(0);
    return res;
  }, {});
  const err = state.fieldErrors ?? {};

  /* ---------------------------------------------------------------- Personal */
  const [fullName, setFullName] = useState(customer.full_name ?? "");
  const [bio, setBio] = useState(customer.bio ?? "");
  const [email, setEmail] = useState(customer.email ?? "");
  const [birthPlace, setBirthPlace] = useState(customer.birth_place ?? "");
  const [birthDate, setBirthDate] = useState(customer.birth_date ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const emailVerified = Boolean(customer.email_verified_at) && email.trim().toLowerCase() === customer.email;

  /* ---------------------------------------------------------------- Phones */
  const [phones, setPhones] = useState<PhoneRow[]>(() => {
    const rows = savedPhones.map((p) => {
      const parsed = parseE164(p.phone);
      return { key: p.id, country: parsed?.country ?? "ID", number: parsed?.national ?? p.phone };
    });
    return rows.length ? rows : [{ key: newKey(), country: "ID", number: "" }];
  });
  const verifiedPhones = new Set(savedPhones.filter((p) => p.verified_at).map((p) => p.phone));

  /* ---------------------------------------------------------------- Addresses */
  const [addresses, setAddresses] = useState<AddressRow[]>(() => {
    const rows = savedAddresses.map((a) => ({
      key: a.id,
      id: a.id,
      label: a.label,
      recipient_name: a.recipient_name,
      country: isSupportedCountry(a.country_code) ? a.country_code : "ID",
      address: a.address,
      address_line2: a.address_line2 ?? "",
      district: a.district ?? "",
      city: a.city ?? "",
      province: a.province ?? "",
      postal_code: a.postal_code,
    }));
    return rows.length ? rows : [emptyAddress(customer.full_name ?? "")];
  });
  const [defaultKey, setDefaultKey] = useState(addresses[0]?.key);
  // Saved addresses start collapsed on /akun; new ones and onboarding start open.
  const [open, setOpen] = useState<Set<string>>(() => new Set(onboarding ? addresses.map((a) => a.key) : []));

  const updateAddress = (key: string, patch: Partial<AddressRow>) =>
    setAddresses((list) => list.map((a) => (a.key === key ? { ...a, ...patch } : a)));

  function addAddress() {
    const used = new Set(addresses.map((a) => a.label));
    const row = emptyAddress(fullName, LABELS.find((l) => !used.has(l)) ?? "");
    setAddresses((list) => [...list, row]);
    setOpen((s) => new Set(s).add(row.key));
  }

  function removeAddress(key: string) {
    const rest = addresses.filter((a) => a.key !== key);
    setAddresses(rest);
    if (defaultKey === key) setDefaultKey(rest[0]?.key);
  }

  const defaultIndex = Math.max(0, addresses.findIndex((a) => a.key === defaultKey));

  function goToAddresses() {
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const personalReady = fullName.trim().length >= 2 && birthPlace.trim() && birthDate && email.includes("@") && phones[0]?.number.trim();

  return (
    <form action={action} noValidate>
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="phones_json" value={JSON.stringify(phones.map(({ country, number }) => ({ country, number })))} />
      <input
        type="hidden"
        name="addresses_json"
        value={JSON.stringify(addresses, (k, v) => (k === "key" ? undefined : v))}
      />
      <input type="hidden" name="default_address" value={defaultIndex} />

      {onboarding && <Steps step={step} onStep={(s) => s === 0 && setStep(0)} />}

      {/* ------------------------------------------------------------ Step 1: personal */}
      <div className={onboarding && step !== 0 ? "hidden" : "page-enter space-y-10"}>
        <Section title="Data diri" subtitle="Sesuai identitas, untuk penawaran dan pengiriman.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Nama lengkap" error={err.full_name} className="sm:col-span-2">
              <input
                name="full_name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                className="input"
                maxLength={120}
              />
            </Field>
            <Field label="Tempat lahir" error={err.birth_place}>
              <input
                name="birth_place"
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                className="input"
                placeholder="Contoh: Surabaya"
                maxLength={120}
              />
            </Field>
            <Field label="Tanggal lahir" error={err.birth_date}>
              <input
                name="birth_date"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                min="1900-01-01"
                max={today}
                autoComplete="bday"
                className="input"
              />
            </Field>
            <Field
              label="Email"
              error={err.email}
              className="sm:col-span-2"
              badge={!onboarding && email ? <VerifiedBadge verified={emailVerified} /> : null}
              hint="Kami kirim kode verifikasi ke email ini."
            >
              <input
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="input"
                maxLength={200}
              />
            </Field>
          </div>

          <div className="mt-6 space-y-4">
            {phones.map((p, i) => {
              const e164 = toE164(p.country, p.number);
              return (
                <Field
                  key={p.key}
                  label={i === 0 ? "Nomor HP utama (WhatsApp)" : "Nomor HP cadangan"}
                  optional={i > 0}
                  error={err[`phones.${i}`]}
                  hint={i === 0 ? "Indonesia, Singapura, Taiwan, atau Australia." : undefined}
                  badge={!onboarding && e164 ? <VerifiedBadge verified={verifiedPhones.has(e164)} /> : null}
                  as="div"
                >
                  <div className="flex gap-2">
                    <div className="min-w-0 flex-1">
                      <PhoneField
                        name={`phone_${i}`}
                        value={{ country: p.country, number: p.number }}
                        onChange={(v) => setPhones((list) => list.map((x) => (x.key === p.key ? { ...x, ...v } : x)))}
                        invalid={Boolean(err[`phones.${i}`])}
                      />
                    </div>
                    {i > 0 && (
                      <button
                        type="button"
                        onClick={() => setPhones((list) => list.filter((x) => x.key !== p.key))}
                        className="shrink-0 rounded-xl px-3 text-sm font-semibold text-silver-600 transition hover:bg-silver-100 hover:text-ink-900"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </Field>
              );
            })}
            {phones.length < MAX_PHONES && (
              <button
                type="button"
                onClick={() => setPhones((list) => [...list, { key: newKey(), country: list[0]?.country ?? "ID", number: "" }])}
                className="text-sm font-semibold text-brand-600 transition hover:text-brand-700"
              >
                + Tambah nomor cadangan
              </button>
            )}
          </div>
        </Section>

        <Section title="Foto & bio" subtitle="Opsional. Membantu tim kami mengenali Anda.">
          <AvatarUploader
            userId={customer.id}
            avatarUrl={customer.avatar_url}
            initial={(fullName || email || "?").trim().charAt(0).toUpperCase()}
          />
          <Field label="Bio" optional error={err.bio} className="mt-6">
            <textarea
              name="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 160))}
              rows={2}
              className="input resize-none"
              placeholder="Contoh: Suka berburu sneakers dan skincare dari Taiwan."
            />
            <span className="hint block text-right tabular-nums">{bio.length}/160</span>
          </Field>
        </Section>

        {onboarding && (
          <div className="flex flex-wrap items-center gap-4 border-t border-silver-200 pt-6">
            <button type="button" onClick={goToAddresses} disabled={!personalReady} className="btn-accent px-7 py-3">
              Lanjut ke alamat
              <IconArrowRight className="h-4 w-4" />
            </button>
            {!personalReady && <span className="text-sm text-silver-600">Lengkapi nama, tempat & tanggal lahir, email, dan nomor HP.</span>}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------ Step 2: addresses */}
      <div className={onboarding && step !== 1 ? "hidden" : `page-enter space-y-6 ${onboarding ? "" : "mt-12"}`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-ink-900">Alamat pengiriman</h2>
            <p className="mt-1 text-sm text-silver-600">
              Simpan hingga {MAX_ADDRESSES} alamat di Indonesia, Singapura, Taiwan, atau Australia. Pilih saat mengirim permintaan.
            </p>
          </div>
          <span className="rounded-full bg-silver-100 px-3 py-1 text-xs font-semibold tabular-nums text-silver-600">
            {addresses.length}/{MAX_ADDRESSES}
          </span>
        </div>
        {err.addresses && <p className="text-sm font-medium text-red-600">{err.addresses}</p>}

        {addresses.map((a, i) => {
          const prefix = `addresses.${i}.`;
          const hasError = Object.keys(err).some((k) => k.startsWith(prefix));
          const isOpen = open.has(a.key) || hasError;
          const isDefault = a.key === (defaultKey ?? addresses[0]?.key);
          return (
            <div
              key={a.key}
              className={`rounded-[22px] border bg-white p-5 transition duration-500 ease-premium sm:p-6 ${
                isDefault ? "border-brand-300 shadow-[0_18px_40px_-28px_rgba(240,90,0,0.6)]" : "border-silver-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
                    {a.label || "Alamat baru"}
                    <span className="font-mono text-[11px] font-semibold text-silver-500">{a.country}</span>
                    {isDefault && (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">Utama</span>
                    )}
                  </p>
                  {!isOpen && (
                    <p className="mt-1 text-sm text-silver-600">
                      {a.recipient_name} · {formatAddress(a.country, a)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {!isDefault && (
                    <button type="button" onClick={() => setDefaultKey(a.key)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-silver-600 transition hover:bg-silver-100 hover:text-ink-900">
                      Jadikan utama
                    </button>
                  )}
                  {!isOpen ? (
                    <button
                      type="button"
                      onClick={() => setOpen((s) => new Set(s).add(a.key))}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-brand-50"
                    >
                      Ubah
                    </button>
                  ) : (
                    !onboarding && (
                      <button
                        type="button"
                        onClick={() => setOpen((s) => {
                          const n = new Set(s);
                          n.delete(a.key);
                          return n;
                        })}
                        className="rounded-full px-3 py-1.5 text-xs font-semibold text-silver-600 transition hover:bg-silver-100"
                      >
                        Tutup
                      </button>
                    )
                  )}
                  {addresses.length > 1 && (
                    <button type="button" onClick={() => removeAddress(a.key)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50">
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="page-enter mt-5 space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Label" error={err[`${prefix}label`]} as="div">
                      <input
                        value={a.label}
                        onChange={(e) => updateAddress(a.key, { label: e.target.value.slice(0, 40) })}
                        className="input"
                        placeholder="Rumah"
                        aria-label="Label alamat"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {LABELS.map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => updateAddress(a.key, { label: l })}
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                              a.label === l ? "bg-ink-900 text-white" : "bg-silver-100 text-silver-600 hover:text-ink-900"
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field label="Nama penerima" error={err[`${prefix}recipient_name`]} as="div">
                      <input
                        value={a.recipient_name}
                        onChange={(e) => updateAddress(a.key, { recipient_name: e.target.value })}
                        className="input"
                        autoComplete="name"
                        aria-label="Nama penerima"
                        maxLength={120}
                      />
                    </Field>
                  </div>
                  <CountryTabs value={a.country} onChange={(c) => updateAddress(a.key, switchCountry(a, c))} />
                  <AddressFields row={a} errors={err} prefix={prefix} onChange={(patch) => updateAddress(a.key, patch)} />
                </div>
              )}
            </div>
          );
        })}

        {addresses.length < MAX_ADDRESSES && (
          <button
            type="button"
            onClick={addAddress}
            className="flex w-full items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-silver-300 px-5 py-5 text-sm font-semibold text-silver-600 transition duration-500 ease-premium hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700"
          >
            + Tambah alamat lain
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------ Submit */}
      <div className={`${onboarding && step !== 1 ? "hidden" : "flex"} mt-10 flex-wrap items-center gap-4 border-t border-silver-200 pt-6`}>
        {onboarding && (
          <button type="button" onClick={() => setStep(0)} className="btn-secondary px-6 py-3">
            Kembali
          </button>
        )}
        <button type="submit" disabled={pending} className="btn-accent px-7 py-3">
          {pending ? "Menyimpan…" : onboarding ? "Simpan & verifikasi" : "Simpan perubahan"}
          {onboarding && !pending && <IconArrowRight className="h-4 w-4" />}
        </button>
        {state.ok && !pending && (
          <span role="status" className="page-enter flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <IconCheck className="h-4 w-4" strokeWidth={2.4} />
            Tersimpan
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-sm font-medium text-red-600">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ Address parts */

function switchCountry(a: AddressRow, next: SupportedCountry): Partial<AddressRow> {
  const f = ADDRESS_FORMATS[next];
  const patch: Partial<AddressRow> = { country: next };
  // Drop picks that only exist in the previous country's lists.
  for (const key of ["city", "province"] as const) {
    const field = f.fields.find((x) => x.key === key);
    if (!field || (field.options && !field.options.includes(a[key]))) patch[key] = "";
  }
  if (!f.fields.some((x) => x.key === "district")) patch.district = "";
  return patch;
}

function CountryTabs({ value, onChange }: { value: SupportedCountry; onChange: (c: SupportedCountry) => void }) {
  return (
    <div role="radiogroup" aria-label="Negara" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-silver-100 p-1.5 sm:grid-cols-4">
      {SUPPORTED_COUNTRIES.map((code) => {
        const active = code === value;
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(code)}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition duration-500 ease-premium ${
              active ? "bg-white text-ink-900 shadow-[0_8px_20px_-12px_rgba(22,22,23,0.45)]" : "text-silver-600 hover:text-ink-900"
            }`}
          >
            <span className={`font-mono text-[11px] ${active ? "text-brand-600" : "text-silver-500"}`}>{code}</span>
            {ADDRESS_FORMATS[code].name}
          </button>
        );
      })}
    </div>
  );
}

function AddressFields({
  row,
  errors,
  prefix,
  onChange,
}: {
  row: AddressRow;
  errors: Record<string, string>;
  prefix: string;
  onChange: (patch: Partial<AddressRow>) => void;
}) {
  const format = ADDRESS_FORMATS[row.country];
  return (
    <div key={row.country} className="page-enter grid gap-5 sm:grid-cols-2">
      {format.fields.map((f) => (
        <Field
          key={f.key}
          label={f.label}
          optional={!f.required}
          error={errors[prefix + f.key]}
          hint={f.hint}
          className={f.half ? "" : "sm:col-span-2"}
        >
          {f.options ? (
            <select value={row[f.key]} onChange={(e) => onChange({ [f.key]: e.target.value })} className="input">
              <option value="">Pilih…</option>
              {f.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={row[f.key]}
              onChange={(e) => onChange({ [f.key]: e.target.value })}
              placeholder={f.placeholder}
              inputMode={f.key === "postal_code" ? "numeric" : undefined}
              autoComplete={
                f.key === "address" ? "address-line1" : f.key === "address_line2" ? "address-line2" : f.key === "postal_code" ? "postal-code" : undefined
              }
              className="input"
            />
          )}
        </Field>
      ))}
      {format.fixedCity && (
        <Field label="Kota">
          <input value={format.fixedCity} disabled className="input" />
        </Field>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Small parts */

function Steps({ step, onStep }: { step: number; onStep: (s: number) => void }) {
  const items = ["Data diri", "Alamat", "Verifikasi"];
  return (
    <ol className="mb-10 flex items-center gap-2 sm:gap-3">
      {items.map((label, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <li key={label} className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onStep(i)}
              disabled={i !== 0 || step === 0}
              className="flex min-w-0 items-center gap-2 disabled:cursor-default"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition duration-500 ease-premium ${
                  active || done ? "bg-brand-gradient text-white shadow-[0_10px_22px_-10px_rgba(240,90,0,0.8)]" : "bg-silver-100 text-silver-500"
                }`}
              >
                {done ? <IconCheck className="h-4 w-4" strokeWidth={2.4} /> : i + 1}
              </span>
              <span className={`truncate text-sm font-semibold ${active ? "text-ink-900" : "text-silver-500"}`}>{label}</span>
            </button>
            {i < items.length - 1 && <span className="h-px w-5 shrink-0 bg-silver-300 sm:w-10" />}
          </li>
        );
      })}
    </ol>
  );
}

export function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
      <IconCheck className="h-3 w-3" strokeWidth={3} />
      Terverifikasi
    </span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">Belum diverifikasi</span>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="font-display text-xl font-bold text-ink-900">{title}</legend>
      <p className="mt-1 text-sm text-silver-600">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </fieldset>
  );
}

function Field({
  label,
  error,
  hint,
  optional = false,
  badge,
  className = "",
  as = "label",
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  badge?: ReactNode;
  className?: string;
  /** "div" when the field holds several controls (no wrapping label). */
  as?: "label" | "div";
  children: ReactNode;
}) {
  const Tag = as;
  return (
    <Tag className={`block ${className}`}>
      <span className="label flex flex-wrap items-center gap-2">
        <span>
          {label}
          {optional && <span className="ml-1 font-normal text-silver-500">(opsional)</span>}
        </span>
        {badge}
      </span>
      {children}
      {hint && !error && <span className="hint block">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </Tag>
  );
}
