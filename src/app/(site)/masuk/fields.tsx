"use client";

import { useState, type ReactNode } from "react";
import { PhoneField } from "@/components/site/phone-field";
import type { SupportedCountry } from "@/lib/intl-formats";

export type IdentifierMode = "email" | "phone";
export type PhoneValue = { country: SupportedCountry; number: string };

/** Email / Nomor HP switch + the matching input. Submits `mode` and `email` or `phone_country` + `phone`. */
export function IdentifierInput({
  mode,
  onModeChange,
  email,
  onEmailChange,
  phone,
  onPhoneChange,
  autoFocus = false,
}: {
  mode: IdentifierMode;
  onModeChange: (m: IdentifierMode) => void;
  email: string;
  onEmailChange: (v: string) => void;
  phone: PhoneValue;
  onPhoneChange: (v: PhoneValue) => void;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="label mb-0">{mode === "email" ? "Email" : "Nomor HP"}</span>
        <div role="radiogroup" aria-label="Masuk dengan" className="flex rounded-full bg-silver-100 p-1">
          {(["email", "phone"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => onModeChange(m)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition duration-300 ${
                mode === m ? "bg-white text-ink-900 shadow-sm" : "text-silver-600 hover:text-ink-900"
              }`}
            >
              {m === "email" ? "Email" : "Nomor HP"}
            </button>
          ))}
        </div>
      </div>
      <input type="hidden" name="mode" value={mode} />
      {mode === "email" ? (
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="nama@email.com"
          maxLength={200}
          autoFocus={autoFocus}
          className="input"
        />
      ) : (
        <PhoneField name="phone" value={phone} onChange={onPhoneChange} />
      )}
      {mode === "phone" && (
        <p className="hint">Nomor HP yang sudah terverifikasi di akun Anda: Indonesia, Singapura, Taiwan, Australia, Hong Kong, atau Jepang.</p>
      )}
    </div>
  );
}

/** Password input with a show / hide toggle. */
export function PasswordInput({
  name,
  value,
  onChange,
  autoComplete,
  placeholder,
  invalid = false,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={128}
        className={`input pr-12 ${invalid ? "border-red-400" : ""}`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-silver-500 transition hover:text-ink-900"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}

/** Rough strength hint: length, letters + digits, mixed case / symbols. */
export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;
  let score = 0;
  if (value.length >= 8) score++;
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score++;
  if (value.length >= 12) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  const labels = ["Terlalu lemah", "Lemah", "Cukup", "Kuat", "Sangat kuat"];
  const colors = ["bg-red-400", "bg-red-400", "bg-amber-400", "bg-emerald-500", "bg-emerald-500"];
  return (
    <div className="mt-2.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 rounded-full transition-colors duration-500 ${i < score ? colors[score] : "bg-silver-200"}`} />
        ))}
      </div>
      <p className="mt-1.5 text-xs font-medium text-silver-600">
        {labels[score]} · minimal 8 karakter, berisi huruf dan angka
      </p>
    </div>
  );
}

/** Label + control + hint / error. `group` for several controls (renders a labelled group, not a <label>). */
export function Field({
  label,
  error,
  hint,
  optional = false,
  group = false,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  group?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="label">
        {label}
        {optional && <span className="ml-1 font-normal text-silver-500">(opsional)</span>}
      </span>
      {children}
      {hint && !error && <span className="hint block">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </>
  );
  return group ? (
    <div role="group" aria-label={label} className={`block ${className}`}>
      {body}
    </div>
  ) : (
    <label className={`block ${className}`}>{body}</label>
  );
}

export function FormAlert({ message, tone = "error" }: { message?: string; tone?: "error" | "info" }) {
  if (!message) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-2xl px-4 py-3 text-sm font-medium ${
        tone === "error" ? "bg-red-50 text-red-700" : "bg-brand-50 text-brand-800 ring-1 ring-brand-100"
      }`}
    >
      {message}
    </p>
  );
}
