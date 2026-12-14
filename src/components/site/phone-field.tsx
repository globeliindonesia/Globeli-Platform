"use client";

import { useState } from "react";
import { PHONE_COUNTRIES, phoneCountry, type SupportedCountry } from "@/lib/intl-formats";

/**
 * Country code picker (+62, +65, +886, +61) and the local number.
 * Submits `<name>_country` and `<name>`; the server turns them into E.164 with toE164().
 */
export function PhoneField({
  name,
  defaultCountry = "ID",
  defaultNumber = "",
  value,
  onChange,
  invalid = false,
}: {
  name: string;
  defaultCountry?: SupportedCountry;
  defaultNumber?: string;
  /** Controlled mode (optional). */
  value?: { country: SupportedCountry; number: string };
  onChange?: (v: { country: SupportedCountry; number: string }) => void;
  invalid?: boolean;
}) {
  const [inner, setInner] = useState({ country: defaultCountry, number: defaultNumber });
  const current = value ?? inner;
  const set = (next: { country: SupportedCountry; number: string }) => {
    if (!value) setInner(next);
    onChange?.(next);
  };
  const c = phoneCountry(current.country);

  return (
    <div
      className={`flex overflow-hidden rounded-xl border bg-white transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100 ${
        invalid ? "border-red-400" : "border-silver-300"
      }`}
    >
      <span className="relative flex shrink-0 items-center border-r border-silver-200 bg-silver-50">
        <select
          aria-label="Kode negara"
          name={`${name}_country`}
          value={current.country}
          onChange={(e) => set({ ...current, country: e.target.value as SupportedCountry })}
          className="h-full cursor-pointer appearance-none bg-transparent py-2.5 pl-3.5 pr-8 font-mono text-sm font-semibold text-ink-800 outline-none"
        >
          {PHONE_COUNTRIES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.code} +{p.dial}
            </option>
          ))}
        </select>
        <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-silver-500" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
      <input
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={current.number}
        onChange={(e) => set({ ...current, number: e.target.value })}
        placeholder={c.example}
        maxLength={20}
        className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm text-ink-800 outline-none placeholder:text-silver-500"
      />
    </div>
  );
}
