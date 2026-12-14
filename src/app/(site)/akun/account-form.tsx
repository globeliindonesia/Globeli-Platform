"use client";

import { useActionState, type ReactNode } from "react";
import type { Customer } from "@/types/database";
import { IconCheck } from "@/components/site/icons";
import { updateAccount, type AccountState } from "./actions";

export function AccountForm({
  customer,
  countries,
}: {
  customer: Customer;
  countries: { code: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<AccountState, FormData>(updateAccount, {});
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nama lengkap" error={err.full_name}>
          <input name="full_name" defaultValue={customer.full_name ?? ""} autoComplete="name" className="input" maxLength={120} />
        </Field>
        <Field label="Email" error={err.email}>
          <input name="email" type="email" defaultValue={customer.email ?? ""} autoComplete="email" className="input" maxLength={200} />
        </Field>
        <Field label="Nomor HP / WhatsApp" error={err.phone}>
          <input
            name="phone"
            type="tel"
            defaultValue={customer.phone ?? ""}
            autoComplete="tel"
            className="input"
            placeholder="+62 812 3456 7890"
            maxLength={25}
          />
        </Field>
        <Field label="Negara tempat tinggal" error={err.country_code}>
          <select name="country_code" defaultValue={customer.country_code ?? "ID"} className="input">
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Alamat lengkap" error={err.address}>
        <textarea
          name="address"
          defaultValue={customer.address ?? ""}
          autoComplete="street-address"
          className="input min-h-[96px]"
          placeholder="Nama jalan, nomor, RT/RW, kelurahan, kecamatan"
          maxLength={1000}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
        <Field label="Kota" error={err.city}>
          <input name="city" defaultValue={customer.city ?? ""} autoComplete="address-level2" className="input" maxLength={120} />
        </Field>
        <Field label="Kode pos" error={err.postal_code}>
          <input name="postal_code" defaultValue={customer.postal_code ?? ""} autoComplete="postal-code" className="input" maxLength={12} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-2">
        <button type="submit" disabled={pending} className="btn-accent px-7 py-3">
          {pending ? "Menyimpan…" : "Simpan perubahan"}
        </button>
        {state.ok && !pending && (
          <span role="status" className="page-enter flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <IconCheck className="h-4 w-4" strokeWidth={2.4} />
            Tersimpan
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-sm font-medium text-red-600">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}
