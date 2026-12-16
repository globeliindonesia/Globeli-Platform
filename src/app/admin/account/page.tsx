import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Akun saya" };

export default async function AccountPage() {
  const staff = await requireStaff();
  const allowed = staff.isOwner ? PERMISSIONS : PERMISSIONS.filter((p) => staff.permissions.includes(p.key));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <AdminHeading eyebrow="Akun saya" title={staff.full_name || staff.email || "Akun saya"} description={staff.email ?? undefined} />
      <section className="card-float rounded-[24px] p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">Akses</p>
        <p className="mt-2 font-semibold text-ink-900">{staff.isOwner ? "Akun master (semua izin, kelola staf)" : `Role: ${staff.roleName}`}</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {allowed.map((p) => (
            <li key={p.key} className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-medium text-ink-800">
              {p.label}
            </li>
          ))}
        </ul>
        {!staff.isOwner && <p className="mt-3 text-xs text-silver-500">Butuh akses lain? Minta akun master mengubah role Anda.</p>}
      </section>
      <section className="card-float rounded-[24px] p-6">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-silver-500">Ganti password</p>
        <PasswordForm />
      </section>
    </div>
  );
}
