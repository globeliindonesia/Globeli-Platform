import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Produk" };

export default async function Page() {
  await requirePermission("products");
  return (
    <ComingSoon
      title="Produk"
      description="Kelola katalog produk dan kategori."
      planned={[
        "Daftar produk dengan foto, harga, dan stok",
        "Kategori dan brand",
        "Status tampil / sembunyi di website",
      ]}
    />
  );
}
