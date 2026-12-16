"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { IconArrowRight } from "@/components/site/icons";
import { OtpCard } from "@/components/site/otp-card";
import { cancelPendingStep, completePasswordReset, confirmStepCode, sendStepCode, type AuthFormState } from "../actions";
import { Field, FormAlert, PasswordInput, PasswordStrength } from "../fields";

/** A code card for the pending sign-in / sign-up / reset step (the server knows the target). */
export function StepOtpCard({
  channel,
  title,
  target,
  verified,
  available,
  autoSend,
}: {
  channel: "email" | "phone";
  title: string;
  target: string;
  verified: boolean;
  available: boolean;
  autoSend?: boolean;
}) {
  return (
    <OtpCard
      kind={channel}
      title={title}
      target={target}
      verified={verified}
      available={available}
      autoSend={autoSend}
      unavailableText={`Kode lewat ${channel === "email" ? "email" : "SMS / WhatsApp"} sedang disiapkan. Silakan coba lagi nanti.`}
      onSend={(via) => sendStepCode(channel, via)}
      onVerify={(code) => confirmStepCode(channel, code)}
    />
  );
}

/** New password after the reset code was confirmed. */
export function NewPasswordForm() {
  const [state, action, pending] = useActionState(completePasswordReset, {} as AuthFormState);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={submit} className="card-float space-y-5 rounded-[24px] p-6 sm:p-7" noValidate>
      <FormAlert message={state.error} />
      <Field label="Password baru" error={state.fieldErrors?.password}>
        <PasswordInput
          name="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="Minimal 8 karakter"
          invalid={Boolean(state.fieldErrors?.password)}
        />
        <PasswordStrength value={password} />
      </Field>
      <Field label="Ulangi password baru" error={state.fieldErrors?.password_confirm}>
        <PasswordInput
          name="password_confirm"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          invalid={Boolean(state.fieldErrors?.password_confirm)}
        />
      </Field>
      <button type="submit" disabled={pending} className="btn-accent w-full py-3.5 text-[15px]">
        {pending ? "Menyimpan…" : "Simpan & masuk"}
        {!pending && <IconArrowRight className="h-4 w-4" />}
      </button>
    </form>
  );
}

export function CancelStepButton({ label, tab = "masuk" }: { label: string; tab?: "masuk" | "daftar" }) {
  return (
    <button type="button" onClick={() => startTransition(() => cancelPendingStep(tab))} className="font-semibold text-silver-600 underline underline-offset-4 hover:text-ink-900">
      {label}
    </button>
  );
}
