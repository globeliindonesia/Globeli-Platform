import type { AppRole } from "@/types/database";

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: string;
  /** Roles that see this menu item. */
  roles: readonly AppRole[];
  ready: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/admin",
    label: "Dashboard",
    description: "Ringkasan platform",
    icon: "▦",
    roles: ["admin", "editor"],
    ready: true,
  },
  {
    href: "/admin/requests",
    label: "Permintaan",
    description: "Titip beli dari website",
    icon: "✉",
    roles: ["admin", "editor"],
    ready: true,
  },
  {
    href: "/admin/inbox",
    label: "Pesan masuk",
    description: "Pertanyaan dari website",
    icon: "✆",
    roles: ["admin", "editor"],
    ready: true,
  },
  {
    href: "/admin/customers",
    label: "Pelanggan",
    description: "Akun, riwayat pesanan, saldo",
    icon: "☺",
    roles: ["admin", "editor"],
    ready: true,
  },
  {
    href: "/admin/loyalty",
    label: "Loyalty",
    description: "Poin, hadiah, saldo, referral",
    icon: "★",
    roles: ["admin"],
    ready: true,
  },
  {
    href: "/admin/content",
    label: "Konten",
    description: "Halaman, banner, artikel",
    icon: "✎",
    roles: ["admin", "editor"],
    ready: false,
  },
  {
    href: "/admin/products",
    label: "Produk",
    description: "Katalog dan kategori produk",
    icon: "▣",
    roles: ["admin", "editor"],
    ready: false,
  },
  {
    href: "/admin/media",
    label: "Media",
    description: "Gambar dan file",
    icon: "◫",
    roles: ["admin", "editor"],
    ready: false,
  },
  {
    href: "/admin/users",
    label: "Pengguna",
    description: "Akun dan role CMS",
    icon: "◉",
    roles: ["admin"],
    ready: true,
  },
  {
    href: "/admin/settings",
    label: "Pengaturan",
    description: "Kontak dan sosial media",
    icon: "⚙",
    roles: ["admin"],
    ready: true,
  },
];
