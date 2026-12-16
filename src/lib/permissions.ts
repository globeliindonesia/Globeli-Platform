/**
 * CMS permissions. Client-safe. Keep the keys in sync with private.all_permissions() in the database:
 * RLS policies and RPCs check them with private.staff_can('<key>').
 */
export const PERMISSIONS = [
  {
    key: "requests",
    group: "Operasional",
    label: "Permintaan & pesanan",
    description: "Lihat pesanan, chat dengan pelanggan, kirim penawaran, ubah status, catat pembayaran.",
  },
  {
    key: "requests.delete",
    group: "Operasional",
    label: "Hapus permintaan",
    description: "Menghapus pesanan beserta fotonya secara permanen.",
  },
  { key: "inbox", group: "Operasional", label: "Pesan masuk", description: "Membaca dan membalas pertanyaan dari website." },
  {
    key: "customers.view",
    group: "Pelanggan",
    label: "Lihat pelanggan",
    description: "Profil, nomor HP, alamat, riwayat pesanan, saldo dan poin pelanggan.",
  },
  {
    key: "customers.manage",
    group: "Pelanggan",
    label: "Kelola pelanggan",
    description: "Menyetujui atau menolak penggantian email pelanggan.",
  },
  {
    key: "loyalty",
    group: "Pelanggan",
    label: "Loyalty & saldo",
    description: "Pengaturan poin dan referral, hadiah, penukaran poin, pencairan dan penyesuaian saldo.",
  },
  { key: "content", group: "Website", label: "Konten website", description: "Mengubah teks dan gambar di website." },
  { key: "products", group: "Website", label: "Produk katalog", description: "Produk dan kategori (segera hadir)." },
  { key: "media", group: "Website", label: "Media", description: "Gambar dan file (segera hadir)." },
  {
    key: "settings",
    group: "Website",
    label: "Pengaturan situs",
    description: "Kontak, sosial media, instruksi pembayaran.",
  },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export const PERMISSION_KEYS: readonly Permission[] = PERMISSIONS.map((p) => p.key);
export const PERMISSION_GROUPS = ["Operasional", "Pelanggan", "Website"] as const;

export function isPermission(value: string): value is Permission {
  return (PERMISSION_KEYS as readonly string[]).includes(value);
}

/** What a signed-in staff member may do. */
export type Access = { isOwner: boolean; permissions: readonly Permission[] };

/** True when the staff member has the permission ("owner" = master account only). */
export function can(access: Access, perm: Permission | "owner" | null): boolean {
  if (perm === null) return true;
  if (access.isOwner) return true;
  if (perm === "owner") return false;
  return access.permissions.includes(perm);
}
