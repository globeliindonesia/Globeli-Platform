"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconCheck } from "@/components/site/icons";

type Result = { ok?: true; error?: string };

export type OtpCardProps = {
  kind: "email" | "phone";
  title: string;
  target: string;
  verified: boolean;
  /** Provider configured on the server. */
  available: boolean;
  /** Send the first code as soon as the card mounts. */
  autoSend?: boolean;
  /** Server action wrappers: send a code (via = SMS / WhatsApp for phones) and check it. */
  onSend: (via: "sms" | "whatsapp") => Promise<Result>;
  onVerify: (code: string) => Promise<Result>;
  /** Shown while unavailable. */
  unavailableText?: string;
  /** Badge texts. */
  doneLabel?: string;
  todoLabel?: string;
};

const RESEND_SEC = 60;

/**
 * One email address or phone number to confirm with a 6-digit code: send (SMS / WhatsApp choice for
 * phones), type the code (checked automatically at 6 digits), resend after a countdown.
 */
export function OtpCard({
  kind,
  title,
  target,
  verified,
  available,
  autoSend = false,
  onSend,
  onVerify,
  unavailableText,
  doneLabel = "Terverifikasi",
  todoLabel = "Belum diverifikasi",
}: OtpCardProps) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(verified);
  const [countdown, setCountdown] = useState(0);
  const [channel, setChannel] = useState<"sms" | "whatsapp">("whatsapp");
  const [pending, start] = useTransition();
  const autoSent = useRef(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  function send(via = channel) {
    setError(null);
    start(async () => {
      const res = await onSend(via);
      if (res.error) {
        setError(res.error);
        const wait = res.error.match(/Tunggu (\d+) detik/);
        if (wait) {
          setSent(true);
          setCountdown(Number(wait[1]));
        }
        return;
      }
      setSent(true);
      setCountdown(RESEND_SEC);
    });
  }

  function verify(value: string) {
    setError(null);
    start(async () => {
      const res = await onVerify(value);
      if (res.error) {
        setError(res.error);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  // Auto-send once (guards against React's double effects in development).
  useEffect(() => {
    if (autoSend && available && !verified && !autoSent.current) {
      autoSent.current = true;
      send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`card-float rounded-[24px] p-6 transition duration-700 ease-premium sm:p-7 ${
        done ? "ring-2 ring-emerald-200" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">{title}</p>
          <p className="mt-1 truncate font-display text-lg font-bold text-ink-900">{target}</p>
        </div>
        {done ? (
          <span className="page-enter inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            <IconCheck className="h-3.5 w-3.5" strokeWidth={3} />
            {doneLabel}
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">{todoLabel}</span>
        )}
      </div>

      {!done && !available && (
        <p className="mt-4 rounded-2xl bg-silver-100 px-4 py-3 text-sm text-silver-600">
          {unavailableText ??
            `Verifikasi ${kind === "email" ? "email" : "nomor HP"} sedang disiapkan. Anda bisa melanjutkan dulu dan verifikasi nanti dari halaman akun.`}
        </p>
      )}

      {!done && available && (
        <div className="mt-5">
          {!sent ? (
            <div className="flex flex-wrap items-center gap-3">
              {kind === "phone" && (
                <div role="radiogroup" aria-label="Kirim lewat" className="flex rounded-full bg-silver-100 p-1">
                  {(["whatsapp", "sms"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={channel === c}
                      onClick={() => setChannel(c)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        channel === c ? "bg-white text-ink-900 shadow-sm" : "text-silver-600"
                      }`}
                    >
                      {c === "whatsapp" ? "WhatsApp" : "SMS"}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => send()} disabled={pending} className="btn-accent">
                {pending ? "Mengirim…" : "Kirim kode"}
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm text-silver-600">
                Masukkan 6 angka yang kami kirim ke{" "}
                {kind === "email" ? "email Anda" : channel === "whatsapp" ? "WhatsApp Anda" : "nomor Anda lewat SMS"}.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  value={code}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setCode(v);
                    if (v.length === 6) verify(v);
                  }}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label="Kode verifikasi"
                  placeholder="••••••"
                  className="input w-44 text-center font-mono text-xl font-bold tracking-[0.5em]"
                />
                <button type="button" onClick={() => verify(code)} disabled={pending || code.length !== 6} className="btn-primary">
                  {pending ? "Memeriksa…" : "Verifikasi"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {countdown > 0 ? (
                  <span className="tabular-nums text-silver-500">Kirim ulang dalam {countdown} detik</span>
                ) : (
                  <button type="button" onClick={() => send()} disabled={pending} className="font-semibold text-brand-600 hover:text-brand-700">
                    Kirim ulang kode
                  </button>
                )}
                {kind === "phone" && countdown <= 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const other = channel === "whatsapp" ? "sms" : "whatsapp";
                      setChannel(other);
                      send(other);
                    }}
                    disabled={pending}
                    className="font-semibold text-silver-600 hover:text-ink-900"
                  >
                    Kirim lewat {channel === "whatsapp" ? "SMS" : "WhatsApp"}
                  </button>
                )}
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
