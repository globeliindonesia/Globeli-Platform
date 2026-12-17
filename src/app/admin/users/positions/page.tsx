import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewPositionForm, PositionRow } from "../forms";
import { StaffTabs } from "../tabs";

export const metadata: Metadata = { title: "Jabatan" };

export default async function PositionsPage() {
  await requireOwner();
  const supabase = await createClient();
  const [{ data: positions, error }, { data: people }] = await Promise.all([
    supabase.from("positions").select("id, name, description").order("sort_order").order("name"),
    supabase.from("profiles").select("position_id"),
  ]);
  const counts = new Map<string, number>();
  for (const p of people ?? []) if (p.position_id) counts.set(p.position_id, (counts.get(p.position_id) ?? 0) + 1);
  const list = positions ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Khusus Founder & Co-Founder"
        title="Jabatan"
        description="Jabatan tampil di bawah nama setiap pegawai. Daftar Pegawai dikelompokkan per jabatan dengan urutan di bawah ini."
      />
      <StaffTabs active="/admin/users/positions" />
      <section className="card-float rounded-[24px] p-5 sm:p-6">
        <NewPositionForm />
      </section>
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat jabatan.</p>}
      <ul className="card-float divide-y divide-silver-100 overflow-hidden rounded-[24px]">
        {list.map((p, i) => (
          <PositionRow key={p.id} position={p} count={counts.get(p.id) ?? 0} first={i === 0} last={i === list.length - 1} />
        ))}
      </ul>
    </div>
  );
}
