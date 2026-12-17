"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { ICheck, IX } from "./icons";

/** Result every portal form action returns. */
export type FormState = { ok?: boolean; error?: string; message?: string };

/**
 * useActionState with a submit handler that keeps the typed values (React 19 resets a form after an action
 * passed to `action=`). `run` submits a FormData built by hand.
 */
export function useFormAction<S extends FormState = FormState>(
  fn: (prev: Awaited<S>, fd: FormData) => Promise<S>,
  initial?: Awaited<S>,
) {
  const [state, action, pending] = useActionState<S, FormData>(fn, initial ?? ({} as Awaited<S>));
  const run = (fd: FormData) => startTransition(() => action(fd));
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    run(new FormData(e.currentTarget));
  };
  return { state, pending, onSubmit, run };
}

export function Feedback({ state, className = "" }: { state: FormState; className?: string }) {
  if (state.error) {
    return (
      <span role="alert" className={`inline-flex items-start gap-1.5 text-sm font-medium text-red-600 ${className}`}>
        <IX className="mt-0.5 h-4 w-4 shrink-0" />
        {state.error}
      </span>
    );
  }
  if (state.ok) {
    return (
      <span role="status" className={`inline-flex items-start gap-1.5 text-sm font-medium text-emerald-700 ${className}`}>
        <ICheck className="mt-0.5 h-4 w-4 shrink-0" />
        {state.message ?? "Tersimpan."}
      </span>
    );
  }
  return null;
}

export function Field({
  label,
  hint,
  children,
  className = "",
  optional = false,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {optional && <span className="ml-1.5 text-xs font-medium text-silver-500">opsional</span>}
      </span>
      {children}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

/** Card section with a spaced-caps title. */
export function Panel({
  title,
  description,
  children,
  actions,
  className = "",
  tone = "default",
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
  tone?: "default" | "danger";
}) {
  return (
    <section className={`card-float rounded-[24px] p-5 sm:p-6 ${tone === "danger" ? "ring-red-100" : ""} ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={`text-xs font-semibold uppercase tracking-[0.2em] ${tone === "danger" ? "text-red-600" : "text-silver-500"}`}
          >
            {title}
          </h2>
          {description && <p className="mt-1.5 text-sm leading-relaxed text-silver-600">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** A random, readable password (no look-alike characters). */
export function randomPassword(length = 10): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
