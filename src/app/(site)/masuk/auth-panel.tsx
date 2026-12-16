"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { AddressFields, emptyAddressValues, switchCountry, type AddressValues } from "@/components/site/address-fields";
import { IconArrowRight, IconCheck } from "@/components/site/icons";
import { PhoneField } from "@/components/site/phone-field";
import { ADDRESS_FORMATS, SUPPORTED_COUNTRIES, type SupportedCountry } from "@/lib/intl-formats";
import { registerCustomer, startPasswordLogin, type AuthFormState } from "./actions";
import { Field, FormAlert, IdentifierInput, PasswordInput, PasswordStrength, type IdentifierMode, type PhoneValue } from "./fields";
import { OrDivider, SocialButtons } from "./social-buttons";

export type Tab = "masuk" | "daftar";

type Props = {
  initialTab: Tab;
  next: string;
  refCode: string;
  /** Error from the URL (OAuth callback etc.). */
  message?: string;
  /** Email / phone + password sign-in works on the server (service role + at least one code channel). */
  loginReady: boolean;
  /** Developer test accounts may sign in with a password even when loginReady is false (temporary). */
  testLogin?: boolean;
  /** Registration works (service role + email and phone codes). */
  signupReady: boolean;
};

/** "Masuk" / "Daftar" switch with both forms. The tab is mirrored in ?tab= so links can open "Daftar". */
export function AuthPanel({ initialTab, next, refCode, message, loginReady, testLogin = false, signupReady }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);

  function switchTo(t: Tab) {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "daftar") url.searchParams.set("tab", "daftar");
    else url.searchParams.delete("tab");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="card-float w-full rounded-[32px] p-6 sm:p-9">
      <div role="tablist" aria-label="Masuk atau daftar" className="relative grid grid-cols-2 rounded-2xl bg-silver-100 p-1.5">
        <span
          aria-hidden
          className="absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-xl bg-white shadow-[0_10px_24px_-14px_rgba(22,22,23,0.5)] transition-transform duration-500 ease-premium"
          style={{ transform: tab === "daftar" ? "translateX(100%)" : "none" }}
        />
        {(["masuk", "daftar"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => switchTo(t)}
            className={`relative z-10 rounded-xl py-2.5 text-sm font-semibold transition-colors duration-300 ${
              tab === t ? "text-ink-900" : "text-silver-600 hover:text-ink-900"
            }`}
          >
            {t === "masuk" ? "Masuk" : "Daftar"}
          </button>
        ))}
      </div>

      {refCode && (
        <p className="mt-6 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-700 ring-1 ring-brand-100">
          Kode undangan <span className="font-mono font-bold">{refCode}</span> akan dipakai otomatis saat Anda mendaftar.
        </p>
      )}

      <div key={tab} className="page-enter">
        {tab === "masuk" ? (
          <LoginForm next={next} refCode={refCode} message={message} ready={loginReady} testLogin={testLogin} onRegister={() => switchTo("daftar")} />
        ) : (
          <RegisterForm next={next} refCode={refCode} ready={signupReady} onLogin={() => switchTo("masuk")} />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Masuk */

function LoginForm({
  next,
  refCode,
  message,
  ready,
  testLogin,
  onRegister,
}: {
  next: string;
  refCode: string;
  message?: string;
  ready: boolean;
  testLogin: boolean;
  onRegister: () => void;
}) {
  const [state, action, pending] = useActionState(startPasswordLogin, {} as AuthFormState);
  const [mode, setMode] = useState<IdentifierMode>("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<PhoneValue>({ country: "ID", number: "" });
  const [password, setPassword] = useState("");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  }

  return (
    <>
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">Selamat datang kembali</h1>
      <p className="mt-2 text-sm text-silver-600">
        Masuk dengan email atau nomor HP dan password. Kami kirim kode verifikasi untuk memastikan itu Anda.
      </p>

      <div className="mt-6 space-y-3">
        <FormAlert message={state.error ?? message} />
        {!ready && <FormAlert tone="info" message="Masuk dengan email / nomor HP sedang disiapkan. Sementara, gunakan Google atau Facebook." />}
      </div>

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <input type="hidden" name="next" value={next} />
        <IdentifierInput
          mode={mode}
          onModeChange={setMode}
          email={email}
          onEmailChange={setEmail}
          phone={phone}
          onPhoneChange={setPhone}
        />
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="label mb-0">
              Password
            </label>
            <Link href={`/masuk/lupa-password?next=${encodeURIComponent(next)}`} className="text-xs font-semibold text-brand-600 hover:text-brand-700">
              Lupa password?
            </Link>
          </div>
          <PasswordInput name="password" value={password} onChange={setPassword} autoComplete="current-password" />
        </div>
        <button type="submit" disabled={pending || !(ready || testLogin)} className="btn-primary w-full py-3.5 text-[15px]">
          {pending ? "Memeriksa…" : "Masuk"}
          {!pending && <IconArrowRight className="h-4 w-4" />}
        </button>
      </form>

      <OrDivider label="atau masuk dengan" />
      <SocialButtons next={next} refCode={refCode} verb="Masuk" />
      <p className="mt-4 text-center text-xs leading-relaxed text-silver-500">
        Masuk dengan cara yang sama seperti saat mendaftar: akun Google tetap lewat Google, akun email / nomor HP tetap dengan password.
      </p>

      <p className="mt-7 text-center text-sm text-silver-600">
        Belum punya akun?{" "}
        <button type="button" onClick={onRegister} className="font-semibold text-ink-900 underline underline-offset-4">
          Daftar sekarang
        </button>
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ Daftar */

const STEPS = [
  { title: "Data diri", fields: ["full_name", "gender", "birth_place", "birth_date"] },
  { title: "Kontak & alamat", fields: ["email", "phone", "address."] },
  { title: "Keamanan", fields: ["password", "password_confirm", "referral_code", "agree"] },
] as const;

type Values = {
  full_name: string;
  gender: "" | "male" | "female";
  birth_place: string;
  birth_date: string;
  email: string;
  phone: PhoneValue;
  country: SupportedCountry;
  address: AddressValues;
  password: string;
  password_confirm: string;
  referral_code: string;
  agree: boolean;
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const stepOf = (key: string) => STEPS.findIndex((s) => s.fields.some((f) => (f.endsWith(".") ? key.startsWith(f) : key === f)));

/** Quick checks before "Lanjut"; the server validates everything again. */
function checkStep(step: number, v: Values): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0) {
    if (v.full_name.trim().length < 2) e.full_name = "Isi nama lengkap sesuai identitas.";
    if (!v.gender) e.gender = "Pilih jenis kelamin.";
    if (!v.birth_place.trim()) e.birth_place = "Isi tempat lahir.";
    if (!v.birth_date) e.birth_date = "Isi tanggal lahir.";
  }
  if (step === 1) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Isi email yang valid.";
    if (v.phone.number.replace(/\D/g, "").length < 6) e.phone = "Isi nomor HP.";
    if (v.address.address.trim().length < 5) e["address.address"] = "Isi alamat lengkap.";
    for (const f of ADDRESS_FORMATS[v.country].fields) {
      if (f.required && !v.address[f.key].trim()) e[`address.${f.key}`] ??= `Isi ${f.label.toLowerCase()}.`;
    }
  }
  if (step === 2) {
    if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) {
      e.password = "Minimal 8 karakter, berisi huruf dan angka.";
    } else if (v.password !== v.password_confirm) e.password_confirm = "Konfirmasi password belum sama.";
    if (!v.agree) e.agree = "Centang persetujuan syarat & ketentuan.";
  }
  return e;
}

function RegisterForm({ next, refCode, ready, onLogin }: { next: string; refCode: string; ready: boolean; onLogin: () => void }) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({
    full_name: "",
    gender: "",
    birth_place: "",
    birth_date: "",
    email: "",
    phone: { country: "ID", number: "" },
    country: "ID",
    address: emptyAddressValues(),
    password: "",
    password_confirm: "",
    referral_code: refCode,
    agree: false,
  });
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [state, action, pending] = useActionState(async (prev: AuthFormState, fd: FormData) => {
    const res = await registerCustomer(prev, fd);
    // Jump to the first step with a server-side error.
    const first = Object.keys(res.fieldErrors ?? {}).map(stepOf).filter((i) => i >= 0).sort()[0];
    if (first !== undefined) setStep(first);
    return res;
  }, {} as AuthFormState);

  const errors = { ...(state.fieldErrors ?? {}), ...clientErrors };
  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setClientErrors((e) => {
      const { [key as string]: _drop, ...rest } = e;
      void _drop;
      return rest;
    });
  };
  const today = todayIso();

  function goNext() {
    const e = checkStep(step, values);
    setClientErrors(e);
    if (Object.keys(e).length === 0) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < STEPS.length - 1) return goNext();
    const errs = checkStep(step, values);
    setClientErrors(errs);
    if (Object.keys(errs).length) return;
    const fd = new FormData();
    fd.set("next", next);
    fd.set("full_name", values.full_name);
    fd.set("gender", values.gender);
    fd.set("birth_place", values.birth_place);
    fd.set("birth_date", values.birth_date);
    fd.set("email", values.email);
    fd.set("phone_country", values.phone.country);
    fd.set("phone", values.phone.number);
    fd.set("address_country", values.country);
    for (const [k, v] of Object.entries(values.address)) fd.set(`address_${k}`, v);
    fd.set("password", values.password);
    fd.set("password_confirm", values.password_confirm);
    fd.set("referral_code", values.referral_code);
    if (values.agree) fd.set("agree", "on");
    startTransition(() => action(fd));
  }

  return (
    <>
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">Buat akun baru</h1>
      <p className="mt-2 text-sm text-silver-600">Isi data diri sekali saja. Setelah itu kami kirim kode untuk memverifikasi email dan nomor HP Anda.</p>

      {step === 0 && (
        <>
          <div className="mt-6">
            <SocialButtons next={next} refCode={refCode} verb="Daftar" />
            <p className="mt-3 text-center text-xs text-silver-500">Daftar lewat Google / Facebook: data diri diisi setelah masuk.</p>
          </div>
          <OrDivider label="atau isi form" />
        </>
      )}

      <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Langkah pendaftaran">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.title}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => i < step && setStep(i)}
                className="group w-full text-left disabled:cursor-default"
                aria-current={active ? "step" : undefined}
              >
                <span
                  className={`block h-1.5 rounded-full transition-colors duration-500 ${done || active ? "bg-brand-gradient" : "bg-silver-200"}`}
                />
                <span className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${active ? "text-ink-900" : done ? "text-ink-700" : "text-silver-500"}`}>
                  {done && <IconCheck className="h-3.5 w-3.5 text-brand-600" strokeWidth={3} />}
                  <span className="hidden sm:inline">{i + 1}.</span> {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 space-y-3">
        <FormAlert message={state.error} />
        {!ready && (
          <FormAlert tone="info" message="Pendaftaran dengan email / nomor HP sedang disiapkan. Sementara, daftar dengan Google atau Facebook." />
        )}
      </div>

      <form onSubmit={submit} className="mt-6" noValidate>
        <div key={step} className="page-enter space-y-5">
          {step === 0 && (
            <>
              <Field label="Nama lengkap" error={errors.full_name} hint="Sesuai KTP / paspor, untuk pengiriman dan pembayaran.">
                <input
                  value={values.full_name}
                  onChange={(e) => set("full_name", e.target.value)}
                  autoComplete="name"
                  maxLength={120}
                  className="input"
                  placeholder="Nama sesuai identitas"
                />
              </Field>
              <Field label="Jenis kelamin" error={errors.gender} group>
                <div role="radiogroup" aria-label="Jenis kelamin" className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ["male", "Laki-laki"],
                      ["female", "Perempuan"],
                    ] as const
                  ).map(([value, label]) => {
                    const on = values.gender === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => set("gender", value)}
                        className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold transition duration-300 ${
                          on ? "border-ink-900 bg-ink-900 text-white" : "border-silver-300 bg-white text-ink-800 hover:border-silver-400"
                        }`}
                      >
                        {label}
                        <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${on ? "border-white" : "border-silver-400"}`}>
                          {on && <span className="h-2 w-2 rounded-full bg-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Tempat lahir" error={errors.birth_place}>
                  <input
                    value={values.birth_place}
                    onChange={(e) => set("birth_place", e.target.value)}
                    maxLength={120}
                    className="input"
                    placeholder="Kota kelahiran"
                  />
                </Field>
                <Field label="Tanggal lahir" error={errors.birth_date}>
                  <input
                    type="date"
                    value={values.birth_date}
                    onChange={(e) => set("birth_date", e.target.value)}
                    min="1900-01-01"
                    max={today}
                    autoComplete="bday"
                    className="input"
                  />
                </Field>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <Field label="Email" error={errors.email} hint="Untuk masuk, kode verifikasi, dan info pesanan.">
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={values.email}
                  onChange={(e) => set("email", e.target.value)}
                  maxLength={200}
                  className="input"
                  placeholder="nama@email.com"
                />
              </Field>
              <Field label="Nomor HP (WhatsApp)" error={errors.phone} hint="Untuk masuk dan menerima kode lewat SMS atau WhatsApp." group>
                <PhoneField name="phone" value={values.phone} onChange={(v) => set("phone", v)} invalid={Boolean(errors.phone)} />
              </Field>
              <Field label="Alamat lengkap" error={errors["address.country"]} hint="Alamat utama untuk pengiriman. Bisa ditambah lagi nanti di akun." group>
                <div role="radiogroup" aria-label="Negara alamat" className="flex flex-wrap gap-2">
                  {SUPPORTED_COUNTRIES.map((code) => {
                    const on = values.country === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => {
                          setValues((v) => ({ ...v, country: code, address: { ...v.address, ...switchCountry(v.address, code) } }));
                        }}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition duration-300 ${
                          on ? "border-ink-900 bg-ink-900 text-white" : "border-silver-300 bg-white text-ink-700 hover:border-silver-400"
                        }`}
                      >
                        {ADDRESS_FORMATS[code].name}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <AddressFields
                country={values.country}
                values={values.address}
                errors={errors}
                prefix="address."
                onChange={(patch) => {
                  setValues((v) => ({ ...v, address: { ...v.address, ...patch } }));
                  setClientErrors((e) => {
                    const rest = { ...e };
                    for (const k of Object.keys(patch)) delete rest[`address.${k}`];
                    return rest;
                  });
                }}
              />
            </>
          )}

          {step === 2 && (
            <>
              <Field label="Password" error={errors.password}>
                <PasswordInput
                  name="password"
                  value={values.password}
                  onChange={(v) => set("password", v)}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  invalid={Boolean(errors.password)}
                />
                <PasswordStrength value={values.password} />
              </Field>
              <Field label="Ulangi password" error={errors.password_confirm}>
                <PasswordInput
                  name="password_confirm"
                  value={values.password_confirm}
                  onChange={(v) => set("password_confirm", v)}
                  autoComplete="new-password"
                  invalid={Boolean(errors.password_confirm)}
                />
              </Field>
              <Field label="Kode referral" optional error={errors.referral_code} hint="Dapat kode dari teman? Anda berdua bisa dapat poin.">
                <input
                  value={values.referral_code}
                  onChange={(e) => set("referral_code", e.target.value.toUpperCase())}
                  maxLength={12}
                  className="input font-mono uppercase tracking-widest"
                  placeholder="BL7KQ2XM"
                />
              </Field>
              <div>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-silver-50 p-4 ring-1 ring-silver-200">
                  <input
                    type="checkbox"
                    checked={values.agree}
                    onChange={(e) => set("agree", e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#ff7401]"
                  />
                  <span className="text-sm leading-relaxed text-ink-700">
                    Saya setuju dengan{" "}
                    <Link href="/syarat-ketentuan" target="_blank" className="font-semibold text-ink-900 underline underline-offset-4">
                      syarat &amp; ketentuan
                    </Link>{" "}
                    dan data saya dipakai untuk memproses pesanan.
                  </span>
                </label>
                {errors.agree && <span className="mt-1.5 block text-xs font-medium text-red-600">{errors.agree}</span>}
              </div>
            </>
          )}
        </div>

        <div className="mt-8 flex items-center gap-3">
          {step > 0 && (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-secondary px-5 py-3">
              Kembali
            </button>
          )}
          <button type="submit" disabled={pending || (step === STEPS.length - 1 && !ready)} className="btn-accent flex-1 py-3.5 text-[15px]">
            {step < STEPS.length - 1 ? "Lanjut" : pending ? "Membuat akun…" : "Daftar & verifikasi"}
            {!pending && <IconArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </form>

      <p className="mt-7 text-center text-sm text-silver-600">
        Sudah punya akun?{" "}
        <button type="button" onClick={onLogin} className="font-semibold text-ink-900 underline underline-offset-4">
          Masuk
        </button>
      </p>
    </>
  );
}
