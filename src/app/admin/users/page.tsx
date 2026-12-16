import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { emailMatchesDomain, getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { staffAccountsEnabled } from "@/lib/staff-accounts";
import { createClient } from "@/lib/supabase/server";
import { AddStaffForm, EmailDomainForm, StaffManager } from "./forms";
import { StaffTabs } from "./tabs";

export const metadata: Metadata = { title: "Staf & akses" };

const fmt = (d: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

export default async function StaffPage() {
  const owner = await requireOwner();
  const supabase = await createClient();
  const [{ data: staff, error }, { data: roles }, { data: directory }, domain] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, staff_role_id, is_owner, created_at").order("created_at"),
    supabase.from("staff_roles").select("id, name").order("sort_order").order("name"),
    supabase.rpc("staff_directory"),
    getStaffEmailDomain(),
  ]);
  const roleName = new Map((roles ?? []).map((r) => [r.id, r.name]));
  const lastSignIn = new Map((directory ?? []).map((d) => [d.id, d.last_sign_in_at]));
  const accountsEnabled = staffAccountsEnabled();
  const pending = (staff ?? []).filter((s) => !s.is_owner && !s.staff_role_id).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Khusus akun master"
        title="Staf & akses"
        description="Buat akun tim, pilih role-nya, dan atur apa saja yang boleh dibuka setiap role. Akun pembeli (email, nomor HP, Google, Facebook) terpisah dan ada di menu Pelanggan."
      />
      <StaffTabs active="/admin/users" />

      <section className="card-float rounded-[24px] p-6">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-silver-500">Tambah staf</p>
        <AddStaffForm roles={roles ?? []} enabled={accountsEnabled} domain={domain} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink-900">
          Akun tim ({staff?.length ?? 0}){pending > 0 && <span className="ml-2 text-sm font-semibold text-brand-700">{pending} tanpa akses</span>}
        </h2>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat staf.</p>}
        {staff?.map((s) => {
          const outside = !s.is_owner && !emailMatchesDomain(s.email, domain);
          const last = lastSignIn.get(s.id);
          return (
            <details key={s.id} className="card-float rounded-[22px]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink-900">
                    {s.full_name || "Tanpa nama"}
                    {s.id === owner.id && <span className="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">Anda</span>}
                  </span>
                  <span className="block truncate text-sm text-silver-600">{s.email}</span>
                </span>
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {s.is_owner && <span className="bg-brand-gradient rounded-full px-2.5 py-0.5 text-xs font-bold text-ink-900">Master</span>}
                  {s.staff_role_id ? (
                    <span className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-semibold text-ink-800">{roleName.get(s.staff_role_id)}</span>
                  ) : (
                    !s.is_owner && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Tanpa akses</span>
                  )}
                  {outside && s.staff_role_id && (
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Bukan email perusahaan</span>
                  )}
                  <span className="text-xs text-silver-500">{last ? `Terakhir masuk ${fmt(last)}` : "Belum pernah masuk"}</span>
                </span>
              </summary>
              <div className="border-t border-silver-200 p-5">
                <StaffManager staff={s} roles={roles ?? []} isSelf={s.id === owner.id} accountsEnabled={accountsEnabled} />
              </div>
            </details>
          );
        })}
      </section>

      <section className="card-float rounded-[24px] p-6">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-silver-500">Email perusahaan</p>
        <p className="mb-4 text-sm text-silver-600">
          Jika diisi, hanya akun dengan email di domain ini yang bisa masuk CMS. Isi setelah domain perusahaan aktif.
        </p>
        <EmailDomainForm domain={domain} />
      </section>
    </div>
  );
}
