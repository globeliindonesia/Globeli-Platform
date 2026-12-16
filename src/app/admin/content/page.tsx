import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Konten" };

export default async function Page() {
  await requirePermission("content");
  return (
    <ComingSoon
      title="Konten"
      description="Kelola halaman, banner, dan artikel di website."
      planned={[
        "Halaman statis (Tentang Kami, Kontak, FAQ)",
        "Banner homepage",
        "Artikel / berita dengan status draft dan publish",
      ]}
    />
  );
}
