/**
 * Company Portal "Meet": labels and helpers shared by server and client code (no secrets).
 */
import type { PortalMeeting, PortalMeetingMember } from "@/types/database";

export type MeetingStatus = PortalMeeting["status"];
export type MeetingRole = PortalMeetingMember["role"];

export const MEET_MIN_PEOPLE = 1;
export const MEET_MAX_PEOPLE = 20;
/** Length of one recording segment (each one is a complete file, uploaded while the meeting goes on). */
export const RECORDING_SEGMENT_MS = 3 * 60 * 1000;
export const MEET_RECORDINGS_BUCKET = "meet-recordings";
/** Topic for raise-hand / reactions on the LiveKit data channel. */
export const MEET_DATA_TOPIC = "meet";

export const MEETING_STATUS: Record<MeetingStatus, { label: string; className: string }> = {
  pending: { label: "Menunggu persetujuan", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Terjadwal", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  live: { label: "Berlangsung", className: "bg-red-50 text-red-600 ring-red-200" },
  ended: { label: "Selesai", className: "bg-silver-100 text-silver-600 ring-silver-200" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
  cancelled: { label: "Dibatalkan", className: "bg-silver-100 text-silver-600 ring-silver-200" },
};

export const MEETING_ROLE_LABELS: Record<MeetingRole, string> = {
  host: "Host",
  cohost: "Co-host",
  participant: "Peserta",
};

export const RSVP_LABELS: Record<PortalMeetingMember["rsvp"], string> = {
  pending: "Belum menjawab",
  accepted: "Hadir",
  declined: "Tidak hadir",
};

export const MEET_ERRORS: Record<string, string> = {
  forbidden: "Anda tidak punya akses untuk ini.",
  not_found: "Rapat tidak ditemukan.",
  invalid_title: "Judul rapat 3-120 karakter.",
  invalid_agenda: "Agenda maksimal 4.000 karakter.",
  invalid_time: "Waktu tidak valid. Selesai harus setelah mulai (maksimal 12 jam) dan tidak di masa lalu.",
  invalid_settings: "Pengaturan tidak valid.",
  invalid_member_count: `Satu rapat berisi ${MEET_MIN_PEOPLE}-${MEET_MAX_PEOPLE} orang termasuk host.`,
  invalid_note: "Catatan maksimal 500 karakter.",
  already_reviewed: "Pengajuan ini sudah diproses.",
  meeting_closed: "Rapat ini sudah selesai, dibatalkan atau ditolak.",
  not_approved: "Rapat belum disetujui Executive Lead.",
  not_live: "Rapat belum dimulai atau sudah selesai.",
  not_admitted: "Anda belum diizinkan masuk oleh host.",
  invalid_role: "Peran tidak valid.",
  invalid_rsvp: "Jawaban tidak valid.",
  consent_required: "Rapat sedang direkam. Setujui perekaman untuk bergabung.",
  consent_pending: "Masih ada peserta yang belum menjawab persetujuan rekaman.",
  consent_declined: "Ada peserta yang menolak direkam. Rekaman tidak bisa dimulai.",
  recording_active: "Rekaman sudah berjalan atau sedang menunggu persetujuan.",
  recording_closed: "Rekaman ini sudah ditutup.",
  invalid_mime: "Format rekaman tidak didukung browser ini.",
  invalid_path: "File rekaman tidak valid.",
  invalid_summary: "Ringkasan maksimal 20.000 karakter.",
  invalid_assignee: "Penanggung jawab harus peserta rapat.",
  invalid_attachments: "Lampiran tidak valid.",
  invalid_link: "Link rapat tidak berlaku. Minta link baru kepada pengundang.",
  invalid_name: "Isi nama lengkap (2-80 karakter).",
  invalid_email: "Format email tidak valid.",
  too_many_guests: "Terlalu banyak tamu untuk rapat ini. Hubungi pengundang.",
  invalid_action: "Permintaan tidak valid.",
  livekit_off: "Video meeting belum diaktifkan. Hubungi Executive Lead untuk mengisi pengaturan LiveKit.",
  livekit_error: "Server video tidak bisa dihubungi. Coba lagi sebentar.",
};

/** Indonesian message for a Meet RPC / policy error. */
export function meetError(error: { message?: string } | null | undefined, fallback = "Gagal. Coba lagi."): string {
  const message = error?.message ?? "";
  if (MEET_ERRORS[message]) return MEET_ERRORS[message];
  if (message.includes("row-level security")) return MEET_ERRORS.forbidden;
  if (message.includes("_check")) return "Isi tidak valid.";
  return fallback;
}

/** LiveKit room name of a meeting. */
export function roomName(meetingId: string): string {
  return `meet-${meetingId}`;
}

/** Metadata the server puts on each LiveKit participant (JSON in participant.metadata). */
export type MeetParticipantMeta = { role: MeetingRole; code: string | null; guest: boolean };

export function parseMeta(value: string | undefined | null): MeetParticipantMeta {
  try {
    const v = JSON.parse(value ?? "{}") as { role?: string; code?: string | null };
    return {
      role: v.role === "host" || v.role === "cohost" ? v.role : "participant",
      code: v.code ?? null,
      guest: v.role === "guest",
    };
  } catch {
    return { role: "participant", code: null, guest: false };
  }
}

/** LiveKit identity prefix of outside guests (Public Meeting guest link); employees use their user id. */
export const GUEST_IDENTITY_PREFIX = "guest-";

export function isGuestIdentity(identity: string): boolean {
  return identity.startsWith(GUEST_IDENTITY_PREFIX);
}

/** Guest statuses (portal_meeting_guests.status). */
export const GUEST_STATUS_LABELS: Record<string, string> = {
  waiting: "Menunggu izin",
  admitted: "Diizinkan",
  denied: "Ditolak",
  removed: "Dikeluarkan",
  left: "Keluar",
};

/** "1 j 05 m" / "12 m" / "45 d". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} j ${String(m).padStart(2, "0")} m`;
  if (m > 0) return `${m} m`;
  return `${s} d`;
}

/** "01:02:03" running clock. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Calendar file (.ics) for a meeting. */
export function meetingIcs(m: { id: string; title: string; agenda: string; starts_at: string; ends_at: string }, url: string): string {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//b'OrderLink//Company Portal Meet//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${m.id}@borderlink-meet`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(m.starts_at)}`,
    `DTEND:${stamp(m.ends_at)}`,
    `SUMMARY:${esc(m.title)}`,
    `DESCRIPTION:${esc(`${m.agenda ? `${m.agenda}\n\n` : ""}Gabung: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(m.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** "Add to Google Calendar" link. */
export function googleCalendarUrl(m: { title: string; agenda: string; starts_at: string; ends_at: string }, url: string): string {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: m.title,
    dates: `${stamp(m.starts_at)}/${stamp(m.ends_at)}`,
    details: `${m.agenda ? `${m.agenda}\n\n` : ""}Gabung: ${url}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Columns for a grid of `n` tiles (desktop). */
export function gridColumns(n: number): number {
  if (n <= 1) return 1;
  if (n <= 4) return 2;
  if (n <= 9) return 3;
  if (n <= 16) return 4;
  return 5;
}

/** "12,3 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("id-ID", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

/** A recording segment as stored in portal_meeting_recordings.segments. */
export type RecordingSegment = { path: string; size: number; seconds: number };

export function parseSegments(value: unknown): RecordingSegment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s): s is RecordingSegment => !!s && typeof s === "object" && typeof (s as RecordingSegment).path === "string")
    .map((s) => ({ path: s.path, size: Number(s.size) || 0, seconds: Number(s.seconds) || 0 }));
}
