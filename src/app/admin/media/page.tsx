import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Media" };

export default async function Page() {
  await requirePermission("media");
  return (
    <ComingSoon
      title="Media"
      description="Kelola gambar dan file yang dipakai di website."
      planned={[
        "Upload gambar ke Supabase Storage",
        "Library media yang bisa dipakai ulang",
      ]}
    />
  );
}
