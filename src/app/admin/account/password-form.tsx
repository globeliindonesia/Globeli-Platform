"use client";

import { useActionState } from "react";
import { changeOwnPassword, type PasswordState } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changeOwnPassword, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="label">Password saat ini</span>
        <input name="current" type="password" autoComplete="current-password" className="input" required />
      </label>
      <label className="block">
        <span className="label">Password baru</span>
        <input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={72} className="input" required />
        <span className="hint">Minimal 10 karakter, huruf dan angka.</span>
      </label>
      <label className="block">
        <span className="label">Ulangi password baru</span>
        <input name="repeat" type="password" autoComplete="new-password" minLength={10} maxLength={72} className="input" required />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Ganti password"}
        </button>
        {state.ok && <span className="text-sm text-emerald-700">Password diganti.</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
