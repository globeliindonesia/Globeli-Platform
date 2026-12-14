import type { RequestStatus } from "@/types/database";

/** Indonesian labels for request statuses, in workflow order. */
export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  new: "Baru",
  discussing: "Sedang didiskusikan",
  quoted: "Penawaran dikirim",
  accepted: "Disetujui",
  paid: "Lunas",
  purchased: "Sudah dibeli",
  in_transit: "Dalam perjalanan",
  arrived: "Tiba",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  rejected: "Ditolak",
};

export const REQUEST_STATUSES = Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[];

export const STATUS_STYLES: Record<RequestStatus, string> = {
  new: "bg-brand-100 text-brand-700",
  discussing: "bg-violet-100 text-violet-800",
  quoted: "bg-amber-100 text-amber-800",
  accepted: "bg-sky-100 text-sky-800",
  paid: "bg-emerald-100 text-emerald-800",
  purchased: "bg-emerald-100 text-emerald-800",
  in_transit: "bg-indigo-100 text-indigo-800",
  arrived: "bg-indigo-100 text-indigo-800",
  completed: "bg-silver-200 text-ink-800",
  cancelled: "bg-silver-100 text-silver-600",
  rejected: "bg-red-100 text-red-700",
};
