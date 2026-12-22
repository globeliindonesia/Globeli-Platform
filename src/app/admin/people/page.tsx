import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { IPlus } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { getDepartments } from "@/lib/portal/departments";
import { createClient } from "@/lib/supabase/server";
import { Directory, type DirectoryDepartment, type Membership } from "./directory";

export const metadata: Metadata = { title: "Pegawai" };

export default async function PeoplePage({ searchParams }: PageProps<"/admin/people">) {
  const me = await requireStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const dept = typeof sp.departemen === "string" ? sp.departemen.slice(0, 40) : "";

  const supabase = await createClient();
  const [departments, { data: rows }] = await Promise.all([
    getDepartments(supabase),
    supabase.from("profiles").select("id, department_id, function_id").eq("is_active", true),
  ]);
  const org: DirectoryDepartment[] = departments.map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description,
    headId: d.headId,
    functions: d.functions.map((f) => ({ id: f.id, name: f.name, managerId: f.managerId })),
  }));
  const memberships: Record<string, Membership> = Object.fromEntries(
    (rows ?? []).map((r) => [r.id, { departmentId: r.department_id, functionId: r.function_id }]),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["profiles", "portal_departments", "portal_department_functions"]} />
      <AdminHeading
        eyebrow="Tim b'OrderLink"
        title="Daftar pegawai"
        description="Semua orang di perusahaan, dikelompokkan per departemen. Cari dengan nama, ID pegawai atau email login, lalu buka profil atau langsung kirim pesan."
        actions={
          me.isOwner ? (
            <Link href="/admin/users/new" className="btn-accent">
              <IPlus className="h-4 w-4" />
              Tambah akun
            </Link>
          ) : undefined
        }
      />
      <Directory key={`${q}|${dept}`} initialQuery={q} initialDepartment={dept || null} departments={org} memberships={memberships} />
    </div>
  );
}
