"use client";

import Link from "next/link";
import { useState } from "react";
import { Feedback, Field, useFormAction } from "@/components/portal/form-ui";
import { ICheck, ILock, IX } from "@/components/portal/icons";
import { PERMISSIONS } from "@/lib/permissions";
import { PermissionChecklist, useToggleSet } from "../users/forms";
import {
  cancelAccountRequest,
  deleteDepartment,
  deleteFunction,
  requestAccount,
  reviewAccountRequest,
  saveDepartment,
  saveFunction,
  setMemberAccess,
  type FormState,
} from "./actions";

export type HeadCandidate = { id: string; name: string; code: string | null; departmentName: string | null };
export type DepartmentData = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  headId: string | null;
};

/** Executive Lead: create or edit a department (name, description, head, business access of its members). */
export function DepartmentForm({
  department,
  candidates,
  onDone,
}: {
  department?: DepartmentData;
  candidates: HeadCandidate[];
  onDone?: () => void;
}) {
  const [key, setKey] = useState(0);
  const [perms, toggle] = useToggleSet(department?.permissions ?? []);
  const { state, pending, onSubmit } = useFormAction<FormState>(async (prev, fd) => {
    const r = await saveDepartment(prev, fd);
    if (r.ok && !department) setKey((k) => k + 1);
    if (r.ok) onDone?.();
    return r;
  });
  return (
    <form key={key} onSubmit={onSubmit} className="space-y-5">
      {department && <input type="hidden" name="id" value={department.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama departemen">
          <input name="name" defaultValue={department?.name ?? ""} maxLength={60} className="input" placeholder="mis. Keuangan" required />
        </Field>
        <Field label="Kepala departemen" optional hint="Kepala otomatis masuk ke departemen ini.">
          <select name="head_id" defaultValue={department?.headId ?? ""} className="input">
            <option value="">Belum ada kepala</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.code ? ` (${c.code})` : ""}
                {c.departmentName && c.departmentName !== department?.name ? ` · ${c.departmentName}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tugas departemen" optional className="sm:col-span-2">
          <textarea
            name="description"
            defaultValue={department?.description ?? ""}
            maxLength={300}
            rows={2}
            className="input"
            placeholder="Apa yang dikerjakan departemen ini"
          />
        </Field>
      </div>
      <div>
        <p className="label">Akses bisnis anggota</p>
        <p className="hint mb-3">Berlaku untuk semua anggota departemen, kecuali akun yang diberi akses khusus.</p>
        <PermissionChecklist selected={perms} onToggle={toggle} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={department ? "btn-primary" : "btn-accent"}>
          {pending ? "Menyimpan…" : department ? "Simpan departemen" : "Buat departemen"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DeleteDepartmentButton({ id, name, members }: { id: string; name: string; members: number }) {
  const { state, pending, run } = useFormAction<FormState>(deleteDepartment);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const extra = members > 0 ? ` ${members} anggotanya jadi tanpa departemen dan kehilangan akses departemen.` : "";
          if (!confirm(`Hapus departemen ${name}?${extra}`)) return;
          const fd = new FormData();
          fd.set("id", id);
          run(fd);
        }}
        className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50"
      >
        {pending ? "Menghapus…" : "Hapus departemen"}
      </button>
      <Feedback state={state} />
    </span>
  );
}

export type FunctionData = { id: string; name: string; description: string; permissions: string[]; managerId: string | null };

/** Executive Lead: create or edit a function inside a department (name, tasks, manager, access of its members). */
export function FunctionForm({
  departmentId,
  departmentName,
  fn,
  candidates,
}: {
  departmentId: string;
  departmentName: string;
  fn?: FunctionData;
  candidates: HeadCandidate[];
}) {
  const [key, setKey] = useState(0);
  const [perms, toggle] = useToggleSet(fn?.permissions ?? []);
  const { state, pending, onSubmit } = useFormAction<FormState>(async (prev, fd) => {
    const r = await saveFunction(prev, fd);
    if (r.ok && !fn) setKey((k) => k + 1);
    return r;
  });
  return (
    <form key={key} onSubmit={onSubmit} className="space-y-5">
      {fn ? <input type="hidden" name="id" value={fn.id} /> : <input type="hidden" name="department_id" value={departmentId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama fungsi">
          <input name="name" defaultValue={fn?.name ?? ""} maxLength={60} className="input" placeholder="mis. Platform" required />
        </Field>
        <Field label="Manager" optional hint={`Manager otomatis masuk ke ${departmentName} dan fungsi ini.`}>
          <select name="manager_id" defaultValue={fn?.managerId ?? ""} className="input">
            <option value="">Belum ada manager</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.code ? ` (${c.code})` : ""}
                {c.departmentName ? ` · ${c.departmentName}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tugas fungsi" optional className="sm:col-span-2">
          <textarea name="description" defaultValue={fn?.description ?? ""} maxLength={300} rows={2} className="input" />
        </Field>
      </div>
      <div>
        <p className="label">Akses bisnis anggota fungsi ini</p>
        <p className="hint mb-3">Menggantikan akses departemen untuk anggota fungsi ini (kecuali akun dengan akses khusus).</p>
        <PermissionChecklist selected={perms} onToggle={toggle} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={fn ? "btn-primary" : "btn-accent"}>
          {pending ? "Menyimpan…" : fn ? "Simpan fungsi" : "Tambah fungsi"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DeleteFunctionButton({ id, name, members }: { id: string; name: string; members: number }) {
  const { state, pending, run } = useFormAction<FormState>(deleteFunction);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const extra = members > 0 ? ` ${members} anggotanya kembali memakai akses departemen.` : "";
          if (!confirm(`Hapus fungsi ${name}?${extra}`)) return;
          const fd = new FormData();
          fd.set("id", id);
          run(fd);
        }}
        className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50"
      >
        {pending ? "Menghapus…" : "Hapus fungsi"}
      </button>
      <Feedback state={state} />
    </span>
  );
}

/** Department head or function manager: ask the Executive Lead for a new member of their team. */
export function RequestAccountForm({ domain, departmentName }: { domain: string | null; departmentName: string }) {
  const [key, setKey] = useState(0);
  const { state, pending, onSubmit } = useFormAction<FormState>(async (prev, fd) => {
    const r = await requestAccount(prev, fd);
    if (r.ok) setKey((k) => k + 1);
    return r;
  });
  return (
    <div className="space-y-3">
      <form key={key} onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama lengkap">
            <input name="full_name" maxLength={120} className="input" required />
          </Field>
          <Field label="Jabatan" hint={`Nama posisi di ${departmentName}, mis. Marketing Manager.`}>
            <input name="position_name" maxLength={60} className="input" placeholder="mis. Content Creator" required />
          </Field>
          <Field label="Email perusahaan" hint={domain ? `Wajib @${domain}.` : undefined}>
            <input name="email" type="email" maxLength={200} className="input" placeholder={domain ? `nama@${domain}` : "nama@borderlink.id"} required />
          </Field>
          <Field label="Jenis kelamin" optional>
            <select name="gender" defaultValue="" className="input">
              <option value="">Belum diisi</option>
              <option value="male">Laki-laki</option>
              <option value="female">Perempuan</option>
            </select>
          </Field>
          <Field label="Tanggal masuk" optional>
            <input name="join_date" type="date" className="input" />
          </Field>
          <Field label="Nomor HP" optional>
            <input name="phone" type="tel" maxLength={20} className="input" placeholder="0812 3456 7890" />
          </Field>
          <Field label="Tempat lahir" optional>
            <input name="birth_place" maxLength={80} className="input" />
          </Field>
          <Field label="Tanggal lahir" optional>
            <input name="birth_date" type="date" className="input" />
          </Field>
          <Field label="Alasan / catatan untuk Executive Lead" optional className="sm:col-span-2">
            <textarea name="note" maxLength={500} rows={2} className="input" placeholder="mis. Untuk mengelola konten TikTok" />
          </Field>
        </div>
        <button type="submit" disabled={pending} className="btn-accent">
          {pending ? "Mengirim…" : "Kirim pengajuan"}
        </button>
      </form>
      <Feedback state={state} />
    </div>
  );
}

export function CancelRequestButton({ id }: { id: string }) {
  const { state, pending, run } = useFormAction<FormState>(cancelAccountRequest);
  if (state.ok) return <Feedback state={state} />;
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Batalkan pengajuan ini?")) return;
          const fd = new FormData();
          fd.set("id", id);
          run(fd);
        }}
        className="text-xs font-semibold text-silver-600 hover:text-red-600 disabled:opacity-50"
      >
        {pending ? "…" : "Batalkan"}
      </button>
      <Feedback state={state} />
    </span>
  );
}

/** Executive Lead: approve (creates the account) or reject a head's request for new staff. */
export function ReviewAccountForm({ id, name }: { id: string; name: string }) {
  const { state, pending, run } = useFormAction<FormState>(reviewAccountRequest);
  const [note, setNote] = useState("");
  const submit = (decision: "approve" | "reject") => {
    if (decision === "approve" && !confirm(`Buat akun untuk ${name}?`)) return;
    if (decision === "reject" && !note.trim() && !confirm(`Tolak pengajuan ${name} tanpa catatan?`)) return;
    const fd = new FormData();
    fd.set("id", id);
    fd.set("decision", decision);
    fd.set("note", note);
    run(fd);
  };
  if (state.ok) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Feedback state={state} />
        {state.profileId && (
          <Link href={`/admin/users/${state.profileId}`} className="btn-secondary">
            Lihat akun & password
          </Link>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        className="input"
        placeholder="Catatan untuk kepala departemen (opsional)"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => submit("approve")} className="btn-primary">
          <ICheck className="h-4 w-4" />
          Setujui & buat akun
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => submit("reject")}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
        >
          <IX className="h-4 w-4" />
          Tolak
        </button>
        <Feedback state={state} />
      </div>
    </div>
  );
}

const PERMISSION_LABEL = new Map<string, string>(PERMISSIONS.map((p) => [p.key, p.label]));

/**
 * Department head / function manager: what one member may open. "Ikuti akses tim" = the function's or department's
 * access (set by the Executive Lead); "Atur sendiri" = a custom list taken from the leader's own permissions.
 */
export function MemberAccessForm({
  id,
  name,
  custom,
  teamLabel,
  teamPermissions,
  mine,
}: {
  id: string;
  name: string;
  custom: string[] | null;
  teamLabel: string;
  teamPermissions: string[];
  mine: readonly string[];
}) {
  const locked = custom !== null && !custom.every((p) => mine.includes(p));
  const [mode, setMode] = useState<"team" | "custom">(custom ? "custom" : "team");
  const [perms, toggle] = useToggleSet(custom ?? teamPermissions.filter((p) => mine.includes(p)));
  const { state, pending, onSubmit } = useFormAction<FormState>(setMemberAccess);

  if (locked) {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-silver-50 p-4 text-sm text-ink-800 ring-1 ring-silver-200">
        <ILock className="mt-0.5 h-4 w-4 shrink-0 text-silver-500" />
        <p>
          Akses {name} diatur khusus oleh Executive Lead:{" "}
          <span className="font-semibold">{custom.map((p) => PERMISSION_LABEL.get(p) ?? p).join(", ") || "tanpa akses bisnis"}</span>.
        </p>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ["team", `Ikuti akses ${teamLabel}`, teamPermissions.length ? teamPermissions.map((p) => PERMISSION_LABEL.get(p) ?? p).join(", ") : "Tanpa akses bisnis"],
            ["custom", "Atur sendiri", "Pilih dari akses yang Anda miliki."],
          ] as const
        ).map(([value, label, hint]) => (
          <label
            key={value}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
              mode === value ? "border-ink-900 bg-white shadow-sm" : "border-silver-200 bg-silver-50 hover:border-silver-400"
            }`}
          >
            <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="mt-0.5 size-4 accent-brand-600" />
            <span>
              <span className="block text-sm font-semibold text-ink-900">{label}</span>
              <span className="block text-xs leading-relaxed text-silver-600">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === "custom" &&
        (mine.length === 0 ? (
          <p className="text-sm text-silver-600">Anda belum punya akses bisnis untuk dibagikan. Minta Executive Lead mengatur akses tim.</p>
        ) : (
          <PermissionChecklist selected={perms} onToggle={toggle} only={mine} />
        ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Menyimpan…" : "Simpan akses"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
