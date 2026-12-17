import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { IArrowLeft } from "@/components/portal/icons";
import { getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AccountForm } from "../forms";

export const metadata: Metadata = { title: "Tambah akun" };

export default async function NewAccountPage() {
  const me = await requireOwner();
  const supabase = await createClient();
  const [{ data: positions }, { data: roles }, domain] = await Promise.all([
    supabase.from("positions").select("id, name").order("sort_order").order("name"),
    supabase.from("staff_roles").select("id, name, description, permissions").order("sort_order").order("name"),
    getStaffEmailDomain(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Akun & akses
      </Link>
      <AdminHeading
        eyebrow="Akun baru"
        title="Tambah akun pegawai"
        description="Isi data pegawai, buat login (ID pegawai, email dan password awal), lalu pilih apa saja yang boleh dibuka. Setelah dibuat, Anda bisa menyalin info login untuk dikirim ke pegawai."
      />
      <AccountForm
        positions={(positions ?? []).filter((p) => p.name !== "Founder")}
        roles={roles ?? []}
        canPickCofounder={me.isFounder}
        domain={domain}
      />
    </div>
  );
}
