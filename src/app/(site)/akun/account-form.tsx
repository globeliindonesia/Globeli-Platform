"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { Customer } from "@/types/database";
import { IconCheck } from "@/components/site/icons";
import { PhoneField } from "@/components/site/phone-field";
import {
  ADDRESS_FORMATS,
  SUPPORTED_COUNTRIES,
  isSupportedCountry,
  parseE164,
  type AddressKey,
  type SupportedCountry,
} from "@/lib/intl-formats";
import { updateAccount, type AccountState } from "./actions";

type Address = Record<AddressKey, string>;

export function AccountForm({ customer }: { customer: Customer }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(updateAccount, {});
  const err = state.fieldErrors ?? {};

  const phone = parseE164(customer.phone);
  const [country, setCountry] = useState<SupportedCountry>(
    isSupportedCountry(customer.country_code) ? customer.country_code : "ID",
  );
  const [address, setAddress] = useState<Address>({
    address: customer.address ?? "",
    address_line2: customer.address_line2 ?? "",
    district: customer.district ?? "",
    city: customer.city ?? "",
    province: customer.province ?? "",
    postal_code: customer.postal_code ?? "",
  });
  const format = ADDRESS_FORMATS[country];
  const today = new Date().toISOString().slice(0, 10);

  function chooseCountry(next: SupportedCountry) {
    setCountry(next);
    // Drop picks that only exist in the previous country's lists.
    const f = ADDRESS_FORMATS[next];
    setAddress((a) => {
      const copy = { ...a };
      for (const key of ["city", "province"] as const) {
        const field = f.fields.find((x) => x.key === key);
        if (!field || (field.options && !field.options.includes(copy[key]))) copy[key] = "";
      }
      if (!f.fields.some((x) => x.key === "district")) copy.district = "";
      return copy;
    });
  }

  return (
    <form action={action} noValidate className="space-y-10">
      <Section title="Data diri" subtitle="Nama dan kontak untuk penawaran dan pengiriman.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nama lengkap" error={err.full_name} className="sm:col-span-2">
            <input name="full_name" defaultValue={customer.full_name ?? ""} autoComplete="name" className="input" maxLength={120} />
          </Field>
          <Field label="Tempat lahir" optional error={err.birth_place}>
            <input name="birth_place" defaultValue={customer.birth_place ?? ""} className="input" placeholder="Contoh: Surabaya" maxLength={120} />
          </Field>
          <Field label="Tanggal lahir" optional error={err.birth_date}>
            <input
              name="birth_date"
              type="date"
              defaultValue={customer.birth_date ?? ""}
              min="1900-01-01"
              max={today}
              autoComplete="bday"
              className="input"
            />
          </Field>
          <Field label="Email" error={err.email}>
            <input name="email" type="email" defaultValue={customer.email ?? ""} autoComplete="email" className="input" maxLength={200} />
          </Field>
          <Field label="Nomor HP / WhatsApp" error={err.phone} hint="Kode negara: Indonesia, Singapura, Taiwan, Australia.">
            <PhoneField
              name="phone"
              defaultCountry={phone?.country ?? "ID"}
              defaultNumber={phone?.national ?? (customer.phone && !phone ? customer.phone : "")}
              invalid={Boolean(err.phone)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Alamat lengkap" subtitle="Format menyesuaikan negara tempat Anda tinggal.">
        <input type="hidden" name="country_code" value={country} />
        <div role="radiogroup" aria-label="Negara" className="mb-6 grid grid-cols-2 gap-2 rounded-2xl bg-silver-100 p-1.5 sm:grid-cols-4">
          {SUPPORTED_COUNTRIES.map((code) => {
            const active = code === country;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => chooseCountry(code)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-500 ease-premium ${
                  active ? "bg-white text-ink-900 shadow-[0_8px_20px_-12px_rgba(22,22,23,0.45)]" : "text-silver-600 hover:text-ink-900"
                }`}
              >
                <span className={`font-mono text-[11px] ${active ? "text-brand-600" : "text-silver-500"}`}>{code}</span>
                {ADDRESS_FORMATS[code].name}
              </button>
            );
          })}
        </div>

        <div key={country} className="page-enter grid gap-5 sm:grid-cols-2">
          {format.fields.map((f) => (
            <Field
              key={f.key}
              label={f.label}
              optional={!f.required}
              error={err[f.key]}
              hint={f.hint}
              className={f.half ? "" : "sm:col-span-2"}
            >
              {f.options ? (
                <select
                  name={f.key}
                  value={address[f.key]}
                  onChange={(e) => setAddress({ ...address, [f.key]: e.target.value })}
                  className="input"
                >
                  <option value="">Pilih…</option>
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={f.key}
                  value={address[f.key]}
                  onChange={(e) => setAddress({ ...address, [f.key]: e.target.value })}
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
      </Section>

      <div className="flex flex-wrap items-center gap-4 border-t border-silver-200 pt-6">
        <button type="submit" disabled={pending} className="btn-accent px-7 py-3">
          {pending ? "Menyimpan…" : "Simpan perubahan"}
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

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="font-display text-xl font-bold tracking-tight text-ink-900">{title}</legend>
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
  className = "",
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {optional && <span className="ml-1 font-normal text-silver-500">(opsional)</span>}
      </span>
      {children}
      {hint && !error && <span className="hint block">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}
