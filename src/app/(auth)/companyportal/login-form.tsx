"use client";

import { useActionState, useState } from "react";
import { IEye, IEyeOff, ILock, IUser } from "@/components/portal/icons";
import { signIn, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(signIn, {});
  const [visible, setVisible] = useState(false);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      <div>
        <label htmlFor="login" className="label">
          ID pegawai atau email
        </label>
        <div className="relative">
          <IUser className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
          <input
            id="login"
            name="login"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={state.login}
            className="input pl-10"
            placeholder="BL-0001 atau nama@borderlink.id"
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <div className="relative">
          <ILock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            className="input pr-11 pl-10"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1.5 text-silver-500 transition hover:bg-silver-100 hover:text-ink-800"
          >
            {visible ? <IEyeOff className="h-4 w-4" /> : <IEye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {state.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full py-3">
        {pending ? "Memproses…" : "Masuk"}
      </button>
    </form>
  );
}
