import type { Permission } from "@/lib/permissions";

export type NavIcon =
  | "home"
  | "chat"
  | "video"
  | "briefcase"
  | "bell"
  | "users"
  | "user"
  | "chart"
  | "bag"
  | "inbox"
  | "heart"
  | "star"
  | "pen"
  | "box"
  | "image"
  | "shield"
  | "key"
  | "gear";

export type NavBadge = "chats" | "notifications" | "approvals";

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: NavIcon;
  group: (typeof NAV_GROUPS)[number];
  /**
   * Who sees the item: null = every member, "owner" = the Executive Lead, "leader" = the Executive Lead or a
   * department head, "business" = anyone with at least one business permission, otherwise that permission.
   */
  permission: Permission | "owner" | "leader" | "business" | null;
  ready: boolean;
  badge?: NavBadge;
};

export const NAV_GROUPS = ["Kantor", "Operasional", "Website", "Manajemen"] as const;

/** Single source of truth for the Company Portal menu. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/admin", label: "Beranda", description: "Kabar dan story tim", icon: "home", group: "Kantor", permission: null, ready: true },
  { href: "/admin/chat", label: "Chat", description: "Pesan pribadi dan grup", icon: "chat", group: "Kantor", permission: null, ready: true, badge: "chats" },
  {
    href: "/admin/workspace",
    label: "Departemen",
    description: "Ruang kerja, tugas, jadwal dan absensi",
    icon: "briefcase",
    group: "Kantor",
    permission: null,
    ready: true,
  },
  { href: "/admin/meet", label: "Public Meeting", description: "Rapat dengan orang luar, mis. interview", icon: "video", group: "Kantor", permission: null, ready: true },
  {
    href: "/admin/notifications",
    label: "Notifikasi",
    description: "Mention, komentar, reaksi",
    icon: "bell",
    group: "Kantor",
    permission: null,
    ready: true,
    badge: "notifications",
  },
  { href: "/admin/people", label: "Pegawai", description: "Daftar pegawai per posisi", icon: "users", group: "Kantor", permission: null, ready: true },
  { href: "/admin/profile", label: "Profil saya", description: "Data diri dan password", icon: "user", group: "Kantor", permission: null, ready: true },

  { href: "/admin/overview", label: "Ringkasan", description: "Angka operasional hari ini", icon: "chart", group: "Operasional", permission: "business", ready: true },
  { href: "/admin/requests", label: "Permintaan", description: "Minta Beliin dari website", icon: "bag", group: "Operasional", permission: "requests", ready: true },
  { href: "/admin/inbox", label: "Pesan masuk", description: "Pertanyaan dari website", icon: "inbox", group: "Operasional", permission: "inbox", ready: true },
  {
    href: "/admin/customers",
    label: "Pelanggan",
    description: "Akun, riwayat pesanan, saldo",
    icon: "heart",
    group: "Operasional",
    permission: "customers.view",
    ready: true,
  },
  { href: "/admin/loyalty", label: "Loyalty", description: "Poin, saldo, top up, referral", icon: "star", group: "Operasional", permission: "loyalty", ready: true },

  { href: "/admin/content", label: "Konten", description: "Teks website", icon: "pen", group: "Website", permission: "content", ready: true },
  { href: "/admin/products", label: "Produk", description: "Katalog dan kategori produk", icon: "box", group: "Website", permission: "products", ready: false },
  { href: "/admin/media", label: "Media", description: "Gambar dan file", icon: "image", group: "Website", permission: "media", ready: false },
  { href: "/admin/settings", label: "Pengaturan", description: "Kontak, sosial media, pembayaran", icon: "gear", group: "Website", permission: "settings", ready: true },

  {
    href: "/admin/approvals",
    label: "Persetujuan",
    description: "Izin, perubahan profil, rapat dan pegawai baru",
    icon: "shield",
    group: "Manajemen",
    permission: "leader",
    ready: true,
    badge: "approvals",
  },
  {
    href: "/admin/departments",
    label: "Struktur organisasi",
    description: "Departemen, kepala dan anggotanya",
    icon: "users",
    group: "Manajemen",
    permission: "leader",
    ready: true,
  },
  { href: "/admin/users", label: "Akun & akses", description: "Akun pegawai, jabatan, departemen, izin", icon: "key", group: "Manajemen", permission: "owner", ready: true },
];
