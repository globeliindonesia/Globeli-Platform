"use client";

import { useState, useTransition, type ReactNode } from "react";
import { AvatarPicker } from "@/components/portal/avatar-picker";
import { Feedback, Field, randomPassword, useFormAction, type FormState } from "@/components/portal/form-ui";
import { ICheck, ICopy, ICrown, IEye, IEyeOff, IKey, ILock, IShield, ISparkle, IUser } from "@/components/portal/icons";
import { PERMISSION_GROUPS, PERMISSIONS } from "@/lib/permissions";
import type { Gender, PortalRank } from "@/types/database";
import {
  createAccount,
  deleteAccount,
  deletePosition,
  movePosition,
  resetAccountPassword,
  revealPassword,
  saveAccount,
  saveEmailDomain,
  savePosition,
  setAccountAvatar,
  setActive,
} from "./actions";

export type PositionOption = { id: string; name: string; description?: string | null };
export type FunctionOption = { id: string; name: string; description: string; permissions: string[]; managerName: string | null };
export type DepartmentOption = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  headName: string | null;
  functions: FunctionOption[];
};
export type AccountData = {
  id: string;
  email: string | null;
  full_name: string | null;
  employee_code: string | null;
  position_id: string | null;
  /** Name of the account's title (a preset or one typed by hand). */
  position_name?: string | null;
  department_id: string | null;
  function_id: string | null;
  permissions_override: string[] | null;
  join_date: string | null;
  birth_place: string | null;
  birth_date: string | null;
  phone: string | null;
  bio: string | null;
  gender: Gender | null;
  rank: PortalRank;
};

const PERMISSION_LABEL = new Map<string, string>(PERMISSIONS.map((p) => [p.key, p.label]));

function SectionTitle({ icon, title, description }: { icon: ReactNode; title: string; description?: string }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-silver-100 text-ink-800">{icon}</span>
      <div>
        <h2 className="font-semibold text-ink-900">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-silver-600">{description}</p>}
      </div>
    </div>
  );
}

/** Suggested email name from a full name: "Rina Ayu Lestari" → "rina.lestari" (for nama@domain). */
function suggestEmailName(name: string): string {
  const parts = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  const base = parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0];
  return base.slice(0, 30).replace(/[._]+$/, "");
}

/** Business permissions as checkboxes; `only` limits the list (a head may hand out only what they hold). */
export function PermissionChecklist({
  selected,
  onToggle,
  only,
}: {
  selected: Set<string>;
  onToggle: (key: string) => void;
  only?: readonly string[];
}) {
  const list = only ? PERMISSIONS.filter((p) => only.includes(p.key)) : PERMISSIONS;
  const groups = PERMISSION_GROUPS.filter((g) => list.some((p) => p.group === g));
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {groups.map((group) => (
        <fieldset key={group} className="space-y-2">
          <legend className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-silver-500">{group}</legend>
          {list.filter((p) => p.group === group).map((p) => {
            const on = selected.has(p.key);
            return (
              <label
                key={p.key}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                  on ? "border-ink-900 bg-white shadow-sm" : "border-silver-200 bg-silver-50 hover:border-silver-400"
                }`}
              >
                <input
                  type="checkbox"
                  name="permissions"
                  value={p.key}
                  checked={on}
                  onChange={() => onToggle(p.key)}
                  className="mt-0.5 size-4 accent-brand-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{p.label}</span>
                  <span className="block text-xs leading-relaxed text-silver-600">{p.description}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

export function useToggleSet(initial: string[]) {
  const [set, setSet] = useState<Set<string>>(new Set(initial));
  const toggle = (key: string) =>
    setSet((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return [set, toggle] as const;
}

/** Department (its access is set on the Departemen page) plus, optionally, a custom list for this one account. */
function Chips({ permissions }: { permissions: string[] }) {
  if (permissions.length === 0) return null;
  return (
    <span className="mt-2 flex flex-wrap gap-1">
      {permissions.map((p) => (
        <span key={p} className="rounded-full bg-silver-100 px-2 py-0.5 text-[11px] font-medium text-ink-800">
          {PERMISSION_LABEL.get(p) ?? p}
        </span>
      ))}
    </span>
  );
}

function AccessPicker({
  departments,
  departmentId,
  functionId,
  custom,
}: {
  departments: DepartmentOption[];
  departmentId: string | null;
  functionId: string | null;
  custom: string[] | null;
}) {
  const [mode, setMode] = useState<"department" | "custom">(custom ? "custom" : "department");
  const [selected, setSelected] = useState(departmentId ?? "");
  const [fn, setFn] = useState(functionId ?? "");
  const dept = departments.find((d) => d.id === selected);
  const current = dept?.functions.find((f) => f.id === fn);
  const [perms, toggle] = useToggleSet(
    custom ??
      departments.flatMap((d) => d.functions).find((f) => f.id === functionId)?.permissions ??
      departments.find((d) => d.id === departmentId)?.permissions ??
      [],
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2">
        {[{ id: "", name: "Tanpa departemen", description: "Langsung di bawah Executive Lead.", permissions: [], headName: null, functions: [] }, ...departments].map(
          (d) => {
            const on = selected === d.id;
            return (
              <label
                key={d.id || "none"}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                  on ? "border-ink-900 bg-white shadow-sm" : "border-silver-200 bg-silver-50 hover:border-silver-400"
                }`}
              >
                <input
                  type="radio"
                  name="department_id"
                  value={d.id}
                  checked={on}
                  onChange={() => {
                    setSelected(d.id);
                    setFn("");
                  }}
                  className="mt-1 size-4 accent-brand-600"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-900">{d.name}</span>
                  <span className="block text-xs text-silver-600">
                    {d.headName
                      ? `Kepala: ${d.headName}`
                      : d.functions.length > 0
                        ? `Fungsi: ${d.functions.map((f) => f.name).join(", ")}`
                        : d.description}
                  </span>
                  <Chips permissions={d.permissions} />
                </span>
              </label>
            );
          },
        )}
      </div>

      {dept && dept.functions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink-900">Fungsi di {dept.name}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[{ id: "", name: "Tanpa fungsi", description: "", permissions: dept.permissions, managerName: null }, ...dept.functions].map((f) => {
              const on = fn === f.id;
              return (
                <label
                  key={f.id || "none"}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                    on ? "border-ink-900 bg-white shadow-sm" : "border-silver-200 bg-silver-50 hover:border-silver-400"
                  }`}
                >
                  <input
                    type="radio"
                    name="function_id"
                    value={f.id}
                    checked={on}
                    onChange={() => setFn(f.id)}
                    className="mt-1 size-4 accent-brand-600"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink-900">{f.name}</span>
                    <span className="block text-xs text-silver-600">
                      {f.id ? (f.managerName ? `Manager: ${f.managerName}` : "Belum ada manager") : "Akses departemen"}
                    </span>
                    <Chips permissions={f.permissions} />
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <input type="hidden" name="access" value={mode} />
        <p className="mb-2 text-sm font-semibold text-ink-900">Menu kerja</p>
        <div className="inline-flex rounded-full bg-silver-100 p-1">
          {(
            [
              ["department", current ? `Ikuti fungsi ${current.name}` : "Ikuti departemen"],
              ["custom", "Atur khusus akun ini"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                mode === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600 hover:text-ink-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {mode === "department" ? (
        <p className="text-xs text-silver-500">
          Akun ini membuka menu kerja {current ? `fungsi ${current.name}` : "departemennya"}. Ubah aksesnya di halaman Departemen;
          semua anggotanya ikut berubah.
        </p>
      ) : (
        <>
          <PermissionChecklist selected={perms} onToggle={toggle} />
          <p className="text-xs text-silver-500">
            {perms.size} izin dipilih. Akses khusus hanya untuk akun ini; perubahan akses departemen tidak memengaruhinya.
          </p>
        </>
      )}
    </div>
  );
}

function PasswordField() {
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);
  return (
    <Field label="Password awal" hint="Minimal 6 karakter. Pegawai bisa menggantinya sendiri di Profil saya.">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            name="password"
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            minLength={6}
            maxLength={72}
            autoComplete="new-password"
            className="input pr-11 font-mono"
            required
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-silver-500 hover:text-ink-900"
            aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
          >
            {visible ? <IEyeOff className="h-4 w-4" /> : <IEye className="h-4 w-4" />}
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setValue(randomPassword());
            setVisible(true);
          }}
          className="btn-secondary shrink-0 whitespace-nowrap"
        >
          <ISparkle className="h-4 w-4" />
          Buat acak
        </button>
      </div>
    </Field>
  );
}

/** Job title: one of the preset titles, or a title typed by hand for this account. */
function PositionField({ positions, account }: { positions: PositionOption[]; account?: AccountData }) {
  const preset = positions.some((p) => p.id === account?.position_id);
  const [choice, setChoice] = useState(
    account?.position_id ? (preset ? account.position_id : "custom") : account ? "" : "custom",
  );
  return (
    <Field
      label="Jabatan"
      hint={choice === "custom" ? "Tulis sendiri, mis. Content Creator. Tidak masuk daftar pilihan." : undefined}
    >
      <div className="space-y-2">
        <select name="position_id" value={choice} onChange={(e) => setChoice(e.target.value)} className="input">
          <option value="">Belum ditentukan</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value="custom">Tulis jabatan sendiri…</option>
        </select>
        {choice === "custom" && (
          <input
            name="position_name"
            defaultValue={preset ? "" : (account?.position_name ?? "")}
            maxLength={60}
            className="input"
            placeholder="Nama jabatan"
            required
          />
        )}
      </div>
    </Field>
  );
}

/** "Tambah akun" (no account) or the main edit form of an account. */
export function AccountForm({
  account,
  positions,
  departments,
  domain,
}: {
  account?: AccountData;
  positions: PositionOption[];
  departments: DepartmentOption[];
  domain: string | null;
}) {
  const editing = Boolean(account);
  const { state, pending, onSubmit } = useFormAction<FormState>(editing ? saveAccount : createAccount);
  const [name, setName] = useState(account?.full_name ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [emailTouched, setEmailTouched] = useState(editing);
  const isDirector = account?.rank === "founder";

  const onName = (value: string) => {
    setName(value);
    if (!emailTouched && domain) {
      const local = suggestEmailName(value);
      setEmail(local ? `${local}@${domain}` : "");
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {account && <input type="hidden" name="id" value={account.id} />}

      <section className="card-float rounded-[24px] p-5 sm:p-6">
        <SectionTitle
          icon={<IUser className="h-5 w-5" />}
          title="Data pegawai"
          description="Pakai nama lengkap asli sesuai KTP. Nama ini tampil di seluruh portal dengan jabatan di bawahnya."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama lengkap" className="sm:col-span-2">
            <input
              name="full_name"
              value={name}
              onChange={(e) => onName(e.target.value)}
              maxLength={120}
              className="input"
              placeholder="mis. Rina Ayu Lestari"
              required
            />
          </Field>
          <PositionField positions={positions} account={account} />
          <Field
            label="ID pegawai"
            optional={!editing}
            hint={editing ? "Dipakai untuk login." : "Kosongkan untuk nomor otomatis berikutnya (BL-xxxx). Dipakai untuk login."}
          >
            <input
              name="employee_code"
              defaultValue={account?.employee_code ?? ""}
              maxLength={20}
              className="input font-mono uppercase"
              placeholder={editing ? "BL-0001" : "Otomatis"}
            />
          </Field>
          <Field label="Jenis kelamin">
            <select name="gender" defaultValue={account?.gender ?? ""} className="input">
              <option value="">Belum diisi</option>
              <option value="male">Laki-laki</option>
              <option value="female">Perempuan</option>
            </select>
          </Field>
          <Field label="Tanggal masuk" optional>
            <input name="join_date" type="date" defaultValue={account?.join_date ?? ""} className="input" />
          </Field>
          <Field label="Tempat lahir" optional>
            <input name="birth_place" defaultValue={account?.birth_place ?? ""} maxLength={80} className="input" placeholder="Jakarta" />
          </Field>
          <Field label="Tanggal lahir" optional>
            <input name="birth_date" type="date" defaultValue={account?.birth_date ?? ""} className="input" />
          </Field>
          <Field label="No. HP" optional>
            <input
              name="phone"
              type="tel"
              defaultValue={account?.phone ?? ""}
              maxLength={20}
              className="input"
              placeholder="0812 3456 7890"
            />
          </Field>
          {editing && (
            <Field label="Bio" optional className="sm:col-span-2">
              <textarea name="bio" defaultValue={account?.bio ?? ""} maxLength={300} rows={2} className="input resize-none" />
            </Field>
          )}
        </div>
      </section>

      <section className="card-float rounded-[24px] p-5 sm:p-6">
        <SectionTitle
          icon={<IKey className="h-5 w-5" />}
          title="Login"
          description="Pegawai masuk dengan ID pegawai (mis. BL-0003) atau email perusahaan, lalu password."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email perusahaan" hint={domain && !isDirector ? `Wajib @${domain}.` : undefined} className="sm:col-span-2">
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailTouched(true);
              }}
              maxLength={200}
              className="input"
              autoComplete="off"
              placeholder={domain ? `nama@${domain}` : "nama@borderlink.id"}
              required
            />
          </Field>
          {!editing && (
            <div className="sm:col-span-2">
              <PasswordField />
            </div>
          )}
        </div>
      </section>

      <section className="card-float rounded-[24px] p-5 sm:p-6">
        <SectionTitle
          icon={<IShield className="h-5 w-5" />}
          title="Departemen & akses"
          description="Beranda, Chat, Departemen (ruang kerja tim sendiri), Public Meeting, Notifikasi dan daftar Pegawai terbuka untuk semua akun. Menu kerja lain mengikuti departemen."
        />
        {isDirector ? (
          <div className="flex items-start gap-3 rounded-2xl bg-brand-50/60 p-4 text-sm text-ink-800 ring-1 ring-brand-100">
            <ICrown className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
            <p>
              Executive Lead selalu punya <strong>semua akses</strong>, termasuk Akun &amp; akses, Departemen dan Persetujuan.
            </p>
          </div>
        ) : (
          <AccessPicker
            departments={departments}
            departmentId={account?.department_id ?? null}
            functionId={account?.function_id ?? null}
            custom={account?.permissions_override ?? null}
          />
        )}
      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-full bg-white/90 p-2 pl-5 shadow-[0_20px_50px_-20px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 backdrop-blur">
        <Feedback state={state} className="mr-auto" />
        {!state.error && !state.ok && (
          <span className="mr-auto text-xs text-silver-500">{editing ? "Perubahan berlaku langsung." : "Akun langsung bisa dipakai."}</span>
        )}
        <button type="submit" disabled={pending} className={editing ? "btn-primary" : "btn-accent"}>
          {pending ? "Menyimpan…" : editing ? "Simpan perubahan" : "Buat akun"}
        </button>
      </div>
    </form>
  );
}

function CopyButton({ text, label = "Salin" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          // Clipboard blocked: nothing to do, the text is on screen.
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-ink-800 ring-1 ring-silver-200 transition hover:bg-silver-50"
    >
      {done ? <ICheck className="h-3.5 w-3.5 text-emerald-600" /> : <ICopy className="h-3.5 w-3.5" />}
      {done ? "Tersalin" : label}
    </button>
  );
}

/** Sign-in details, the assigned password (while the employee hasn't changed it) and a reset form. */
export function PasswordPanel({
  account,
  hasAssigned,
  isSelf,
  loginUrl,
}: {
  account: { id: string; full_name: string | null; email: string | null; employee_code: string | null };
  hasAssigned: boolean;
  isSelf: boolean;
  loginUrl: string;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [newPassword, setNewPassword] = useState("");
  const { state, pending, onSubmit } = useFormAction<FormState>(async (prev, fd) => {
    const result = await resetAccountPassword(prev, fd);
    if (result.ok) {
      setPassword(null);
      setNewPassword("");
    }
    return result;
  });

  const reveal = () =>
    startLoading(async () => {
      const result = await revealPassword(account.id);
      if (result.error) setRevealError(result.error);
      else if (result.password) setPassword(result.password);
      else setRevealError("Password sudah diganti pegawai, tidak bisa dilihat lagi.");
    });

  const loginText = [
    "Company Portal b'OrderLink",
    `Link: ${loginUrl}`,
    `Nama: ${account.full_name ?? "-"}`,
    account.employee_code ? `ID pegawai: ${account.employee_code}` : null,
    `Email: ${account.email ?? "-"}`,
    password ? `Password: ${password}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="space-y-5">
      <dl className="divide-y divide-silver-100 overflow-hidden rounded-2xl ring-1 ring-silver-200">
        {(
          [
            ["ID pegawai", account.employee_code ?? "-"],
            ["Email", account.email ?? "-"],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 bg-white px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wider text-silver-500">{k}</dt>
            <dd className="truncate font-mono text-sm text-ink-900">{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3">
          <dt className="text-xs font-semibold uppercase tracking-wider text-silver-500">Password</dt>
          <dd className="flex min-w-0 items-center gap-2">
            {isSelf ? (
              <span className="text-sm text-silver-600">Ganti di Profil saya</span>
            ) : password ? (
              <>
                <span className="truncate font-mono text-sm text-ink-900">{password}</span>
                <button
                  type="button"
                  onClick={() => setPassword(null)}
                  className="text-silver-500 hover:text-ink-900"
                  aria-label="Sembunyikan"
                >
                  <IEyeOff className="h-4 w-4" />
                </button>
              </>
            ) : hasAssigned ? (
              <button
                type="button"
                onClick={reveal}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-ink-700"
              >
                <IEye className="h-3.5 w-3.5" />
                {loading ? "Membuka…" : "Lihat password"}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm text-silver-600">
                <ILock className="h-4 w-4" />
                Diganti pegawai
              </span>
            )}
          </dd>
        </div>
      </dl>
      {revealError && <p className="text-sm text-red-600">{revealError}</p>}
      {!isSelf && (
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={loginText} label={password ? "Salin info login + password" : "Salin info login"} />
          <span className="text-xs text-silver-500">
            {hasAssigned
              ? "Password awal bisa dilihat sampai pegawai menggantinya sendiri."
              : "Password pribadi pegawai tersimpan terenkripsi. Reset jika pegawai lupa."}
          </span>
        </div>
      )}

      {!isSelf && (
        <form onSubmit={onSubmit} className="space-y-2 border-t border-silver-100 pt-5">
          <input type="hidden" name="id" value={account.id} />
          <span className="label">Reset password</span>
          <div className="flex flex-wrap gap-2">
            <input
              name="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              maxLength={72}
              autoComplete="new-password"
              className="input min-w-0 flex-1 font-mono"
              placeholder="Password baru"
              required
            />
            <button type="button" onClick={() => setNewPassword(randomPassword())} className="btn-secondary">
              <ISparkle className="h-4 w-4" />
              Acak
            </button>
            <button type="submit" disabled={pending} className="btn-primary">
              {pending ? "…" : "Reset"}
            </button>
          </div>
          <p className="hint">Akun ini otomatis keluar dari semua perangkat dan harus masuk lagi dengan password baru.</p>
          <Feedback state={state} />
        </form>
      )}
    </div>
  );
}

export function AccountAvatar({ person }: { person: { id: string; name: string; avatar: string | null } }) {
  return (
    <AvatarPicker
      person={person}
      onSave={(path) => setAccountAvatar(person.id, path)}
      note="Pimpinan bisa langsung mengganti foto. Pegawai harus mengajukan dan menunggu persetujuan."
    />
  );
}

export function StatusForm({ id, active, name }: { id: string; active: boolean; name: string }) {
  const { state, pending, run } = useFormAction<FormState>(setActive);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (active && !confirm(`Nonaktifkan ${name}? Akun langsung keluar dan tidak bisa masuk sampai diaktifkan lagi.`)) return;
          const fd = new FormData();
          fd.set("id", id);
          fd.set("active", active ? "0" : "1");
          run(fd);
        }}
        className={active ? "btn-secondary" : "btn-primary"}
      >
        {pending ? "…" : active ? "Nonaktifkan akun" : "Aktifkan lagi"}
      </button>
      <div>
        <Feedback state={state} />
      </div>
    </div>
  );
}

export function DeleteAccountForm({ id, name }: { id: string; name: string }) {
  const { state, pending, onSubmit } = useFormAction<FormState>(deleteAccount);
  const [confirmText, setConfirmText] = useState("");
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-silver-600">
        Menghapus login dan profil {name} secara permanen, termasuk postingan, komentar dan story-nya. Pesan
        chat tetap ada dengan nama &quot;Akun dihapus&quot;. Jika hanya sementara, nonaktifkan saja.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          name="confirm"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          className="input max-w-[200px]"
          placeholder='Ketik "hapus"'
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={pending || confirmText.trim().toLowerCase() !== "hapus"}
          className="inline-flex items-center justify-center rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? "Menghapus…" : "Hapus permanen"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

// Positions ----------------------------------------------------------------------------------------------------

export function PositionRow({
  position,
  count,
  first,
  last,
}: {
  position: PositionOption;
  count: number;
  first: boolean;
  last: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const save = useFormAction<FormState>(async (prev, fd) => {
    const r = await savePosition(prev, fd);
    if (r.ok) setEditing(false);
    return r;
  });
  const move = useFormAction<FormState>(movePosition);
  const del = useFormAction<FormState>(deletePosition);
  const runSimple = (fn: (fd: FormData) => void, extra: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.set("id", position.id);
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    fn(fd);
  };

  if (editing) {
    return (
      <li className="p-4">
        <form onSubmit={save.onSubmit} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <input type="hidden" name="id" value={position.id} />
          <Field label="Nama jabatan">
            <input name="name" defaultValue={position.name} maxLength={60} className="input" required />
          </Field>
          <Field label="Deskripsi" optional>
            <input name="description" defaultValue={position.description ?? ""} maxLength={300} className="input" />
          </Field>
          <div className="flex gap-2">
            <button type="submit" disabled={save.pending} className="btn-primary">
              Simpan
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary">
              Batal
            </button>
          </div>
          <Feedback state={save.state} className="sm:col-span-3" />
        </form>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <div className="flex flex-col">
        <button
          type="button"
          disabled={first || move.pending}
          onClick={() => runSimple(move.run, { dir: "up" })}
          className="rounded px-1.5 text-silver-500 hover:text-ink-900 disabled:opacity-30"
          aria-label="Naikkan"
        >
          ▲
        </button>
        <button
          type="button"
          disabled={last || move.pending}
          onClick={() => runSimple(move.run, { dir: "down" })}
          className="rounded px-1.5 text-silver-500 hover:text-ink-900 disabled:opacity-30"
          aria-label="Turunkan"
        >
          ▼
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink-900">{position.name}</p>
        {position.description && <p className="text-sm text-silver-600">{position.description}</p>}
      </div>
      <span className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-semibold text-ink-800">{count} orang</span>
      <button type="button" onClick={() => setEditing(true)} className="btn-secondary">
        Ubah
      </button>
      <button
        type="button"
        disabled={del.pending || count > 0}
        title={count > 0 ? "Masih dipakai" : undefined}
        onClick={() => {
          if (confirm(`Hapus jabatan "${position.name}"?`)) runSimple(del.run);
        }}
        className="text-sm font-semibold text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-silver-400 disabled:no-underline"
      >
        Hapus
      </button>
      {(del.state.error || move.state.error) && <Feedback state={del.state.error ? del.state : move.state} className="w-full" />}
    </li>
  );
}

export function NewPositionForm() {
  const [key, setKey] = useState(0);
  const { state, pending, onSubmit } = useFormAction<FormState>(async (prev, fd) => {
    const r = await savePosition(prev, fd);
    if (r.ok) setKey((k) => k + 1);
    return r;
  });
  return (
    <form key={key} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
      <Field label="Jabatan baru">
        <input name="name" maxLength={60} className="input" placeholder="mis. Admin Gudang" required />
      </Field>
      <Field label="Deskripsi" optional>
        <input name="description" maxLength={300} className="input" placeholder="Tugas singkat jabatan ini" />
      </Field>
      <button type="submit" disabled={pending} className="btn-accent">
        {pending ? "…" : "Tambah"}
      </button>
      <Feedback state={state} className="sm:col-span-3" />
    </form>
  );
}

export function EmailDomainForm({ domain }: { domain: string | null }) {
  const { state, pending, onSubmit } = useFormAction<FormState>(saveEmailDomain);
  const needsConfirm = state.error?.includes("Centang konfirmasi");
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field label="Domain email perusahaan" hint="Kosongkan agar semua email boleh. Executive Lead selalu bisa masuk.">
        <div className="flex items-center gap-2">
          <span className="text-silver-500">@</span>
          <input name="domain" defaultValue={domain ?? ""} maxLength={100} className="input" placeholder="borderlink.id" />
        </div>
      </Field>
      {needsConfirm && (
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" name="confirm" value="1" className="size-4 accent-brand-600" />
          Ya, pegawai di luar domain ini tidak bisa masuk lagi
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
