/**
 * Company Portal helpers shared by server and client code (no secrets, no server imports).
 */
import type { Gender, PortalRank } from "@/types/database";
import { formatDMY, formatDMYTime, formatHM, formatWeekdayDMY } from "@/lib/date-format";
import { DEFAULT_TIME_ZONE } from "./time";

/** A portal member as the client sees them (names, photo, job title). */
export type PortalPerson = {
  id: string;
  name: string;
  email: string | null;
  code: string | null;
  avatar: string | null;
  position: string | null;
  positionId: string | null;
  positionOrder: number;
  rank: PortalRank;
  lastSeen: string | null;
  gender: Gender | null;
  timeZone: string | null;
};

export const GENDER_LABELS: Record<Gender, string> = { male: "Laki-laki", female: "Perempuan" };

export function isGender(value: unknown): value is Gender {
  return value === "male" || value === "female";
}

export const RANK_LABELS: Record<PortalRank, string> = {
  founder: "Executive Lead",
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

export function displayName(p: { full_name?: string | null; email?: string | null }): string {
  return p.full_name?.trim() || p.email || "Tanpa nama";
}

/** "baru saja", "5 mnt", "3 jam", "kemarin", "3 hari", then dd/mm/yyyy (calendar dates in `timeZone`, default Jakarta). */
export function timeAgo(value: string | Date, now: number = Date.now(), timeZone: string = DEFAULT_TIME_ZONE): string {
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
  return formatDMY(date, timeZone);
}

/**
 * A date as dd/mm/yyyy in the viewer's time zone (`timeZone`, default Jakarta), optionally with the weekday in front
 * ("Kamis, 18/12/2026"). Plain dates (YYYY-MM-DD) are calendar days and are never shifted.
 */
export function formatDate(
  value: string | null | undefined,
  opts: { weekday?: "long" | "short" } = {},
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  if (!value) return "-";
  return opts.weekday ? formatWeekdayDMY(value, timeZone, opts.weekday) : formatDMY(value, timeZone);
}

/** Date + time in the viewer's time zone ("18/12/2026 14.05"). */
export function formatDateTime(value: string | null | undefined, timeZone: string = DEFAULT_TIME_ZONE): string {
  return formatDMYTime(value, timeZone);
}

/** "14.05" in the viewer's time zone. */
export function formatTime(value: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  return formatHM(value, timeZone);
}

/** YYYY-MM-DD of `date` in `timeZone` (for "today", "yesterday" and birthday checks). */
export function dayKey(date: Date | number | string, timeZone: string = DEFAULT_TIME_ZONE): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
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
  founder_locked: "Akun Executive Lead tidak bisa diturunkan, dinonaktifkan, atau dihapus.",
  invalid_full_name: "Nama lengkap 2–120 karakter.",
  invalid_email: "Format email tidak valid.",
  email_taken: "Email itu sudah dipakai akun lain.",
  employee_code_taken: "ID pegawai itu sudah dipakai.",
  invalid_employee_code: "ID pegawai: huruf besar, angka dan tanda minus (2–20 karakter).",
  invalid_phone: "Nomor HP tidak valid.",
  invalid_birth_date: "Tanggal lahir tidak valid.",
  invalid_birth_place: "Tempat lahir maksimal 80 karakter.",
  invalid_bio: "Bio maksimal 300 karakter.",
  invalid_permissions: "Izin tidak dikenal.",
  invalid_gender: "Pilih jenis kelamin.",
  email_domain: "Gunakan email perusahaan.",
  invalid_timezone: "Zona waktu tidak dikenal.",
  invalid_poll: "Polling perlu 2–6 pilihan (maks. 80 karakter) dan waktu tutup yang valid.",
  poll_closed: "Polling ini sudah ditutup.",
  invalid_kudos: "Pilih rekan dan jenis apresiasi.",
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
  invalid_name: "Nama departemen 2–60 karakter.",
  invalid_description: "Deskripsi maksimal 300 karakter.",
  department_taken: "Nama departemen itu sudah ada.",
  invalid_head: "Kepala departemen harus akun yang aktif.",
  head_taken: "Orang ini sudah memimpin departemen lain.",
  invalid_department: "Departemen tidak ditemukan.",
  invalid_position: "Nama jabatan 2–60 karakter.",
  request_pending: "Sudah ada pengajuan yang menunggu untuk email itu.",
  invalid_function: "Fungsi itu bukan bagian dari departemen yang dipilih.",
  function_taken: "Nama fungsi itu sudah ada di departemen ini.",
  invalid_manager: "Manager harus akun aktif selain Executive Lead.",
  manager_taken: "Orang ini sudah menjadi manager fungsi lain.",
  permission_not_yours: "Anda hanya bisa memberi akses yang Anda miliki sendiri.",
  access_locked: "Akses orang ini diatur khusus oleh Executive Lead.",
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
  gender: "Jenis kelamin",
  email: "Email perusahaan",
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
  if (key === "gender") return isGender(value) ? GENDER_LABELS[value] : String(value);
  return String(value);
}

/**
 * Unique Realtime channel topic. supabase-js reuses a channel with the same topic, and a channel that is still
 * closing (React remounts, quick navigation) rejects new postgres_changes listeners, so each mount gets its own.
 */
export function channelTopic(base: string): string {
  return `${base}:${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Sends a Supabase query without waiting for the result. Query builders are lazy: the request only leaves once the
 * builder is awaited or `.then()`-ed, so a bare `void supabase.rpc(…)` never reaches the database.
 */
export function fireAndForget(query: PromiseLike<unknown>): void {
  Promise.resolve(query).catch(() => undefined);
}

/** Notifications per page (server first page + client "Muat lebih banyak"). */
export const NOTIFICATION_PAGE = 40;
