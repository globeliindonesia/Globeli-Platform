"use client";

import { useActionState, useState } from "react";
import { PERMISSION_GROUPS, PERMISSIONS } from "@/lib/permissions";
import type { StaffRole } from "@/types/database";
import {
  createStaff,
  deleteRole,
  deleteStaff,
  resetPassword,
  saveEmailDomain,
  saveRole,
  setOwner,
  updateStaff,
  type StaffFormState,
} from "./actions";

type RoleOption = Pick<StaffRole, "id" | "name">;

function Feedback({ state }: { state: StaffFormState }) {
  if (state.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state.ok) return <span className="text-sm text-emerald-700">{state.message ?? "Tersimpan."}</span>;
  return null;
}

function randomPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  const body = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return `${body}${(bytes[0] % 8) + 2}`;
}

function PasswordInput({ name = "password", label }: { name?: string; label: string }) {
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="flex gap-2">
        <input
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          className="input font-mono"
          required
        />
        <button
          type="button"
          onClick={() => {
            setValue(randomPassword());
            setVisible(true);
          }}
          className="btn-secondary shrink-0 whitespace-nowrap"
        >
          Buat acak
        </button>
      </div>
      <span className="hint">Minimal 10 karakter, huruf dan angka. Orangnya bisa menggantinya di menu Akun saya.</span>
    </label>
  );
}

export function AddStaffForm({ roles, enabled, domain }: { roles: RoleOption[]; enabled: boolean; domain: string | null }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(createStaff, {});
  const [key, setKey] = useState(0);
  if (!enabled) {
    return (
      <div className="rounded-2xl border border-dashed border-silver-300 bg-white p-5 text-sm leading-relaxed text-silver-700">
        <p className="font-semibold text-ink-900">Tambah akun dari CMS belum aktif</p>
        <p className="mt-1">
          Isi environment variable <span className="font-mono">SUPABASE_SECRET_KEY</span> di Vercel (Settings → Environment Variables,
          tipe Sensitive), lalu redeploy. Sementara itu: buat akun di Supabase → Authentication → Users → Add user (centang Auto
          Confirm User). Akunnya muncul di daftar di bawah dan bisa diberi role di sini.
        </p>
      </div>
    );
  }
  return (
    <form key={key} action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="label">Nama</span>
        <input name="full_name" maxLength={120} className="input" required placeholder="Nama staf" />
      </label>
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" maxLength={200} className="input" required placeholder={domain ? `nama@${domain}` : "nama@email.com"} />
      </label>
      <PasswordInput label="Password sementara" />
      <label className="block">
        <span className="label">Role</span>
        <select name="role_id" className="input" required defaultValue="">
          <option value="" disabled>
            Pilih role
          </option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className="btn-accent">
          {pending ? "Membuat…" : "Buat akun staf"}
        </button>
        {state.ok && (
          <button type="button" onClick={() => setKey((k) => k + 1)} className="text-sm font-semibold text-ink-800 underline">
            Tambah lagi
          </button>
        )}
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Role, name, master status, password reset and deletion for one staff member. */
export function StaffManager({
  staff,
  roles,
  isSelf,
  accountsEnabled,
}: {
  staff: { id: string; full_name: string | null; email: string | null; staff_role_id: string | null; is_owner: boolean };
  roles: RoleOption[];
  isSelf: boolean;
  accountsEnabled: boolean;
}) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(updateStaff, {});
  const [ownerState, ownerAction, ownerPending] = useActionState<StaffFormState, FormData>(setOwner, {});
  const [pwState, pwAction, pwPending] = useActionState<StaffFormState, FormData>(resetPassword, {});
  const [delState, delAction, delPending] = useActionState<StaffFormState, FormData>(deleteStaff, {});
  const name = staff.full_name || staff.email || "akun ini";

  return (
    <div className="space-y-5">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="id" value={staff.id} />
        <label className="block">
          <span className="label">Nama</span>
          <input name="full_name" defaultValue={staff.full_name ?? ""} maxLength={120} className="input" required />
        </label>
        <label className="block">
          <span className="label">Role</span>
          <select name="role_id" defaultValue={staff.staff_role_id ?? ""} className="input">
            <option value="">Tanpa akses</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "…" : "Simpan"}
        </button>
        <div className="sm:col-span-3">
          <Feedback state={state} />
          {staff.is_owner && <p className="text-xs text-silver-500">Akun master selalu punya semua izin, apa pun role-nya.</p>}
        </div>
      </form>

      <div className="grid gap-4 border-t border-silver-200 pt-5 md:grid-cols-2">
        <form
          action={ownerAction}
          onSubmit={(e) => {
            const msg = staff.is_owner
              ? `Cabut status master dari ${name}?`
              : `Jadikan ${name} akun master? Master bisa mengatur semua staf, role dan izin, termasuk akun Anda.`;
            if (!confirm(msg)) e.preventDefault();
          }}
          className="space-y-2"
        >
          <input type="hidden" name="id" value={staff.id} />
          <input type="hidden" name="owner" value={staff.is_owner ? "0" : "1"} />
          <p className="text-sm font-semibold text-ink-900">Akun master</p>
          <p className="text-xs text-silver-600">Master punya semua izin dan mengatur staf, role serta email perusahaan.</p>
          <button type="submit" disabled={ownerPending} className="btn-secondary">
            {staff.is_owner ? "Cabut status master" : "Jadikan master"}
          </button>
          <div>
            <Feedback state={ownerState} />
          </div>
        </form>

        {!isSelf && accountsEnabled && (
          <form action={pwAction} className="space-y-2">
            <input type="hidden" name="id" value={staff.id} />
            <PasswordInput label="Reset password" />
            <button type="submit" disabled={pwPending} className="btn-secondary">
              {pwPending ? "…" : "Ganti password"}
            </button>
            <div>
              <Feedback state={pwState} />
            </div>
          </form>
        )}
      </div>

      {!isSelf && accountsEnabled && (
        <form
          action={delAction}
          onSubmit={(e) => {
            if (!confirm(`Hapus akun ${name} secara permanen? Riwayat chat dan catatan tetap ada.`)) e.preventDefault();
          }}
          className="flex flex-wrap items-center gap-3 border-t border-silver-200 pt-4"
        >
          <input type="hidden" name="id" value={staff.id} />
          <button type="submit" disabled={delPending} className="text-sm font-semibold text-red-600 hover:underline">
            {delPending ? "Menghapus…" : "Hapus akun"}
          </button>
          <span className="text-xs text-silver-500">Untuk sementara, cukup pilih role &quot;Tanpa akses&quot;.</span>
          <Feedback state={delState} />
        </form>
      )}
    </div>
  );
}

export function EmailDomainForm({ domain }: { domain: string | null }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(saveEmailDomain, {});
  const needsConfirm = state.error?.includes("Centang konfirmasi");
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="label">Domain email perusahaan</span>
        <div className="flex items-center gap-2">
          <span className="text-silver-500">@</span>
          <input name="domain" defaultValue={domain ?? ""} maxLength={100} className="input" placeholder="borderlink.id" />
        </div>
        <span className="hint">Kosongkan agar semua email boleh. Akun master tetap bisa masuk dengan email apa pun.</span>
      </label>
      {needsConfirm && (
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" name="confirm" value="1" className="size-4 accent-brand-600" />
          Ya, cabut akses staf di luar domain ini
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "…" : "Simpan"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Create (no `role`) or edit a role: name, description, permission checkboxes. */
export function RoleForm({ role, staffCount = 0 }: { role?: StaffRole; staffCount?: number }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(saveRole, {});
  const [delState, delAction, delPending] = useActionState<StaffFormState, FormData>(deleteRole, {});
  const [checked, setChecked] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        {role && <input type="hidden" name="id" value={role.id} />}
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <label className="block">
            <span className="label">Nama role</span>
            <input name="name" defaultValue={role?.name} maxLength={60} className="input" required placeholder="mis. Admin gudang" />
          </label>
          <label className="block">
            <span className="label">Deskripsi (opsional)</span>
            <input name="description" defaultValue={role?.description ?? ""} maxLength={300} className="input" />
          </label>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {PERMISSION_GROUPS.map((group) => (
            <fieldset key={group} className="space-y-2">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-silver-500">{group}</legend>
              {PERMISSIONS.filter((p) => p.group === group).map((p) => (
                <label
                  key={p.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                    checked.has(p.key) ? "border-ink-900 bg-white" : "border-silver-200 bg-silver-50 hover:border-silver-400"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="permissions"
                    value={p.key}
                    checked={checked.has(p.key)}
                    onChange={() => toggle(p.key)}
                    className="mt-0.5 size-4 accent-brand-600"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">{p.label}</span>
                    <span className="block text-xs leading-relaxed text-silver-600">{p.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={role ? "btn-primary" : "btn-accent"}>
            {pending ? "Menyimpan…" : role ? "Simpan role" : "Buat role"}
          </button>
          <span className="text-xs text-silver-500">{checked.size} izin dipilih</span>
          <Feedback state={state} />
        </div>
      </form>
      {role && (
        <form
          action={delAction}
          onSubmit={(e) => {
            if (!confirm(`Hapus role "${role.name}"?`)) e.preventDefault();
          }}
          className="flex flex-wrap items-center gap-3 border-t border-silver-200 pt-3"
        >
          <input type="hidden" name="id" value={role.id} />
          <button
            type="submit"
            disabled={delPending || staffCount > 0}
            className="text-sm font-semibold text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-silver-400 disabled:no-underline"
          >
            Hapus role
          </button>
          {staffCount > 0 && <span className="text-xs text-silver-500">Dipakai {staffCount} staf, pindahkan dulu ke role lain.</span>}
          <Feedback state={delState} />
        </form>
      )}
    </div>
  );
}

export function NewRoleButton() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-accent">
        + Role baru
      </button>
    );
  }
  return (
    <div className="card-float rounded-[22px] p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="font-semibold text-ink-900">Role baru</p>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-silver-600 hover:text-ink-900">
          Tutup
        </button>
      </div>
      <RoleForm />
    </div>
  );
}
