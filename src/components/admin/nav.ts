import type { Permission } from "@/lib/permissions";

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: string;
  /** Permission needed to see the item: null = every staff member, "owner" = master account only. */
  permission: Permission | "owner" | null;
  ready: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/admin", label: "Dashboard", description: "Ringkasan platform", icon: "▦", permission: null, ready: true },
  { href: "/admin/requests", label: "Permintaan", description: "Titip beli dari website", icon: "✉", permission: "requests", ready: true },
  { href: "/admin/inbox", label: "Pesan masuk", description: "Pertanyaan dari website", icon: "✆", permission: "inbox", ready: true },
  {
    href: "/admin/customers",
    label: "Pelanggan",
    description: "Akun, riwayat pesanan, saldo",
    icon: "☺",
    permission: "customers.view",
    ready: true,
  },
  { href: "/admin/loyalty", label: "Loyalty", description: "Poin, hadiah, saldo, referral", icon: "★", permission: "loyalty", ready: true },
  { href: "/admin/content", label: "Konten", description: "Halaman, banner, artikel", icon: "✎", permission: "content", ready: false },
  { href: "/admin/products", label: "Produk", description: "Katalog dan kategori produk", icon: "▣", permission: "products", ready: false },
  { href: "/admin/media", label: "Media", description: "Gambar dan file", icon: "◫", permission: "media", ready: false },
  { href: "/admin/users", label: "Staf & akses", description: "Akun tim, role dan izin", icon: "◉", permission: "owner", ready: true },
  { href: "/admin/settings", label: "Pengaturan", description: "Kontak, sosial media, pembayaran", icon: "⚙", permission: "settings", ready: true },
];
