"use client";

import type { ReactNode } from "react";
import { ADDRESS_FORMATS, SUPPORTED_COUNTRIES, type AddressKey, type SupportedCountry } from "@/lib/intl-formats";

export type AddressValues = Record<AddressKey, string>;

export const emptyAddressValues = (): AddressValues => ({
  address: "",
  address_line2: "",
  district: "",
  city: "",
  province: "",
  postal_code: "",
});

/** Values to clear when switching country (picks that only exist in the old country's lists). */
export function switchCountry(values: AddressValues, next: SupportedCountry): Partial<AddressValues> {
  const f = ADDRESS_FORMATS[next];
  const patch: Partial<AddressValues> = {};
  for (const key of ["city", "province"] as const) {
    const field = f.fields.find((x) => x.key === key);
    if (!field || (field.options && !field.options.includes(values[key]))) patch[key] = "";
  }
  if (!f.fields.some((x) => x.key === "district")) patch.district = "";
  return patch;
}

/** Indonesia / Singapura / Taiwan / Australia / Hong Kong / Jepang segmented control. */
export function CountryTabs({ value, onChange }: { value: SupportedCountry; onChange: (c: SupportedCountry) => void }) {
  return (
    <div role="radiogroup" aria-label="Negara" className="grid grid-cols-3 gap-1.5 rounded-2xl bg-silver-100 p-1.5 sm:grid-cols-6">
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
            <span className={`hidden font-mono text-[11px] xl:inline ${active ? "text-brand-600" : "text-silver-500"}`}>{code}</span>
            {ADDRESS_FORMATS[code].name}
          </button>
        );
      })}
    </div>
  );
}

/** The address inputs of one country, in its local order. Errors are keyed `${prefix}${field}`. */
export function AddressFields({
  country,
  values,
  errors,
  prefix = "",
  onChange,
}: {
  country: SupportedCountry;
  values: AddressValues;
  errors: Record<string, string>;
  prefix?: string;
  onChange: (patch: Partial<AddressValues>) => void;
}) {
  const format = ADDRESS_FORMATS[country];
  return (
    <div key={country} className="page-enter grid gap-5 sm:grid-cols-2">
      {format.fields.map((f) => (
        <Labeled
          key={f.key}
          label={f.label}
          optional={!f.required}
          error={errors[prefix + f.key]}
          hint={f.hint}
          className={f.half ? "" : "sm:col-span-2"}
        >
          {f.options ? (
            <select value={values[f.key]} onChange={(e) => onChange({ [f.key]: e.target.value })} className="input">
              <option value="">Pilih…</option>
              {f.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={values[f.key]}
              onChange={(e) => onChange({ [f.key]: e.target.value })}
              placeholder={f.placeholder}
              inputMode={f.key === "postal_code" ? "numeric" : undefined}
              autoComplete={
                f.key === "address" ? "address-line1" : f.key === "address_line2" ? "address-line2" : f.key === "postal_code" ? "postal-code" : undefined
              }
              className="input"
            />
          )}
        </Labeled>
      ))}
      {format.fixedCity && (
        <Labeled label="Kota">
          <input value={format.fixedCity} disabled className="input" />
        </Labeled>
      )}
    </div>
  );
}

function Labeled({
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
