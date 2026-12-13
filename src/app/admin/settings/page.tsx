import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function Page() {
  await requireAdmin();
  return (
    <ComingSoon
      title="Pengaturan"
      description="Atur informasi umum situs."
      planned={[
        "Nama situs, logo, dan kontak",
        "Link sosial media",
        "SEO default (judul dan deskripsi)",
      ]}
    />
  );
}
