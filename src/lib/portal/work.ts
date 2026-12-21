/**
 * Department workspace ("Departemen"): labels, styles and helpers shared by server and client code (no secrets).
 * See CLAUDE.md → "Department workspace".
 */
import { formatDMY } from "@/lib/date-format";
import { portalError } from "./shared";

export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type ColumnCategory = "todo" | "doing" | "review" | "done";
export type ProjectColor = "orange" | "blue" | "green" | "violet" | "pink" | "teal" | "amber" | "slate";
export type LabelColor = ProjectColor | "red";
export type LeaveKind = "izin" | "sakit" | "cuti";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export type AttendanceStatus = "scheduled" | "missing" | "working" | "present" | "late" | "absent" | "leave" | "no_session";
export type AttendanceApproval = "pending" | "approved" | "rejected";
export type SubmissionStatus = "pending" | "approved" | "revision";

/** A project label: [{id, name, color}] in portal_projects.labels. */
export type ProjectLabel = { id: string; name: string; color: LabelColor };

/** Heartbeat from the work room (the server clocks a person off after 2 minutes without one). */
export const WORK_PING_MS = 30_000;
/** Each recording file covers about five minutes of one person's camera and microphone. */
export const WORK_RECORDING_SEGMENT_MS = 5 * 60 * 1000;
export const WORK_RECORDINGS_BUCKET = "work-recordings";
export const WORK_RECORDING_DAYS = 30;
/** Data channel topic for hand raises in a work room. */
export const WORK_DATA_TOPIC = "work";

export const PRIORITIES: readonly TaskPriority[] = ["urgent", "high", "medium", "low"];
export const PRIORITY: Record<TaskPriority, { label: string; className: string; dot: string; rank: number }> = {
  urgent: { label: "Mendesak", className: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500", rank: 0 },
  high: { label: "Tinggi", className: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500", rank: 1 },
  medium: { label: "Sedang", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", rank: 2 },
  low: { label: "Rendah", className: "bg-silver-100 text-silver-600 ring-silver-200", dot: "bg-silver-400", rank: 3 },
};

export const CATEGORIES: readonly ColumnCategory[] = ["todo", "doing", "review", "done"];
export const CATEGORY: Record<ColumnCategory, { label: string; className: string; hint: string }> = {
  todo: { label: "Belum mulai", className: "bg-silver-100 text-silver-700 ring-silver-200", hint: "Antrean / backlog" },
  doing: { label: "Dikerjakan", className: "bg-sky-50 text-sky-700 ring-sky-200", hint: "Sedang dikerjakan" },
  review: { label: "Review", className: "bg-violet-50 text-violet-700 ring-violet-200", hint: "Hasil menunggu dicek" },
  done: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", hint: "Hanya pengelola yang bisa memindahkan ke sini" },
};

export const PROJECT_COLORS: readonly ProjectColor[] = ["orange", "blue", "green", "violet", "pink", "teal", "amber", "slate"];
export const LABEL_COLORS: readonly LabelColor[] = [...PROJECT_COLORS, "red"];
/** Tailwind classes per colour: solid dot / bar, soft chip. */
export const COLOR: Record<LabelColor, { solid: string; soft: string; name: string }> = {
  orange: { solid: "bg-brand-500", soft: "bg-brand-50 text-brand-700 ring-brand-200", name: "Oranye" },
  blue: { solid: "bg-sky-500", soft: "bg-sky-50 text-sky-700 ring-sky-200", name: "Biru" },
  green: { solid: "bg-emerald-500", soft: "bg-emerald-50 text-emerald-700 ring-emerald-200", name: "Hijau" },
  violet: { solid: "bg-violet-500", soft: "bg-violet-50 text-violet-700 ring-violet-200", name: "Ungu" },
  pink: { solid: "bg-pink-500", soft: "bg-pink-50 text-pink-700 ring-pink-200", name: "Merah muda" },
  teal: { solid: "bg-teal-500", soft: "bg-teal-50 text-teal-700 ring-teal-200", name: "Toska" },
  amber: { solid: "bg-amber-400", soft: "bg-amber-50 text-amber-700 ring-amber-200", name: "Kuning" },
  slate: { solid: "bg-ink-700", soft: "bg-silver-100 text-ink-800 ring-silver-200", name: "Abu" },
  red: { solid: "bg-red-500", soft: "bg-red-50 text-red-700 ring-red-200", name: "Merah" },
};

export function isProjectColor(v: unknown): v is ProjectColor {
  return typeof v === "string" && (PROJECT_COLORS as readonly string[]).includes(v);
}

export function parseLabels(value: unknown): ProjectLabel[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (l): l is ProjectLabel =>
      Boolean(l) && typeof l === "object" && typeof l.id === "string" && typeof l.name === "string" && (LABEL_COLORS as readonly string[]).includes(l.color),
  );
}

export const LEAVE_KINDS: readonly LeaveKind[] = ["izin", "sakit", "cuti"];
export const LEAVE_KIND: Record<LeaveKind, string> = { izin: "Izin", sakit: "Sakit", cuti: "Cuti" };
export const LEAVE_STATUS: Record<LeaveStatus, { label: string; className: string }> = {
  pending: { label: "Menunggu", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
  cancelled: { label: "Dibatalkan", className: "bg-silver-100 text-silver-600 ring-silver-200" },
};

export const ATTENDANCE: Record<AttendanceStatus, { label: string; className: string; dot: string }> = {
  scheduled: { label: "Terjadwal", className: "bg-silver-100 text-silver-700 ring-silver-200", dot: "bg-silver-400" },
  missing: { label: "Belum masuk", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  working: { label: "Sedang bekerja", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  present: { label: "Hadir", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  late: { label: "Terlambat", className: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500" },
  absent: { label: "Tidak hadir", className: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" },
  leave: { label: "Izin / cuti", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  // A member's scheduled day passed without any session of their department (the leader did not start one).
  no_session: { label: "Sesi tidak dimulai", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
};
export const APPROVAL: Record<AttendanceApproval, { label: string; className: string }> = {
  pending: { label: "Menunggu persetujuan", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
};

export const SUBMISSION: Record<SubmissionStatus, { label: string; className: string }> = {
  pending: { label: "Menunggu review", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  approved: { label: "Diterima", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  revision: { label: "Perlu revisi", className: "bg-orange-50 text-orange-700 ring-orange-200" },
};

/** Time zones offered for a work schedule (Indonesia first, then the route countries). */
export const SCHEDULE_ZONES: readonly { tz: string; label: string }[] = [
  { tz: "Asia/Jakarta", label: "WIB · Jakarta" },
  { tz: "Asia/Makassar", label: "WITA · Makassar" },
  { tz: "Asia/Jayapura", label: "WIT · Jayapura" },
  { tz: "Asia/Singapore", label: "Singapura" },
  { tz: "Asia/Taipei", label: "Taiwan" },
  { tz: "Australia/Sydney", label: "Australia · Sydney" },
  { tz: "Australia/Perth", label: "Australia · Perth" },
  { tz: "Asia/Hong_Kong", label: "Hong Kong" },
  { tz: "Asia/Tokyo", label: "Jepang" },
];

/** True for a YYYY-MM-DD string. */
export function isPlainDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

/** ISO weekday 1 = Senin … 7 = Minggu. */
export const WEEKDAYS: readonly { day: number; label: string; short: string }[] = [
  { day: 1, label: "Senin", short: "Sen" },
  { day: 2, label: "Selasa", short: "Sel" },
  { day: 3, label: "Rabu", short: "Rab" },
  { day: 4, label: "Kamis", short: "Kam" },
  { day: 5, label: "Jumat", short: "Jum" },
  { day: 6, label: "Sabtu", short: "Sab" },
  { day: 7, label: "Minggu", short: "Min" },
];

/** ISO weekday (1-7) of a YYYY-MM-DD date. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** YYYY-MM-DD `days` after a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week that holds `date` (YYYY-MM-DD). */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** "09:00" from a Postgres time ("09:00:00"). */
export function hhmm(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : "";
}

/** "3 j 20 m", "45 m", "0 m". */
export function durationLabel(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round((seconds ?? 0) / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} m`;
  return m === 0 ? `${h} j` : `${h} j ${m} m`;
}

/** "02:15:09" for a running clock. */
export function clockLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "BRD-12". */
export function taskCode(projectKey: string, number: number): string {
  return `${projectKey}-${number}`;
}

/** Sort value between two neighbours on a board column (cards are ordered ascending). */
export function sortBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 0;
  if (before === null) return (after as number) - 1024;
  if (after === null) return before + 1024;
  return (before + after) / 2;
}

/** Due state of an open task: overdue, due today / within 24 h, or later. */
export function dueState(dueAt: string | null, done: boolean, now: number): "overdue" | "soon" | "later" | null {
  if (!dueAt || done) return null;
  const t = new Date(dueAt).getTime();
  if (t < now) return "overdue";
  if (t - now < 24 * 3600 * 1000) return "soon";
  return "later";
}

/** "18/12 - 20/12/2026" or "18/12/2026" for a leave range of plain dates. */
export function dateRange(start: string, end: string): string {
  if (start === end) return formatDMY(start);
  return `${formatDMY(start)} - ${formatDMY(end)}`;
}

/** Days between two plain dates, both included. */
export function daysInclusive(start: string, end: string): number {
  return Math.round((new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / 86400000) + 1;
}

export function workRoomName(sessionId: string): string {
  return `work-${sessionId}`;
}

const ERRORS: Record<string, string> = {
  forbidden: "Anda tidak punya akses untuk ini.",
  not_found: "Data tidak ditemukan.",
  invalid_name: "Nama 2-80 karakter.",
  invalid_key: "Kode proyek 2-6 huruf besar / angka, diawali huruf (mis. WEB).",
  key_taken: "Kode proyek itu sudah dipakai di departemen ini.",
  invalid_description: "Deskripsi terlalu panjang.",
  invalid_labels: "Label tidak valid (maks. 20, nama 1-30 karakter).",
  invalid_assignee: "Penanggung jawab harus anggota aktif departemen ini.",
  invalid_column: "Kolom tidak valid.",
  last_column: "Proyek harus punya minimal satu kolom.",
  too_many: "Sudah mencapai batas maksimal.",
  project_archived: "Proyek ini diarsipkan. Aktifkan lagi untuk menambah tugas.",
  review_needed: "Hanya pengelola tugas (pembuat, lead proyek atau pimpinan) yang bisa menandai selesai. Kirim hasil untuk direview.",
  invalid_title: "Judul 1-200 karakter.",
  invalid_priority: "Prioritas tidak valid.",
  invalid_attachments: "Lampiran tidak valid.",
  invalid_checklist: "Checklist 1-300 karakter per butir (maks. 50).",
  invalid_field: "Isian tidak dikenal.",
  invalid_body: "Tulis sesuatu atau lampirkan file.",
  invalid_link: "Link harus diawali http:// atau https:// (maks. 10).",
  submission_pending: "Masih ada hasil yang menunggu review.",
  not_pending: "Sudah diproses.",
  note_required: "Tulis alasan / catatan untuk penolakan atau revisi.",
  invalid_category: "Jenis kolom tidak valid.",
  session_ended: "Sesi kerja sudah selesai.",
  invalid_guest: "Hanya pegawai aktif dari departemen lain yang bisa diundang.",
  invalid_zone: "Zona waktu tidak dikenal.",
  invalid_schedule: "Jadwal tidak valid: jam selesai harus setelah jam mulai.",
  invalid_date: "Tanggal tidak valid.",
  invalid_note: "Catatan terlalu panjang.",
  invalid_kind: "Jenis izin tidak valid.",
  invalid_reason: "Alasan 3-1.000 karakter.",
  leave_overlap: "Sudah ada pengajuan izin di tanggal itu.",
  invalid_path: "File rekaman tidak valid.",
  invalid_recording: "Data rekaman tidak valid.",
};

/** Indonesian message for a workspace RPC error. */
export function workError(error: { message?: string } | null | undefined, fallback = "Gagal. Coba lagi."): string {
  const message = error?.message ?? "";
  return ERRORS[message] ?? portalError(error, fallback);
}
