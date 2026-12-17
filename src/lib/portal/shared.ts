/**
 * Company Portal helpers shared by server and client code (no secrets, no server imports).
 */
import type { PortalRank } from "@/types/database";

/** A portal member as the client sees them (names, photo, job title). */
export type PortalPerson = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  code: string | null;
  avatar: string | null;
  position: string | null;
  positionOrder: number;
  rank: PortalRank;
  lastSeen: string | null;
};

export const RANK_LABELS: Record<PortalRank, string> = {
  founder: "Founder",
  cofounder: "Co-Founder",
  staff: "Pegawai",
};

export const PORTAL_AVATAR_BUCKET = "portal-avatars";
export const PORTAL_MEDIA_BUCKET = "portal-media";
/** Supabase file limit for portal-media (50 MB). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Public URL of a profile photo in the portal-avatars bucket. */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PORTAL_AVATAR_BUCKET}/${path}`;
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase();
}

export function displayName(p: { full_name?: string | null; username?: string | null; email?: string | null }): string {
  return p.full_name?.trim() || p.username || p.email || "Tanpa nama";
}

/** "baru saja", "5 mnt", "3 jam", "kemarin", "12 Des". */
export function timeAgo(value: string | Date, now: number = Date.now()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = Math.max(0, now - date.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} mnt`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "kemarin";
  if (days < 7) return `${days} hari`;
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function formatDate(value: string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: "long" }): string {
  if (!value) return "-";
  // Plain dates (YYYY-MM-DD) are calendar days: read them as UTC so the day never shifts.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return date.toLocaleDateString("id-ID", { ...opts, ...(/^\d{4}-\d{2}-\d{2}$/.test(value) ? { timeZone: "UTC" } : {}) });
}

export function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

/** Years between a date (YYYY-MM-DD) and today. */
export function yearsSince(value: string | null | undefined): number | null {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00Z`);
  const now = new Date();
  let years = now.getUTCFullYear() - d.getUTCFullYear();
  if (now.getUTCMonth() < d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() < d.getUTCDate())) years--;
  return years;
}

/** "0812 3456 789", "+62 812…" → "+62812…" (E.164), or null when it can't be a phone number. */
export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s().-]/g, "");
  if (!raw) return null;
  let e164 = raw;
  if (raw.startsWith("00")) e164 = `+${raw.slice(2)}`;
  else if (raw.startsWith("0")) e164 = `+62${raw.slice(1)}`;
  else if (raw.startsWith("62")) e164 = `+${raw}`;
  else if (!raw.startsWith("+")) e164 = `+${raw}`;
  return /^\+[1-9][0-9]{6,14}$/.test(e164) ? e164 : null;
}

export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "-";
  if (e164.startsWith("+62")) {
    const rest = e164.slice(3);
    return `+62 ${rest.slice(0, 3)} ${rest.slice(3, 7)} ${rest.slice(7)}`.trim();
  }
  return e164;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Online = seen in the last 5 minutes. */
export function isOnline(lastSeen: string | null | undefined, now: number = Date.now()): boolean {
  return !!lastSeen && now - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

const ERRORS: Record<string, string> = {
  forbidden: "Anda tidak punya izin untuk itu.",
  not_found: "Data tidak ditemukan.",
  founder_locked: "Akun Founder tidak bisa diturunkan, dinonaktifkan, atau dihapus.",
  invalid_full_name: "Nama lengkap 2–120 karakter.",
  invalid_email: "Format email tidak valid.",
  invalid_username: "Username 3–30 karakter: huruf kecil, angka, titik atau garis bawah.",
  email_taken: "Email itu sudah dipakai akun lain.",
  username_taken: "Username itu sudah dipakai.",
  employee_code_taken: "ID pegawai itu sudah dipakai.",
  invalid_employee_code: "ID pegawai: huruf besar, angka dan tanda minus (2–20 karakter).",
  invalid_phone: "Nomor HP tidak valid.",
  invalid_birth_date: "Tanggal lahir tidak valid.",
  invalid_birth_place: "Tempat lahir maksimal 80 karakter.",
  invalid_bio: "Bio maksimal 300 karakter.",
  invalid_permissions: "Izin tidak dikenal.",
  invalid_password: "Password 6–72 karakter.",
  wrong_password: "Password saat ini salah.",
  same_password: "Password baru harus berbeda dari yang sekarang.",
  invalid_changes: "Perubahan tidak valid.",
  invalid_avatar: "Foto tidak valid.",
  invalid_note: "Catatan maksimal 300 karakter.",
  no_changes: "Tidak ada yang berubah.",
  not_pending: "Pengajuan ini sudah diproses.",
  invalid_title: "Nama grup 1–80 karakter.",
  no_members: "Pilih minimal satu anggota.",
  invalid_parent: "Komentar yang dibalas tidak ditemukan.",
  invalid_reply: "Pesan yang dibalas tidak ditemukan.",
  locked: "Terlalu banyak percobaan. Coba lagi 15 menit lagi.",
};

/** Indonesian message for a portal RPC / policy error. */
export function portalError(error: { message?: string } | null | undefined, fallback = "Gagal menyimpan. Coba lagi."): string {
  const message = error?.message ?? "";
  if (ERRORS[message]) return ERRORS[message];
  if (message.includes("row-level security")) return ERRORS.forbidden;
  if (message.includes("_check")) return "Isi tidak valid.";
  return fallback;
}

/** Profile fields an employee can ask to change (profile_change_requests.changes keys). */
export const PROFILE_FIELD_LABELS: Record<string, string> = {
  full_name: "Nama lengkap",
  birth_place: "Tempat lahir",
  birth_date: "Tanggal lahir",
  phone: "No. HP",
  bio: "Bio",
  avatar_path: "Foto profil",
};

/** Readable value of a profile field ("-" when empty). */
export function profileFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (key === "birth_date") return formatDate(String(value));
  if (key === "phone") return formatPhone(String(value));
  return String(value);
}

/**
 * Unique Realtime channel topic. supabase-js reuses a channel with the same topic, and a channel that is still
 * closing (React remounts, quick navigation) rejects new postgres_changes listeners, so each mount gets its own.
 */
export function channelTopic(base: string): string {
  return `${base}:${Math.random().toString(36).slice(2, 10)}`;
}

/** Notifications per page (server first page + client "Muat lebih banyak"). */
export const NOTIFICATION_PAGE = 40;
