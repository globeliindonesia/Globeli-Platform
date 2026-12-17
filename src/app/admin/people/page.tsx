import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { IPlus } from "@/components/portal/icons";
import { requireStaff } from "@/lib/auth";
import { Directory } from "./directory";

export const metadata: Metadata = { title: "Pegawai" };

export default async function PeoplePage({ searchParams }: PageProps<"/admin/people">) {
  const me = await requireStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <AdminHeading
        eyebrow="Tim b'OrderLink"
        title="Daftar pegawai"
        description="Semua orang di perusahaan, dikelompokkan per jabatan. Klik nama untuk melihat profil lengkap, atau langsung kirim pesan."
        actions={
          me.isOwner ? (
            <Link href="/admin/users/new" className="btn-accent">
              <IPlus className="h-4 w-4" />
              Tambah akun
            </Link>
          ) : undefined
        }
      />
      <Directory key={q} initialQuery={q} />
    </div>
  );
}
