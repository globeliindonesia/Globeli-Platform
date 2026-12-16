"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { IconArrowRight } from "@/components/site/icons";
import { startPasswordReset, type AuthFormState } from "../actions";
import { FormAlert, IdentifierInput, type IdentifierMode, type PhoneValue } from "../fields";

export function ResetStartForm({ ready }: { ready: boolean }) {
  const [state, action, pending] = useActionState(startPasswordReset, {} as AuthFormState);
  const [mode, setMode] = useState<IdentifierMode>("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<PhoneValue>({ country: "ID", number: "" });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={submit} className="card-float space-y-5 rounded-[28px] p-6 sm:p-8" noValidate>
      <FormAlert message={state.error} />
      {!ready && <FormAlert tone="info" message="Fitur ini sedang disiapkan. Silakan coba lagi nanti." />}
      <IdentifierInput mode={mode} onModeChange={setMode} email={email} onEmailChange={setEmail} phone={phone} onPhoneChange={setPhone} autoFocus />
      <button type="submit" disabled={pending || !ready} className="btn-primary w-full py-3.5 text-[15px]">
        {pending ? "Memeriksa…" : "Kirim kode"}
        {!pending && <IconArrowRight className="h-4 w-4" />}
      </button>
      <p className="text-center text-sm text-silver-600">
        Ingat password Anda?{" "}
        <Link href="/masuk" className="font-semibold text-ink-900 underline underline-offset-4">
          Kembali masuk
        </Link>
      </p>
    </form>
  );
}
