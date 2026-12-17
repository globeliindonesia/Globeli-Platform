import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requireOwner } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { NewRoleButton, RoleForm } from "../forms";
import { StaffTabs } from "../tabs";

export const metadata: Metadata = { title: "Role & izin" };

const LABEL = new Map<string, string>(PERMISSIONS.map((p) => [p.key, p.label]));

export default async function RolesPage() {
  await requireOwner();
  const supabase = await createClient();
  const [{ data: roles, error }, { data: staff }] = await Promise.all([
    supabase.from("staff_roles").select("*").order("sort_order").order("name"),
    supabase.from("profiles").select("staff_role_id").eq("rank", "staff"),
  ]);
  const counts = new Map<string, number>();
  for (const s of staff ?? []) if (s.staff_role_id) counts.set(s.staff_role_id, (counts.get(s.staff_role_id) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Khusus Founder & Co-Founder"
        title="Role & izin"
        description="Role adalah kumpulan izin menu kerja yang bisa dipakai banyak pegawai sekaligus. Perubahan langsung berlaku untuk semua pegawai dengan role itu. Akun dengan akses manual tidak terpengaruh."
      />
      <StaffTabs active="/admin/users/roles" />
      <NewRoleButton />
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat role.</p>}
      <div className="space-y-3">
        {roles?.map((r) => (
          <details key={r.id} className="card-float rounded-[22px]">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 p-5 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block font-semibold text-ink-900">{r.name}</span>
                {r.description && <span className="block text-sm text-silver-600">{r.description}</span>}
              </span>
              <span className="ml-auto text-xs text-silver-500">{counts.get(r.id) ?? 0} pegawai</span>
              <span className="flex w-full flex-wrap gap-1.5">
                {r.permissions.length === 0 ? (
                  <span className="text-xs text-silver-500">Belum ada izin</span>
                ) : (
                  r.permissions.map((p) => (
                    <span key={p} className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-medium text-ink-800">
                      {LABEL.get(p) ?? p}
                    </span>
                  ))
                )}
              </span>
            </summary>
            <div className="border-t border-silver-200 p-5">
              <RoleForm role={r} staffCount={counts.get(r.id) ?? 0} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
