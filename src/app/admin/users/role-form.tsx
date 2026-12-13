"use client";

import { useActionState } from "react";
import { APP_ROLES, type AppRole } from "@/types/database";
import { updateUserRole, type RoleState } from "./actions";

export function RoleForm({
  userId,
  role,
  disabled,
}: {
  userId: string;
  role: AppRole;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState<RoleState, FormData>(
    updateUserRole,
    {},
  );

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        disabled={disabled || pending}
        className="input w-32 py-1.5 capitalize"
        aria-label="Role"
      >
        {APP_ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {!disabled && (
        <button type="submit" disabled={pending} className="btn-secondary">
          {pending ? "…" : "Simpan"}
        </button>
      )}
      {state.ok && <span className="text-xs text-brand-700">Tersimpan</span>}
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
